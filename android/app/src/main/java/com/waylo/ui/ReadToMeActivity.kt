package com.waylo.ui

import android.Manifest
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.Bitmap
import android.graphics.Matrix
import android.os.Bundle
import android.util.Log
import android.view.View
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import androidx.activity.result.contract.ActivityResultContracts
import androidx.appcompat.app.AppCompatActivity
import androidx.camera.core.CameraSelector
import androidx.camera.core.ImageCapture
import androidx.camera.core.ImageCaptureException
import androidx.camera.core.ImageProxy
import androidx.camera.core.Preview
import androidx.camera.lifecycle.ProcessCameraProvider
import androidx.camera.view.PreviewView
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import com.waylo.R
import com.waylo.ai.AiPrompts
import com.waylo.ai.AiRouter
import com.waylo.i18n.AppLanguage
import com.waylo.voice.Speaker
import kotlinx.coroutines.launch

/**
 * "Read this to me": photograph a bill, letter, medicine box or SMS and hear
 * a short, simple explanation. The AI call runs here, in Guido's own
 * foreground screen, so on-device Nano may answer.
 *
 * Privacy: the photo is taken into memory with CameraX (OnImageCapturedCallback)
 * and is never written to storage; the Bitmap is recycled after the call.
 */
class ReadToMeActivity : AppCompatActivity() {

    companion object {
        private const val TAG = "GUIDO_READ"
        /** Long edge of the image we send. On-device takes one image; keep it small. */
        private const val MAX_EDGE_PX = 1280

        fun open(context: Context) {
            context.startActivity(Intent(context, ReadToMeActivity::class.java).apply {
                if (context !is android.app.Activity) addFlags(Intent.FLAG_ACTIVITY_NEW_TASK)
            })
        }
    }

    private val language by lazy { AppLanguage.current(this) }
    private lateinit var speaker: Speaker
    private lateinit var preview: PreviewView
    private lateinit var status: android.widget.TextView
    private lateinit var answer: android.widget.TextView
    private lateinit var badge: AiBadgeView
    private lateinit var takeButton: View
    private lateinit var afterButtons: LinearLayout
    private var imageCapture: ImageCapture? = null
    private var busy = false

