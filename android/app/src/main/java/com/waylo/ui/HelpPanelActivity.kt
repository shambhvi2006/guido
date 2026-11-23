package com.waylo.ui

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.util.Log
import android.view.View
import android.widget.Button
import android.widget.EditText
import android.widget.LinearLayout
import android.widget.TextView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.lifecycle.lifecycleScope
import com.waylo.R
import com.waylo.ai.AiRouter
import com.waylo.ai.AiSource
import com.waylo.ai.Step
import com.waylo.guidance.AmbiguityFlow
import com.waylo.guidance.FinancialAppGuard
import com.waylo.guidance.GuidanceEngine
import com.waylo.i18n.AppLanguage
import com.waylo.service.WayloGuidanceService
import com.waylo.voice.MicHandler
import com.waylo.data.PlanCache
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.delay
import kotlinx.coroutines.withContext
import kotlinx.coroutines.launch

/**
 * "The help panel": a small translucent Waylo activity opened ON TOP of
 * whatever app the user is in. Every AI call is made from here, because
 * on-device Gemini Nano only runs while Waylo is the foreground app.
 *
 * Flow (PLAN mode): user speaks/types a task → "Thinking…" → [AiRouter.plan]
 * → badge shows where the AI ran → panel closes → plan goes to [GuidanceEngine].
 *
 * The caller must capture the screen text BEFORE opening the panel (once the
 * panel is up, the accessibility tree describes Waylo, not the other app).
 */
class HelpPanelActivity : AppCompatActivity() {

    companion object {
        private const val TAG = "GUIDO_AI"
        const val EXTRA_SCREEN_TEXT = "screen_text"
        const val EXTRA_APP_PACKAGE = "app_package"
        const val EXTRA_TASK = "task"
        const val EXTRA_AUTOSTART = "autostart"
        const val EXTRA_GO_HOME = "go_home"
        const val EXTRA_MODE = "mode"
        const val MODE_PICK = "pick"
        const val MODE_RELAY = "relay"

        /** Badge shown after the panel closes, so it's visible for a moment. */
        private const val BADGE_HOLD_MS = 1200L
        private const val RELAY_BADGE_HOLD_MS = 700L

        /** Open the panel over the current app, snapshotting its screen first. */
        fun open(context: Context, task: String? = null, autoStart: Boolean = false, goHome: Boolean = false) {
            val intent = Intent(context, HelpPanelActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                putExtra(EXTRA_SCREEN_TEXT, GuidanceEngine.currentScreenText())
                putExtra(EXTRA_APP_PACKAGE, GuidanceEngine.getLastKnownForegroundPackage())
                task?.let { putExtra(EXTRA_TASK, it) }
                putExtra(EXTRA_AUTOSTART, autoStart)
                putExtra(EXTRA_GO_HOME, goHome)
            }
            context.startActivity(intent)
        }

        /** "Which one?" AI help: [AmbiguityFlow.pendingPick] must be set first. */
        fun openPick(context: Context) {
            context.startActivity(Intent(context, HelpPanelActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                putExtra(EXTRA_MODE, MODE_PICK)
            })
        }

        /** Run a waiting [com.waylo.ai.ForegroundAi] request from the foreground. */
        fun openRelay(context: Context) {
            context.startActivity(Intent(context, HelpPanelActivity::class.java).apply {
                addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                putExtra(EXTRA_MODE, MODE_RELAY)
            })
        }

        fun badgeText(context: Context, source: AiSource): String? = when (source) {
            AiSource.ON_DEVICE -> context.getString(R.string.help_badge_on_device)
            AiSource.CLOUD -> context.getString(R.string.help_badge_cloud)
            AiSource.CACHE -> context.getString(R.string.help_badge_remembered)
            else -> null
        }
    }

    private lateinit var input: EditText
    private lateinit var status: TextView
    private lateinit var badge: TextView
    private lateinit var buttons: View
    private var busy = false
    private var relayRequest: com.waylo.ai.ForegroundAi.Request? = null

