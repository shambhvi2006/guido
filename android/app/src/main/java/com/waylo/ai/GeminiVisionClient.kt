package com.waylo.ai

import android.graphics.Bitmap
import android.util.Log
import com.waylo.i18n.AppLanguage
import org.json.JSONObject

/**
 * Layer 3 element finder + troubleshooter. Waylo Hybrid: these used to POST a
 * screenshot to our EC2 `/vision` endpoint; now they go through [ForegroundAi] → [AiRouter.explain], run from the
 * help panel so on-device Nano can answer.
 *
 *  - LOCATE: "I expect element X. Is it on screen?" → spoken description only.
 *  - TROUBLESHOOT: "X is missing — what should the user do?" → recovery [Step]s.
 */
object GeminiVisionClient {

    private const val TAG = "GUIDO_DOT"

    data class LocateResult(
        val found: Boolean,
        val x: Int,
        val y: Int,
        val updatedFindDescription: String,
        val instruction: String
    )

    data class TroubleshootResult(
        val recoverable: Boolean,
        val explanation: String,
        val newSteps: List<Step>
    )

    /** Null when AI isn't configured or the call failed. */
    suspend fun locate(
        context: android.content.Context,
        screenshot: Bitmap,
        task: String,
        currentStepIndex: Int,
        totalSteps: Int,
        findDescription: String,
        language: AppLanguage
    ): LocateResult? {
        val prompt = AiPrompts.locatePrompt(task, currentStepIndex, totalSteps, findDescription, language)
        val result = ForegroundAi.explain(context, prompt, screenshot, language)
        val json = result.value?.let { AiPrompts.extractJsonObject(it) } ?: return null
        return try {
            val obj = JSONObject(json)
            LocateResult(
                found = obj.optBoolean("found", false),
                x = obj.optInt("x", 0),
                y = obj.optInt("y", 0),
                updatedFindDescription = obj.optString("updatedFindDescription", findDescription),
                instruction = obj.optString("instruction", "")
            )
        } catch (e: Exception) {
            Log.e(TAG, "locate: bad JSON", e); null
        }
    }

    /** Null when AI isn't configured or the call failed. */
    suspend fun troubleshoot(
        context: android.content.Context,
        screenshot: Bitmap,
        task: String,
        currentStepIndex: Int,
        totalSteps: Int,
        findDescription: String,
        language: AppLanguage
    ): TroubleshootResult? {
        val prompt = AiPrompts.troubleshootPrompt(task, currentStepIndex, totalSteps, findDescription, language)
        val result = ForegroundAi.explain(context, prompt, screenshot, language)
        val json = result.value?.let { AiPrompts.extractJsonObject(it) } ?: return null
        return try {
            val obj = JSONObject(json)
            val arr = obj.optJSONArray("newSteps")
            val steps = (0 until (arr?.length() ?: 0)).map { i ->
                val s = arr!!.getJSONObject(i)
                Step(
                    index = s.optInt("stepNumber", i + 1),
                    instruction = s.optString("instruction", ""),
                    findDescription = s.optString("findDescription", "")
                )
            }
            TroubleshootResult(obj.optBoolean("recoverable", false), obj.optString("explanation", ""), steps)
        } catch (e: Exception) {
            Log.e(TAG, "troubleshoot: bad JSON", e); null
        }
    }
}
