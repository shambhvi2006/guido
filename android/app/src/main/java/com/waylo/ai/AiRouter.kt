package com.waylo.ai

import android.content.Context
import android.graphics.Bitmap
import android.os.SystemClock
import android.util.Log
import com.google.firebase.Firebase
import com.google.firebase.FirebaseApp
import com.google.firebase.ai.GenerativeModel
import com.google.firebase.ai.InferenceMode
import com.google.firebase.ai.InferenceSource
import com.google.firebase.ai.OnDeviceConfig
import com.google.firebase.ai.ai
import com.google.firebase.ai.ondevice.FirebaseAIOnDevice
import com.google.firebase.ai.ondevice.OnDeviceModelStatus
import com.google.firebase.ai.type.GenerativeBackend
import com.google.firebase.ai.type.PublicPreviewAPI
import com.google.firebase.ai.type.content
import com.waylo.BuildConfig
import com.waylo.i18n.AppLanguage
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.withContext

/**
 * The ONLY place in the app that talks to an AI model.
 *
 * Firebase AI Logic hybrid inference: Gemini Nano on the phone first
 * ([InferenceMode.PREFER_ON_DEVICE]), cloud Gemini ([BuildConfig.CLOUD_MODEL])
 * as fallback. On-device only works while a Waylo activity is in the
 * foreground, so callers should run these from [com.waylo.ui.HelpPanelActivity].
 *
 * If the hybrid call throws (e.g. on-device blocked in the background and the
 * SDK doesn't fall back by itself), we retry once with a cloud-only model.
 *
 * Every call is logged with tag `GUIDO_AI`: function, source, latency, error.
 */
@OptIn(PublicPreviewAPI::class)
object AiRouter {

    private const val TAG = "GUIDO_AI"

    /**
     * Inference mode for the main model. Easy to change after the on-device
     * phone test (e.g. to PREFER_IN_CLOUD if Nano is too flaky).
     */
    @Volatile var mode: InferenceMode = InferenceMode.PREFER_ON_DEVICE
        set(value) { field = value; hybridModel = null }

    @Volatile private var appContext: Context? = null
    @Volatile private var hybridModel: GenerativeModel? = null
    @Volatile private var cloudModel: GenerativeModel? = null

    /** Called from WayloApplication.onCreate. */
    fun init(context: Context) {
        appContext = context.applicationContext
    }

    /** True when Firebase was configured at build time and initialised at runtime. */
    fun isConfigured(): Boolean {
        val ctx = appContext ?: return false
        return BuildConfig.FIREBASE_CONFIGURED && FirebaseApp.getApps(ctx).isNotEmpty()
    }

    // ── Public API ────────────────────────────────────────────────────────

    suspend fun plan(task: String, screenText: String, language: AppLanguage): AiResult<List<Step>> =
        run("plan", AiPrompts.planPrompt(task, screenText, language), null) { text ->
            AiPrompts.parsePlan(text).takeIf { it.isNotEmpty() }
        }

    /** Returns AiResult with value = the chosen 1-based number; value null + ok source means "none". */
    suspend fun pickNumber(question: String, markedScreenshot: Bitmap, count: Int, language: AppLanguage): AiResult<Int?> {
        val r = run("pickNumber", AiPrompts.pickNumberPrompt(question, count, language), markedScreenshot) { text ->
            // Wrap so "none" (null) is still a successful answer.
            listOf(AiPrompts.parsePickNumber(text, count))
        }
        return AiResult(r.value?.firstOrNull(), r.source, r.latencyMs, r.error, r.onDeviceAvailable)
    }

    suspend fun explain(prompt: String, image: Bitmap?, language: AppLanguage): AiResult<String> =
        run("explain", AiPrompts.explainPrompt(prompt, language), image) { it.trim().takeIf { t -> t.isNotEmpty() } }

    /** Start the on-device model download (Diagnostics screen). Emits progress. */
    fun downloadOnDevice() = FirebaseAIOnDevice.download()

    /** One tiny text prompt, for the Diagnostics "Run a test" button. */
    suspend fun selfTest(language: AppLanguage): AiResult<String> =
        run("selfTest", "Reply with one short friendly sentence that says the AI is working.", null) {
            it.trim().takeIf { t -> t.isNotEmpty() }
        }

    /** On-device model status, for diagnostics. "UNKNOWN" if the check itself fails. */
    suspend fun onDeviceStatus(): String = try {
        FirebaseAIOnDevice.checkStatus().toString()
    } catch (e: Throwable) {
        "UNKNOWN (${e.javaClass.simpleName}: ${e.message})"
    }

    // ── Internals ─────────────────────────────────────────────────────────

    private suspend fun <T> run(
        fn: String,
        prompt: String,
        image: Bitmap?,
        parse: (String) -> T?
    ): AiResult<T> = withContext(Dispatchers.IO) {
        val start = SystemClock.elapsedRealtime()
        if (!isConfigured()) {
            val r = AiResult.notConfigured<T>()
            log(fn, r); return@withContext r
        }
        val onDeviceAvailable = try {
            FirebaseAIOnDevice.checkStatus() == OnDeviceModelStatus.AVAILABLE
        } catch (e: Throwable) {
            null
        }
        val input = content {
            image?.let { image(it) }
            text(prompt)
        }
        var lastError: String? = null
        for (model in listOf(hybrid(), cloud())) {
            try {
                val response = model.generateContent(input)
                val source = when (response.inferenceSource) {
                    InferenceSource.ON_DEVICE -> AiSource.ON_DEVICE
                    InferenceSource.IN_CLOUD -> AiSource.CLOUD
                    else -> AiSource.CLOUD // cloud-only model: SDK may leave inferenceSource null
                }
                val text = response.text.orEmpty()
                val value = parse(text)
                val latency = SystemClock.elapsedRealtime() - start
                val r = if (value != null) {
                    AiResult<T>(value, source, latency, null, onDeviceAvailable)
                } else {
                    AiResult<T>(null, AiSource.FAILED, latency, "unparseable reply from $source: ${text.take(200)}", onDeviceAvailable)
                }
                log(fn, r); return@withContext r
            } catch (e: Throwable) {
                lastError = "${e.javaClass.simpleName}: ${e.message}"
                Log.w(TAG, "$fn: ${if (model === cloudModel) "cloud" else "hybrid"} model threw $lastError")
            }
        }
        val r = AiResult<T>(null, AiSource.FAILED, SystemClock.elapsedRealtime() - start, lastError, onDeviceAvailable)
        log(fn, r)
        r
    }

    private fun hybrid(): GenerativeModel =
        hybridModel ?: Firebase.ai(backend = GenerativeBackend.googleAI())
            .generativeModel(
                modelName = BuildConfig.CLOUD_MODEL,
                onDeviceConfig = OnDeviceConfig(mode = mode)
            ).also { hybridModel = it }

    private fun cloud(): GenerativeModel =
        cloudModel ?: Firebase.ai(backend = GenerativeBackend.googleAI())
            .generativeModel(modelName = BuildConfig.CLOUD_MODEL)
            .also { cloudModel = it }

    private fun log(fn: String, r: AiResult<*>) {
        AiCallLog.add(fn, r)
        Log.i(TAG, "fn=$fn source=${r.source} latencyMs=${r.latencyMs} onDeviceAvailable=${r.onDeviceAvailable} error=${r.error}")
    }
}