    private val language by lazy { AppLanguage.current(this) }

    private val speechLauncher = registerForActivityResult(ActivityResultContracts.StartActivityForResult()) { result ->
        MicHandler.extractTranscript(result.data)?.let { text ->
            input.setText(text)
            submit()
        }
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        setContentView(R.layout.activity_help_panel)
        input = findViewById(R.id.help_input)
        status = findViewById(R.id.help_status)
        badge = findViewById(R.id.help_badge)
        buttons = findViewById(R.id.help_buttons)

        // Tapping the dimmed area outside the card closes the panel.
        findViewById<View>(R.id.help_root).setOnClickListener { if (!busy) finish() }
        findViewById<Button>(R.id.help_close).setOnClickListener { finish() }
        findViewById<Button>(R.id.help_go).setOnClickListener { submit() }
        findViewById<Button>(R.id.help_mic).setOnClickListener {
            try {
                speechLauncher.launch(MicHandler.buildRecognizerIntent(this, language))
            } catch (e: Exception) {
                Log.w(TAG, "No speech recognizer: ${e.message}")
            }
        }

        WayloGuidanceService.start(this) // the overlay + voice live in the service

        when (intent.getStringExtra(EXTRA_MODE)) {
            MODE_PICK -> { startPick(); return }
            MODE_RELAY -> { startRelay(); return }
        }
        intent.getStringExtra(EXTRA_TASK)?.let { input.setText(it) }
        if (intent.getBooleanExtra(EXTRA_AUTOSTART, false)) submit()
    }

    /**
     * PICK mode ("Which one?"): big number buttons the user can tap, while
     * AiRouter.pickNumber looks at the screenshot with the numbers drawn on it.
     */
    private fun startPick() {
        val pending = AmbiguityFlow.pendingPick ?: run { finish(); return }
        findViewById<TextView>(R.id.help_title).text = getString(R.string.which_one_title)
        input.visibility = View.GONE
        buttons.visibility = View.GONE
        val choices = findViewById<LinearLayout>(R.id.help_choices)
        choices.visibility = View.VISIBLE
        val size = (72 * resources.displayMetrics.density).toInt()
        for (n in 1..pending.count) {
            choices.addView(Button(this).apply {
                text = n.toString()
                textSize = 28f
                setOnClickListener { finishPick(n, AiSource.NOT_CONFIGURED) }
            }, LinearLayout.LayoutParams(0, size, 1f).apply { marginEnd = 8 })
        }
        showStatus(getString(R.string.help_thinking))
        busy = true
        lifecycleScope.launch {
            val r = AiRouter.pickNumber(pending.question, pending.markedScreenshot, pending.count, language)
            busy = false
            if (isFinishing) return@launch
            if (r.value != null) {
                badgeText(this@HelpPanelActivity, r.source)?.let { badge.text = it; badge.visibility = View.VISIBLE }
                showStatus("${getString(R.string.which_one_title)} → ${r.value}")
                delay(BADGE_HOLD_MS)
                finishPick(r.value, r.source)
            } else {
                // AI couldn't decide (or isn't set up): leave the number buttons for the user.
                showStatus(getString(R.string.which_one_prompt))
            }
        }
    }

    /**
     * RELAY mode: a background caller (the screenshot fallback) parked an AI
     * request in [com.waylo.ai.ForegroundAi]. Run it here, in the foreground,
     * so Nano may answer; show the badge; hand the answer back; close.
     */
    private fun startRelay() {
        val req = com.waylo.ai.ForegroundAi.take() ?: run { finish(); return }
        relayRequest = req
        findViewById<TextView>(R.id.help_title).text = getString(R.string.g_checking_screen)
        input.visibility = View.GONE
        buttons.visibility = View.GONE
        showStatus(getString(R.string.help_thinking))
        busy = true
        lifecycleScope.launch {
            val r: com.waylo.ai.AiResult<String> = try {
                AiRouter.explain(req.prompt, req.image, req.language)
            } catch (e: Exception) {
                com.waylo.ai.AiResult<String>(null, AiSource.FAILED, error = e.message)
            }
            badgeText(this@HelpPanelActivity, r.source)?.let { badge.text = it; badge.visibility = View.VISIBLE }
            req.result.complete(r)
            busy = false
            delay(RELAY_BADGE_HOLD_MS)
            finish()
            overridePendingTransition(0, 0)
        }
    }

