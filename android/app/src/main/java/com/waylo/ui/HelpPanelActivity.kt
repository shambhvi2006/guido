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
import com.waylo.safety.ScamShield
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
        private const val SAFE_TAG = "GUIDO_SAFE"
        private const val DIM_AMOUNT = 0.4f // matches Theme.Waylo.HelpPanel
        const val EXTRA_SCREEN_TEXT = "screen_text"
        const val EXTRA_APP_PACKAGE = "app_package"
        const val EXTRA_TASK = "task"
        const val EXTRA_AUTOSTART = "autostart"
        const val EXTRA_GO_HOME = "go_home"
        const val EXTRA_MODE = "mode"
        const val MODE_PICK = "pick"
        const val MODE_RELAY = "relay"
        const val MODE_SAFE_PASTE = "safe_paste"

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

        /** Home screen "Is this safe?": paste or type a message to check. */
        fun openSafePaste(context: Context) {
            context.startActivity(Intent(context, HelpPanelActivity::class.java).apply {
                if (context !is android.app.Activity) addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
                putExtra(EXTRA_MODE, MODE_SAFE_PASTE)
            })
        }

        fun badgeText(context: Context, source: AiSource): String? = AiBadgeView.labelFor(context, source)
    }

    private lateinit var input: EditText
    private lateinit var status: TextView
    private lateinit var badge: AiBadgeView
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
        findViewById<Button>(R.id.help_read).setOnClickListener {
            ReadToMeActivity.open(this); finish()
        }
        findViewById<Button>(R.id.help_safe).setOnClickListener { checkSafety() }
        findViewById<Button>(R.id.help_say_again).setOnClickListener {
            WayloGuidanceService.instance?.speaker?.repeatLast()
        }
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
            MODE_SAFE_PASTE -> { startSafePaste(); return }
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
                badge.show(r.source)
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
            badge.show(r.source)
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

    /**
     * "Is this safe?": local keyword check first (no AI, works offline); if
     * nothing is found, ask the AI with the screen text (plus a screenshot
     * when the text is very short). Result: a big green / amber / red card,
     * spoken aloud.
     */
    private fun startSafePaste() {
        findViewById<TextView>(R.id.help_title).text = getString(R.string.safe_button)
        findViewById<View>(R.id.help_tools).visibility = View.GONE
        findViewById<View>(R.id.help_mic).visibility = View.GONE
        input.hint = getString(R.string.safe_paste_hint)
        input.minLines = 3
        // Pre-fill from the clipboard if it holds text (the user copied the SMS).
        (getSystemService(CLIPBOARD_SERVICE) as android.content.ClipboardManager).primaryClip
            ?.takeIf { it.itemCount > 0 }?.getItemAt(0)?.coerceToText(this)?.toString()
            ?.takeIf { it.isNotBlank() }?.let { input.setText(it) }
        findViewById<Button>(R.id.help_go).setOnClickListener {
            val text = input.text.toString().trim()
            if (text.isEmpty()) { showStatus(getString(R.string.safe_paste_hint)); return@setOnClickListener }
            checkSafety(text)
        }
    }

    private fun checkSafety(pasted: String? = null) {
        if (busy) return
        val screenText = pasted ?: intent.getStringExtra(EXTRA_SCREEN_TEXT).orEmpty()
        input.visibility = View.GONE
        buttons.visibility = View.GONE
        findViewById<View>(R.id.help_tools).visibility = View.GONE
        findViewById<TextView>(R.id.help_title).text = getString(R.string.safe_button)

        val local = ScamShield.localCheck(ScamShield.rules(this), screenText)
        if (local?.level == ScamShield.LocalLevel.DANGER) {
            Log.i(SAFE_TAG, "local DANGER: '${local.phrase}' + '${local.pressure}' (no AI call)")
            showVerdict(ScamShield.Verdict(
                ScamShield.Risk.DANGER,
                getString(R.string.safe_local_reason, local.phrase.uppercase()),
                getString(R.string.safe_local_do)
            ))
            return
        }
        // A risky word alone (e.g. a real bank OTP SMS) is amber; the AI may
        // still raise it to red, but never lower it.
        val localCareful = local?.let {
            Log.i(SAFE_TAG, "local CAREFUL: '${it.phrase}' alone")
            ScamShield.Verdict(ScamShield.Risk.CAREFUL, getString(R.string.safe_careful_local), "")
        }

        busy = true
        showStatus(getString(R.string.safe_checking))
        lifecycleScope.launch {
            val screenshot = if (pasted == null && screenText.trim().length < ScamShield.SHORT_TEXT_CHARS) captureBehindPanel() else null
            val r = try {
                AiRouter.explain(ScamShield.prompt(screenText, language, screenshot != null), screenshot, language)
            } finally {
                screenshot?.recycle()
            }
            busy = false
            if (isFinishing) return@launch
            badge.show(r.source)
            val verdict = r.value?.let { ScamShield.parse(it) }
            Log.i(SAFE_TAG, "ai source=${r.source} risk=${verdict?.risk} error=${r.error}")
            when {
                verdict?.risk == ScamShield.Risk.DANGER -> showVerdict(verdict)
                localCareful != null -> showVerdict(localCareful)
                verdict != null -> showVerdict(verdict)
                else -> showVerdict(ScamShield.Verdict(ScamShield.Risk.CAREFUL, getString(R.string.safe_unknown), ""))
            }
        }
    }

    private fun showVerdict(v: ScamShield.Verdict) {
        val (title, bg, fg) = when (v.risk) {
            ScamShield.Risk.SAFE -> Triple(R.string.safe_title_safe, 0xFF2E7D32.toInt(), 0xFFFFFFFF.toInt())
            ScamShield.Risk.CAREFUL -> Triple(R.string.safe_title_careful, 0xFFF9A825.toInt(), 0xFF111111.toInt())
            ScamShield.Risk.DANGER -> Triple(R.string.safe_title_danger, 0xFFC62828.toInt(), 0xFFFFFFFF.toInt())
        }
        val text = listOf(getString(title), v.reason, v.todo).filter { it.isNotBlank() }.joinToString("\n\n")
        status.text = text
        status.textSize = 24f
        status.setTextColor(fg)
        status.setBackgroundColor(bg)
        val pad = (16 * resources.displayMetrics.density).toInt()
        status.setPadding(pad, pad, pad, pad)
        status.visibility = View.VISIBLE
        speak(text.replace("\n\n", ". "))
        if (v.risk == ScamShield.Risk.DANGER) onScamWarning()
    }

    /** Caregiver feed: only the event type and the app's package — never the screen text. */
    private fun onScamWarning() {
        com.waylo.family.FamilyLink.log(this, com.waylo.family.FamilyEvents.SCAM_WARNING, null,
            intent.getStringExtra(EXTRA_APP_PACKAGE))
    }

    /**
     * Screenshot of the app under the panel: hide our card and dim, wait a
     * frame or two, capture, restore. Null if screen capture isn't allowed.
     */
    private suspend fun captureBehindPanel(): android.graphics.Bitmap? {
        if (!com.waylo.screenshot.ScreenCaptureManager.hasPermission()) return null
        val root = findViewById<View>(R.id.help_root)
        root.visibility = View.INVISIBLE
        window.setDimAmount(0f)
        delay(250)
        val bmp = kotlinx.coroutines.suspendCancellableCoroutine<android.graphics.Bitmap?> { cont ->
            com.waylo.screenshot.ScreenCaptureManager.captureScreen(this) { b -> if (cont.isActive) cont.resume(b) {} }
        }
        root.visibility = View.VISIBLE
        window.setDimAmount(DIM_AMOUNT)
        return bmp
    }

    private fun finishPick(number: Int, source: AiSource) {
        if (isFinishing) return
        AmbiguityFlow.onNumberChosen(number, source)
        finish()
        overridePendingTransition(0, 0)
    }

    private fun speak(text: String) {
        WayloGuidanceService.instance?.speaker?.speak(text)
        findViewById<View>(R.id.help_say_again).visibility = View.VISIBLE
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
        badge.show(source)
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
