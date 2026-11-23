package com.waylo.guidance

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Rect
import android.os.Handler
import android.os.Looper
import android.util.DisplayMetrics
import android.util.Log
import android.view.WindowManager
import android.view.accessibility.AccessibilityNodeInfo
import com.waylo.R
import com.waylo.accessibility.ElementFinder
import com.waylo.ai.AiSource
import com.waylo.ai.Step
import com.waylo.ocr.ScreenAnalysisPipeline
import com.waylo.overlay.NumberedCirclesView
import com.waylo.overlay.OverlayManager
import com.waylo.screenshot.ScreenCaptureManager
import com.waylo.service.WayloGuidanceService
import com.waylo.ui.HelpPanelActivity

/**
 * "Which one?" — ported from the Mac app (CandidateStamp / PickMemory /
 * presentAmbiguity). When 2–4 look-alike buttons match about equally:
 *
 *  1. If [PickMemory] remembers where the user tapped last time for this
 *     app + step, point at the nearest candidate without asking.
 *  2. Otherwise show numbered circles and say "I see a few options. Tap the
 *     right one." The user's tap on any candidate (TYPE_VIEW_CLICKED) picks it,
 *     is remembered, and advances the step.
 *  3. No tap within [AI_HELP_DELAY_MS] → screenshot with the numbers drawn on
 *     it → help panel → AiRouter.pickNumber → dot on the suggested one.
 */
object AmbiguityFlow {

    private const val TAG = "GUIDO_DOT"
    const val AI_HELP_DELAY_MS = 8_000L

    data class Active(
        val index: Int,
        val step: Step,
        val appPackage: String?,
        val bounds: List<Rect>,
        val centers: List<Pair<Int, Int>>
    )

    /** What the help panel needs for AiRouter.pickNumber. */
    data class PendingPick(val question: String, val markedScreenshot: Bitmap, val count: Int)

    @Volatile var active: Active? = null
        private set
    @Volatile var pendingPick: PendingPick? = null
    private var circlesShownForKey: String? = null
    private val handler = Handler(Looper.getMainLooper())
    private val aiHelp = Runnable { askAi() }

    /**
     * Try to resolve an ambiguous step. Returns true if it handled the step
     * (either placed the dot from memory via [place], or is now showing
     * numbered circles). Circles are shown at most once per [stepKey].
     */
    fun tryStart(
        context: Context,
        stepKey: String,
        index: Int,
        step: Step,
        appPackage: String?,
        place: (ScreenAnalysisPipeline.PipelineResult) -> Unit
    ): Boolean {
        val candidates = ElementFinder.findCandidates(step.findDescription, step.alternateLabels, index)
        if (candidates.size < 2) return false
        val bounds = candidates.map { ElementFinder.getBoundsOnScreen(it.node) }
        val centers = bounds.map { Pair(it.centerX(), it.centerY()) }
        val (w, h) = screenSize(context)

        // 1. Remembered pick → point at it, no question.
        val memory = PickMemory.forContext(context)
        memory.load(appPackage, step.findDescription)?.let { remembered ->
            PickMemory.nearestCandidate(remembered, centers, w, h)?.let { i ->
                Log.i(TAG, "AmbiguityFlow: PickMemory hit -> candidate ${i + 1}")
                val b = bounds[i]
                place(ScreenAnalysisPipeline.PipelineResult(b.centerX(), b.centerY(), "pick-memory", 100f, step.findDescription, b.width(), b.height()))
                return true
            }
        }

        // 2. Ask the user (once per step).
        if (circlesShownForKey == stepKey) return false
        circlesShownForKey = stepKey
        active = Active(index, step, appPackage, bounds, centers)
        OverlayManager.hideDot()
        OverlayManager.showNumberedCircles(centers)
        WayloGuidanceService.instance?.speaker?.speak(com.waylo.i18n.AppLanguage.string(context, R.string.which_one_prompt))
        Log.i(TAG, "AmbiguityFlow: asking user to pick among ${centers.size}")
        handler.removeCallbacks(aiHelp)
        handler.postDelayed(aiHelp, AI_HELP_DELAY_MS)
        return true
    }

    /** Fed every TYPE_VIEW_CLICKED. Returns true if the click resolved an active "Which one?". */
    fun onClick(context: Context, node: AccessibilityNodeInfo?, onPicked: (index: Int) -> Unit): Boolean {
        val a = active ?: return false
        node ?: return false
        val clicked = ElementFinder.getBoundsOnScreen(node)
        val i = a.bounds.indexOfFirst { it.contains(clicked.centerX(), clicked.centerY()) || clicked.contains(it.centerX(), it.centerY()) }
        if (i < 0) return false
        val (w, h) = screenSize(context)
        PickMemory.forContext(context).save(a.appPackage, a.step.findDescription, PickMemory.toFraction(a.centers[i].first, a.centers[i].second, w, h))
        Log.i(TAG, "AmbiguityFlow: user tapped candidate ${i + 1}")
        clear()
        onPicked(a.index)
        return true
    }

    /** From the help panel: the AI (or the user, via a number button) chose [number] (1-based), or null for none. */
    fun onNumberChosen(number: Int?, source: AiSource) {
        val a = active ?: return
        Log.i("GUIDO_AI", "AmbiguityFlow: pick=$number source=$source")
        if (number == null || number !in 1..a.centers.size) return
        val b = a.bounds[number - 1]
        // Keep the circles + tap capture active: the real tap still records PickMemory.
        OverlayManager.showDot(b.centerX(), b.centerY(), a.step.instruction, b.width(), b.height())
    }

    fun clear() {
        handler.removeCallbacks(aiHelp)
        active = null
        pendingPick?.markedScreenshot?.recycle()
        pendingPick = null
        OverlayManager.hideNumberedCircles()
    }

    /** Called on a new task so circles can be shown again for the same step index. */
    fun reset() {
        clear()
        circlesShownForKey = null
    }

    private fun askAi() {
        val a = active ?: return
        val service = WayloGuidanceService.instance ?: return
        if (!ScreenCaptureManager.hasPermission()) {
            Log.w(TAG, "AmbiguityFlow: no screen capture permission — skipping AI help")
            return
        }
        ScreenCaptureManager.captureScreen(service) { shot ->
            if (shot == null || active !== a) { shot?.recycle(); return@captureScreen }
            val (w, _) = screenSize(service)
            val marked = NumberedCirclesView.stamp(shot, a.centers, w, service.resources.displayMetrics.density)
            shot.recycle()
            pendingPick = PendingPick(a.step.instruction.ifBlank { a.step.findDescription }, marked, a.centers.size)
            HelpPanelActivity.openPick(service)
        }
    }

    @Suppress("DEPRECATION")
    private fun screenSize(context: Context): Pair<Int, Int> {
        val m = DisplayMetrics()
        (context.getSystemService(Context.WINDOW_SERVICE) as WindowManager).defaultDisplay.getRealMetrics(m)
        return Pair(m.widthPixels, m.heightPixels)
    }
}
