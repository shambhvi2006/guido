// Plan fetching. Waylo Hybrid: no backend server any more — plans come from
// AiRouter (Firebase AI Logic, on-device first, cloud fallback).
package com.waylo.ai

import android.util.Log
import com.waylo.i18n.AppLanguage

object GeminiClient {

    /** Sentinel [Plan.error]: AI call failed (network / model error). */
    const val NETWORK_ERROR = "network_error"

    /** Sentinel [Plan.error]: Firebase isn't set up in this build (no google-services.json). */
    const val NOT_CONFIGURED = "not_configured"

    /** Last result's source, so the UI can show the on-device / cloud badge. */
    @Volatile var lastSource: AiSource? = null
        private set

    /** Ask [AiRouter] for a plan. Never throws. */
    suspend fun getPlan(task: String, screenText: String, language: AppLanguage, appPackage: String? = null): Plan {
        val result = AiRouter.plan(task, screenText, language)
        lastSource = result.source
        Log.i("WAYLO_DOT", "GeminiClient.getPlan source=${result.source} steps=${result.value?.size}")
        return when {
            result.source == AiSource.NOT_CONFIGURED ->
                Plan(null, null, emptyList(), error = NOT_CONFIGURED, errorDetail = result.error)
            result.value.isNullOrEmpty() ->
                Plan(null, null, emptyList(), error = NETWORK_ERROR, errorDetail = result.error)
            else -> Plan(appPackage, null, result.value)
        }
    }
}
