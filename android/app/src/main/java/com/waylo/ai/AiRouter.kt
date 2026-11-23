package com.waylo.ai

import android.graphics.Bitmap
import com.waylo.i18n.AppLanguage

/** The ONLY place in the app that talks to an AI model. (Stub — filled in by Task 2.) */
object AiRouter {
    suspend fun plan(task: String, screenText: String, language: AppLanguage): AiResult<List<Step>> = AiResult.notConfigured()
    suspend fun pickNumber(question: String, markedScreenshot: Bitmap, count: Int, language: AppLanguage): AiResult<Int?> = AiResult.notConfigured()
    suspend fun explain(prompt: String, image: Bitmap?, language: AppLanguage): AiResult<String> = AiResult.notConfigured()
}
