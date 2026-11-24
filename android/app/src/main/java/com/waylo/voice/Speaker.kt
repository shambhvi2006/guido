package com.waylo.voice

import android.content.Context
import android.content.Intent
import android.speech.tts.TextToSpeech
import android.util.Log
import com.waylo.i18n.AppLanguage
import java.util.Locale
import java.util.UUID

/**
 * Text-to-Speech wrapper (in the user's chosen AppLanguage) with guaranteed-safe initialisation.
 *
 * Calls to [speak] before the engine has finished initialising are queued and
 * flushed automatically once [onInit] reports success. This prevents the common
 * "nothing is spoken" bug where speak() is invoked before the engine is ready.
 */
/**
 * @param showCaptions when Sound is off, show the text as an overlay caption.
 *   Screens that already show the text themselves pass false.
 */
class Speaker(private val context: Context, private val showCaptions: Boolean = true) : TextToSpeech.OnInitListener {

    companion object {
        private const val TAG = "Guido"
        private const val PREFS = "guido_speech"
        private const val KEY_SLOW = "slow"
        const val SLOW_RATE = 0.75f

        /** "Slow" speech setting (Settings screen). Default: normal. */
        fun isSlow(context: Context): Boolean =
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_SLOW, false)

        private const val KEY_SOUND = "sound_on"

        /** Sound on (default) = speak. Off = captions only (quiet places, demo videos). */
        fun isSoundOn(context: Context): Boolean =
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getBoolean(KEY_SOUND, true)

        fun setSoundOn(context: Context, on: Boolean) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_SOUND, on).apply()
        }

        fun setSlow(context: Context, slow: Boolean) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putBoolean(KEY_SLOW, slow).apply()
        }

        /**
         * Returns true if at least one TTS engine is installed on the device.
         * Use this to warn the user when no engine is available.
         */
        fun isTtsAvailable(context: Context): Boolean {
            val intent = Intent(TextToSpeech.Engine.ACTION_CHECK_TTS_DATA)
            val resolved = context.packageManager.queryIntentActivities(intent, 0)
            return resolved.isNotEmpty()
        }
    }

    private var tts: TextToSpeech? = null
    private var appliedLanguage: AppLanguage? = null

    /**
     * Use the user's chosen language (en-IN / hi-IN / pa-IN). If the phone's
     * TTS engine doesn't have it, fall back to English and log GUIDO_LANG.
     */
    private fun applyLanguage() {
        val lang = AppLanguage.current(context)
        if (lang == appliedLanguage) return
        appliedLanguage = lang
        val result = tts?.setLanguage(lang.locale)
        if (result == TextToSpeech.LANG_MISSING_DATA || result == TextToSpeech.LANG_NOT_SUPPORTED) {
            Log.w("GUIDO_LANG", "TTS has no ${lang.tag} (result=$result) — falling back to English")
            tts?.setLanguage(Locale("en", "IN"))
        } else {
            Log.i("GUIDO_LANG", "TTS language set to ${lang.tag}")
        }
    }
    private fun caption(text: String) {
        tts?.stop()
        if (showCaptions) com.waylo.overlay.OverlayManager.showCaption(text)
    }

    private fun applyRate() {
        tts?.setSpeechRate(if (isSlow(context)) SLOW_RATE else 1.0f)
    }

    private var isReady = false
    private val pendingQueue = mutableListOf<String>()

    init {
        tts = TextToSpeech(context, this)
    }

    override fun onInit(status: Int) {
        if (status == TextToSpeech.SUCCESS) {
            applyLanguage()
            isReady = true
            // Flush anything queued before init finished.
            pendingQueue.forEach { speakNow(it) }
            pendingQueue.clear()
        } else {
            Log.e(TAG, "TTS init failed with status: $status")
        }
    }

    /**
     * Speak [text] immediately, or queue it if the engine isn't ready yet.
     * Uses QUEUE_FLUSH — this CANCELS whatever is currently playing, even
     * mid-utterance. Use [speakQueued] instead when [text] should wait for
     * anything already speaking to finish (e.g. a short follow-up prompt).
     */
    /** The last thing said, for the "Say it again" buttons. */
    @Volatile var lastSpoken: String? = null
        private set

    /** Say the last thing again. False if nothing has been said yet. */
    fun repeatLast(): Boolean {
        val text = lastSpoken ?: return false
        speak(text)
        return true
    }

    fun speak(text: String) {
        if (text.isBlank()) return
        lastSpoken = text
        Log.e("GUIDO_DOT", "Speaker.speak (flush): \"$text\"")
        if (!isSoundOn(context)) { caption(text); return }
        if (isReady) speakNow(text) else pendingQueue.add(text)
    }

    /** Add [text] to the end of the speech queue (or pending queue if not ready). */
    fun speakQueued(text: String) {
        if (text.isBlank()) return
        lastSpoken = text
        if (!isSoundOn(context)) { caption(text); return }
        Log.e("GUIDO_DOT", "Speaker.speakQueued: \"$text\"")
        if (isReady) {
            applyLanguage()
            applyRate()
            tts?.speak(text, TextToSpeech.QUEUE_ADD, null, UUID.randomUUID().toString())
        } else {
            pendingQueue.add(text)
        }
    }

    private fun speakNow(text: String) {
        applyLanguage() // picks up a language change made after the engine started
        applyRate()
        tts?.speak(text, TextToSpeech.QUEUE_FLUSH, null, UUID.randomUUID().toString())
    }

    fun stop() {
        tts?.stop()
    }

    fun shutdown() {
        tts?.shutdown()
        isReady = false
    }

    fun isSpeaking(): Boolean = tts?.isSpeaking ?: false
}
