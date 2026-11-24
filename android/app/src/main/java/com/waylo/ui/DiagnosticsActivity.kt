package com.waylo.ui

import android.os.Bundle
import android.text.format.DateFormat
import android.util.Log
import android.widget.Button
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.google.firebase.ai.ondevice.DownloadStatus
import com.waylo.BuildConfig
import com.waylo.R
import com.waylo.ai.AiCallLog
import com.waylo.ai.AiRouter
import com.waylo.ai.AiSource
import com.waylo.i18n.AppLanguage
import kotlinx.coroutines.launch

/**
 * Settings → Diagnostics. For the phone test and the demo: is Nano here,
 * is Firebase set up, where did the last AI calls run. Calls made from this
 * screen run with Guido in front, so on-device Nano may answer.
 *
 * Tester-facing, so English only (decision: not translated).
 */
class DiagnosticsActivity : AppCompatActivity() {

    companion object { private const val TAG = "GUIDO_DIAG" }

    private lateinit var nano: TextView
    private lateinit var download: Button
    private lateinit var testResult: TextView
    private lateinit var calls: TextView

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = GuidoUi.dp(this, 20)
        val col = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; setPadding(pad, pad, pad, pad) }
        col.addView(GuidoUi.text(this, "Diagnostics", 30f, bold = true))

        col.addView(GuidoUi.text(this, "Firebase: " + if (BuildConfig.FIREBASE_CONFIGURED) "✅ google-services.json present" else "❌ no google-services.json in this build", 20f))
        col.addView(GuidoUi.text(this, "App Check: " + if (BuildConfig.FIREBASE_CONFIGURED) "debug provider installed (token must be registered in the console)" else "❌ not configured", 20f))
        col.addView(GuidoUi.text(this, "Cloud model: ${BuildConfig.CLOUD_MODEL}\nOn-device model: Gemini Nano (Android AICore, chosen by the system)", 20f))

        nano = GuidoUi.text(this, "Nano status: checking…", 22f, bold = true)
        col.addView(nano)
        download = GuidoUi.button(this, "⬇️ Download Nano") { startDownload() }.apply { visibility = android.view.View.GONE }
        col.addView(download)

        col.addView(GuidoUi.button(this, "▶️ Run a test") { runTest() })
        testResult = GuidoUi.text(this, "", 22f)
        col.addView(testResult)

        col.addView(GuidoUi.text(this, "Last AI calls", 24f, bold = true))
        calls = GuidoUi.text(this, "", 20f)
        col.addView(calls)
        col.addView(GuidoUi.button(this, getString(R.string.close), R.color.navy_elevated) { finish() })

        setContentView(ScrollView(this).apply {
            setBackgroundColor(ContextCompat.getColor(context, R.color.navy))
            addView(col, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT))
        })
        refreshStatus()
    }

    override fun onResume() {
        super.onResume()
        renderCalls()
    }

    private fun refreshStatus() {
        lifecycleScope.launch {
            val status = AiRouter.onDeviceStatus()
            Log.i(TAG, "nano status=$status")
            nano.text = "Nano status: $status"
            download.visibility = if (status == "DOWNLOADABLE") android.view.View.VISIBLE else android.view.View.GONE
        }
    }

    private fun startDownload() {
        download.isEnabled = false
        lifecycleScope.launch {
            var total = 0L
            try {
                AiRouter.downloadOnDevice().collect { s ->
                    when (s) {
                        is DownloadStatus.DownloadStarted -> { total = s.bytesToDownload; nano.text = "Nano: download started (${total / 1_000_000} MB)" }
                        is DownloadStatus.DownloadInProgress -> {
                            val pct = if (total > 0) (100 * s.totalBytesDownloaded / total) else 0
                            nano.text = "Nano: downloading… $pct%"
                        }
                        is DownloadStatus.DownloadCompleted -> nano.text = "Nano: ✅ downloaded"
                        is DownloadStatus.DownloadFailed -> nano.text = "Nano: download failed (see logcat GUIDO_DIAG)"
                        else -> {}
                    }
                    Log.i(TAG, "download: ${nano.text}")
                }
            } catch (e: Exception) {
                nano.text = "Nano: download failed — ${e.message}"
                Log.w(TAG, "download threw", e)
            }
            download.isEnabled = true
            refreshStatus()
        }
    }

    private fun runTest() {
        testResult.text = "Thinking…"
        lifecycleScope.launch {
            val r = AiRouter.selfTest(AppLanguage.current(this@DiagnosticsActivity))
            testResult.text = "${label(r.source)} · ${r.latencyMs} ms\n" + (r.value ?: "Error: ${r.error}")
            renderCalls()
        }
    }

    private fun label(s: AiSource) = when (s) {
        AiSource.ON_DEVICE -> "🔒 on device"
        AiSource.CLOUD -> "☁️ cloud"
        AiSource.CACHE -> "⚡ remembered"
        AiSource.NOT_CONFIGURED -> "⚙️ not set up"
        AiSource.FAILED -> "❌ failed"
    }

    private fun renderCalls() {
        val list = AiCallLog.recent()
        calls.text = if (list.isEmpty()) "No AI calls yet." else list.joinToString("\n\n") { e ->
            val t = DateFormat.format("HH:mm:ss", e.atMillis)
            "$t  ${e.fn}  ${label(e.source)}  ${e.latencyMs} ms" + (e.error?.let { "\n   $it" } ?: "")
        }
    }
}