    private val cameraPermission = registerForActivityResult(ActivityResultContracts.RequestPermission()) { granted ->
        if (granted) startCamera() else say(getString(R.string.read_no_camera))
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        speaker = Speaker(this, showCaptions = false) // the answer is already on screen
        val pad = GuidoUi.dp(this, 20)

        preview = PreviewView(this)
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
        }
        col.addView(GuidoUi.text(this, getString(R.string.read_title), 30f, bold = true))
        col.addView(preview, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, GuidoUi.dp(this, 360)))
        status = GuidoUi.text(this, getString(R.string.read_hint), 22f)
        col.addView(status)
        badge = AiBadgeView(this)
        col.addView(badge, LinearLayout.LayoutParams(LinearLayout.LayoutParams.WRAP_CONTENT, LinearLayout.LayoutParams.WRAP_CONTENT))
        answer = GuidoUi.text(this, "", 26f).apply { visibility = View.GONE }
        col.addView(answer)
        takeButton = GuidoUi.button(this, getString(R.string.read_take_photo)) { takePhoto() }
        col.addView(takeButton)
        afterButtons = LinearLayout(this).apply { orientation = LinearLayout.VERTICAL; visibility = View.GONE }
        afterButtons.addView(GuidoUi.button(this, getString(R.string.say_again)) { speaker.repeatLast() })
        afterButtons.addView(GuidoUi.button(this, getString(R.string.read_another), R.color.navy_elevated) { resetForPhoto() })
        col.addView(afterButtons)
        col.addView(GuidoUi.button(this, getString(R.string.close), R.color.navy_elevated) { finish() })

        setContentView(ScrollView(this).apply {
            setBackgroundColor(ContextCompat.getColor(context, R.color.navy))
            addView(col, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT))
        })

        if (ContextCompat.checkSelfPermission(this, Manifest.permission.CAMERA) == PackageManager.PERMISSION_GRANTED) {
            startCamera()
        } else {
            cameraPermission.launch(Manifest.permission.CAMERA)
        }
        speaker.speak(getString(R.string.read_hint))
    }

    override fun onDestroy() {
        speaker.shutdown()
        super.onDestroy()
    }

    private fun say(text: String) {
        status.text = text
        speaker.speak(text)
    }

    private fun startCamera() {
        val future = ProcessCameraProvider.getInstance(this)
        future.addListener({
            try {
                val provider = future.get()
                val p = Preview.Builder().build().also { it.surfaceProvider = preview.surfaceProvider }
                val capture = ImageCapture.Builder()
                    .setCaptureMode(ImageCapture.CAPTURE_MODE_MINIMIZE_LATENCY)
                    .build()
                provider.unbindAll()
                provider.bindToLifecycle(this@ReadToMeActivity, CameraSelector.DEFAULT_BACK_CAMERA, p, capture)
                imageCapture = capture
            } catch (e: Exception) {
                Log.e(TAG, "Camera start failed", e)
                say(getString(R.string.read_failed))
            }
        }, ContextCompat.getMainExecutor(this))
    }

    private fun takePhoto() {
        if (busy) return
        val capture = imageCapture ?: run { cameraPermission.launch(Manifest.permission.CAMERA); return }
        busy = true
        say(getString(R.string.read_reading))
        capture.takePicture(ContextCompat.getMainExecutor(this), object : ImageCapture.OnImageCapturedCallback() {
            override fun onCaptureSuccess(image: ImageProxy) {
                val bitmap = try { toUprightBitmap(image) } finally { image.close() }
                explain(bitmap)
            }

            override fun onError(exception: ImageCaptureException) {
                Log.e(TAG, "Capture failed", exception)
                busy = false
                say(getString(R.string.read_failed))
            }
        })
    }

    private fun explain(bitmap: Bitmap) {
        preview.visibility = View.GONE
        takeButton.visibility = View.GONE
        lifecycleScope.launch {
            val result = try {
                AiRouter.explain(AiPrompts.readThisPrompt(language), bitmap, language)
            } finally {
                bitmap.recycle() // never kept, never saved
            }
            busy = false
            Log.i(TAG, "read source=${result.source} latencyMs=${result.latencyMs} error=${result.error}")
            badge.show(result.source)
            val text = result.value ?: getString(
                if (result.source == com.waylo.ai.AiSource.NOT_CONFIGURED) R.string.help_not_configured else R.string.read_failed
            )
            status.visibility = View.GONE
            answer.text = text
            answer.visibility = View.VISIBLE
            afterButtons.visibility = View.VISIBLE
            speaker.speak(text)
        }
    }

    private fun resetForPhoto() {
        speaker.stop()
        answer.visibility = View.GONE
        afterButtons.visibility = View.GONE
        badge.visibility = View.GONE
        status.visibility = View.VISIBLE
        status.text = getString(R.string.read_hint)
        preview.visibility = View.VISIBLE
        takeButton.visibility = View.VISIBLE
    }

    /** ImageProxy → upright Bitmap, long edge at most [MAX_EDGE_PX]. */
    private fun toUprightBitmap(image: ImageProxy): Bitmap {
        val raw = image.toBitmap()
        val scale = minOf(1f, MAX_EDGE_PX.toFloat() / maxOf(raw.width, raw.height))
        val m = Matrix().apply {
            postScale(scale, scale)
            postRotate(image.imageInfo.rotationDegrees.toFloat())
        }
        val out = Bitmap.createBitmap(raw, 0, 0, raw.width, raw.height, m, true)
        if (out !== raw) raw.recycle()
        return out
    }
}