    override fun onDestroy() {
        super.onDestroy()
        // Closed (e.g. Back) before the answer came back: let the waiting caller move on.
        relayRequest?.result?.complete(com.waylo.ai.AiResult(null, AiSource.FAILED, error = "help panel closed"))
    }

    private fun finishPick(number: Int, source: AiSource) {
        if (isFinishing) return
        AmbiguityFlow.onNumberChosen(number, source)
        finish()
        overridePendingTransition(0, 0)
    }

    private fun speak(text: String) {
        WayloGuidanceService.instance?.speaker?.speak(text)
    }

    private fun showStatus(text: String) {
        status.text = text
        status.visibility = View.VISIBLE
    }

    private fun submit() {
        if (busy) return
        val task = input.text.toString().trim()
        if (task.isEmpty()) {
            showStatus(getString(R.string.help_empty)); speak(getString(R.string.help_empty)); return
        }
        if (FinancialAppGuard.mentionsFinancialApp(task)) {
            val msg = FinancialAppGuard.refusalMessage()
            showStatus(msg); speak(msg); return
        }
        val screenText = intent.getStringExtra(EXTRA_SCREEN_TEXT).orEmpty()
        val appPackage = intent.getStringExtra(EXTRA_APP_PACKAGE)

        busy = true
        buttons.visibility = View.GONE
        showStatus(getString(R.string.help_thinking))

        lifecycleScope.launch {
            // On-device memory first: a plan that worked before for this task,
            // language and app needs no AI call at all.
            val cached = withContext(Dispatchers.IO) { PlanCache.get(this@HelpPanelActivity).get(task, language, appPackage) }
            if (cached != null) {
                Log.i(PlanCache.TAG, "HIT -> using remembered plan (${cached.size} steps)")
                startGuidance(task, cached, appPackage, AiSource.CACHE)
                return@launch
            }
            val result = AiRouter.plan(task, screenText, language)
            val steps = result.value
            when {
                result.source == AiSource.NOT_CONFIGURED -> fail(getString(R.string.help_not_configured))
                steps.isNullOrEmpty() -> fail(getString(R.string.help_failed))
                else -> startGuidance(task, steps, appPackage, result.source)
            }
        }
    }

    private fun fail(message: String) {
        busy = false
        buttons.visibility = View.VISIBLE
        showStatus(message)
        speak(message)
    }

    private suspend fun startGuidance(task: String, steps: List<Step>, appPackage: String?, source: AiSource) {
        badgeText(this, source)?.let { badge.text = it; badge.visibility = View.VISIBLE }
        showStatus(getString(R.string.help_got_it))
        delay(BADGE_HOLD_MS)
        GuidanceEngine.lastPlanSource = source
        // Saved to PlanCache only if the task completes (see GuidanceEngine.taskComplete).
        GuidanceEngine.planCacheKey = GuidanceEngine.PlanCacheKey(task, language, appPackage)
        GuidanceEngine.start(task, steps, appPackage, null)
        if (intent.getBooleanExtra(EXTRA_GO_HOME, false)) {
            startActivity(Intent(Intent.ACTION_MAIN).apply {
                addCategory(Intent.CATEGORY_HOME)
                flags = Intent.FLAG_ACTIVITY_NEW_TASK
            })
        }
        finish()
        overridePendingTransition(0, 0)
    }
}
