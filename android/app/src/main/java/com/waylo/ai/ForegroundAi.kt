package com.waylo.ai

import android.content.Context
import android.graphics.Bitmap
import android.util.Log
import com.waylo.i18n.AppLanguage
import com.waylo.ui.HelpPanelActivity
import kotlinx.coroutines.CompletableDeferred
import kotlinx.coroutines.withTimeoutOrNull

/**
 * Runs an [AiRouter.explain] call from the help panel instead of the
 * background service, so on-device Gemini Nano is allowed to answer (Nano
 * only runs while Guido is the top foreground app).
 *
 * The caller captures its screenshot FIRST (once the panel is up, the screen
 * shows Guido), then calls [explain]. We park the request here, open
 * [HelpPanelActivity] in relay mode, and it hands back the result.
 *
 * If the panel never picks the request up (some phones block opening
 * activities from the background), we make the call directly after
 * [PICKUP_TIMEOUT_MS]; that one will run in the cloud.
 */
object ForegroundAi {

    private const val TAG = "GUIDO_AI"
    private const val PICKUP_TIMEOUT_MS = 4_000L
    private const val ANSWER_TIMEOUT_MS = 45_000L

    class Request(
        val prompt: String,
        val image: Bitmap?,
        val language: AppLanguage,
        val result: CompletableDeferred<AiResult<String>> = CompletableDeferred()
    )

    private var pending: Request? = null
    /** Called by the help panel: takes the waiting request, if any. */
    @Synchronized
    fun take(): Request? = pending.also { pending = null }

    @Synchronized
    private fun park(req: Request) { pending = req }

    /** Removes [req] if the panel hasn't taken it yet. True if we removed it. */
    @Synchronized
    private fun unpark(req: Request): Boolean =
        if (pending === req) { pending = null; true } else false

    suspend fun explain(context: Context, prompt: String, image: Bitmap?, language: AppLanguage): AiResult<String> {
        val req = Request(prompt, image, language)
        park(req)
        try {
            HelpPanelActivity.openRelay(context)
        } catch (e: Exception) {
            Log.w(TAG, "ForegroundAi: couldn't open help panel (${e.message}); calling from background")
            unpark(req)
            return AiRouter.explain(prompt, image, language)
        }
        withTimeoutOrNull(PICKUP_TIMEOUT_MS) { req.result.await() }?.let { return it }
        if (unpark(req)) {
            Log.w(TAG, "ForegroundAi: help panel didn't open in ${PICKUP_TIMEOUT_MS}ms; calling from background (cloud)")
            return AiRouter.explain(prompt, image, language)
        }
        // The panel has it and is still thinking.
        return withTimeoutOrNull(ANSWER_TIMEOUT_MS) { req.result.await() } ?: AiResult(null, AiSource.FAILED, error = "timeout waiting for help panel")
    }
}
