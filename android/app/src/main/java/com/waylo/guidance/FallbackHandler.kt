package com.waylo.guidance

import com.waylo.R
import android.content.Context
import android.graphics.Bitmap
import android.util.Log
import com.waylo.ai.GeminiVisionClient
import com.waylo.ai.Step
import com.waylo.i18n.AppLanguage
import com.waylo.ocr.OcrAnalyzer
import com.waylo.screenshot.ScreenCaptureManager
import com.waylo.service.WayloGuidanceService
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.suspendCancellableCoroutine
import kotlinx.coroutines.withContext
import kotlin.coroutines.resume

/**
 * Fallback chain used by [GuidanceEngine] when Layer 1 (accessibility tree)
 * fails to locate the target element.
 *
 *   Layer 2  — ML Kit OCR over a screenshot (via existing [OcrAnalyzer]).
 *   (Layer 2b — the YOLO detector on our old EC2 server — was removed.)
 *   Layer 3a — Gemini Vision LOCATE: "I expect X, where is it?" → a spoken
 *              description only (see [FallbackResult.Described]) — never
 *              places the dot, since a vision found-flag has no score/gap
 *              to check against GuidanceEngine's confidence floor.
 *   Layer 3b — Gemini Vision TROUBLESHOOT: "X is missing, what should the user
 *              do?" → recovery steps that splice into the remaining plan.
 *
 * Implemented as an object so it can be called from the [GuidanceEngine]
 * singleton without dependency injection. Heavy work runs on [Dispatchers.IO].
 */
object FallbackHandler {

    private const val TAG = "GUIDO_DOT"

    /** Outcome of the fallback chain. */
    sealed class FallbackResult {
        /** Found it with a real score — put the dot at this screen coordinate. */
        data class Found(val x: Int, val y: Int, val updatedInstruction: String?) : FallbackResult()

        /**
         * Gemini Vision says the target is on screen, but a boolean
         * found-flag from a vision call carries no comparable score/gap —
         * it can never clear GuidanceEngine's confidence floor on its own.
         * The dot must not be placed from this alone; [description] is
         * spoken instead while the caller keeps re-scanning on-device until
         * a confident match appears.
         */
        data class Described(val description: String) : FallbackResult()

        /** Gemini analysed the screen and produced new steps to continue from here. */
        data class NewSteps(val steps: List<Step>, val explanation: String) : FallbackResult()

        /** Could not recover. */
        data class Failed(val reason: String) : FallbackResult()
    }

    private fun speak(id: Int) {
        val service = WayloGuidanceService.instance ?: return
        service.speaker.speak(AppLanguage.string(service, id))
    }

    /**
     * Run the fallback chain.
     *
     * @param context            used for screen capture.
     * @param task               full user task, e.g. "open youtube history".
     * @param stepIndex          current step index (0-based).
     * @param totalSteps         total steps in the plan.
     * @param findDesc           what we're looking for, e.g. "History tab youtube library".
     * @param alternateLabels    extra labels from the step's enriched metadata (may be empty) — used by the OCR pass only.
     * @param visualDescription  free-text visual description from the step's enriched metadata (may be null) — used by the OCR pass only.
     * @param instruction        the step's plain-English instruction (currently unused).
     * @param screenRegion       the step's enriched screen-region hint (may be null) (currently unused).
     */
    suspend fun handle(
        context: Context,
        task: String,
        stepIndex: Int,
        totalSteps: Int,
        findDesc: String,
        alternateLabels: List<String> = emptyList(),
        visualDescription: String? = null,
        instruction: String? = null,
        screenRegion: String? = null
    ): FallbackResult = withContext(Dispatchers.IO) {
        Log.d(TAG, "Fallback triggered for step $stepIndex: $findDesc")

        // ── Layer 2: ML Kit OCR ───────────────────────────────────────────
        speak(R.string.g_look_screen)
        val bitmap = captureBitmap(context)
        if (bitmap != null) {
            try {
                val elements = OcrAnalyzer.analyzeScreen(bitmap)
                val match = OcrAnalyzer.findBestMatch(elements, findDesc, visualDescription, alternateLabels, stepIndex)
                if (match != null) {
                    Log.d(TAG, "Layer 2 OCR hit '${match.text}' at (${match.centerX},${match.centerY})")
                    return@withContext FallbackResult.Found(match.centerX, match.centerY, null)
                }
                Log.d(TAG, "Layer 2 OCR miss for '$findDesc'")
            } catch (e: Exception) {
                Log.e(TAG, "Layer 2 OCR threw", e)
            } finally {
                if (!bitmap.isRecycled) bitmap.recycle()
            }
        } else {
            Log.w(TAG, "Layer 2: couldn't capture screen")
        }

        // (Layer 2b, the paid YOLO detector on EC2, was removed in Waylo Hybrid.)

        // ── Layer 3a: Gemini Vision LOCATE ────────────────────────────────
        speak(R.string.g_checking_screen)
        val language = AppLanguage.current(context)
        val screenshot = captureBitmap(context)
            ?: return@withContext FallbackResult.Failed("Could not capture screen")

        val locate = GeminiVisionClient.locate(
            context = context,
            screenshot = screenshot,
            task = task,
            currentStepIndex = stepIndex,
            totalSteps = totalSteps,
            findDescription = findDesc,
            language = language
        )
        if (locate != null && locate.found && locate.x > 0) {
            // Deliberately NOT FallbackResult.Found — a vision found-flag has
            // no score/gap to hold against the confidence floor, so it must
            // never place the dot directly. Describe the target instead; the
            // caller keeps re-scanning on-device until a real score clears
            // the floor.
            val description = locate.instruction.ifBlank { findDesc }
            Log.d(TAG, "Layer 3a: vision saw the target, describing rather than placing (no on-device score): $description")
            if (!screenshot.isRecycled) screenshot.recycle()
            return@withContext FallbackResult.Described(description)
        }
        Log.d(TAG, "Layer 3a: element not on screen. Escalating to troubleshoot.")

        // ── Layer 3b: Gemini Vision TROUBLESHOOT ──────────────────────────
        speak(R.string.g_unexpected)
        val troubleshoot = try {
            GeminiVisionClient.troubleshoot(
                context = context,
                screenshot = screenshot,
                task = task,
                currentStepIndex = stepIndex,
                totalSteps = totalSteps,
                findDescription = findDesc,
                language = language
            )
        } finally {
            if (!screenshot.isRecycled) screenshot.recycle()
        }
        if (troubleshoot != null && troubleshoot.recoverable && troubleshoot.newSteps.isNotEmpty()) {
            Log.d(TAG, "Layer 3b: ${troubleshoot.newSteps.size} recovery steps. ${troubleshoot.explanation}")
            return@withContext FallbackResult.NewSteps(troubleshoot.newSteps, troubleshoot.explanation)
        }

        val reason = troubleshoot?.explanation ?: "The element was not found on screen"
        Log.d(TAG, "Layer 3b: unrecoverable. $reason")
        return@withContext FallbackResult.Failed(reason)
    }

    /** Bridge the existing callback-based capture into a coroutine. */
    private suspend fun captureBitmap(context: Context): Bitmap? =
        suspendCancellableCoroutine { cont ->
            ScreenCaptureManager.captureScreen(context) { bitmap ->
                if (cont.isActive) cont.resume(bitmap)
            }
        }
}
