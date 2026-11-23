package com.waylo.ai

/** Where an AI answer came from. */
enum class AiSource { ON_DEVICE, CLOUD, NOT_CONFIGURED, FAILED, CACHE }

/**
 * Result of every [AiRouter] call.
 *
 * @param value             the answer, or null when [source] is NOT_CONFIGURED / FAILED.
 * @param source            where it ran.
 * @param latencyMs         wall-clock time of the call.
 * @param error             short error text for logs (never spoken as-is).
 * @param onDeviceAvailable result of the on-device model status check at call time (null = unknown).
 */
data class AiResult<T>(
    val value: T?,
    val source: AiSource,
    val latencyMs: Long = 0,
    val error: String? = null,
    val onDeviceAvailable: Boolean? = null
) {
    val ok: Boolean get() = value != null && (source == AiSource.ON_DEVICE || source == AiSource.CLOUD || source == AiSource.CACHE)

    companion object {
        fun <T> notConfigured(): AiResult<T> =
            AiResult(null, AiSource.NOT_CONFIGURED, error = "AI not configured (no google-services.json)")
    }
}
