package com.waylo.ai

import android.graphics.Rect
import android.util.Log
import com.waylo.diagnostics.RunReport
import org.json.JSONObject

/**
 * Records "Waylo got it wrong" events (the volume-button correction flow in
 * `com.waylo.correction.CorrectionFlow`).
 *
 * Waylo Hybrid: the old version POSTed these to our own EC2 server. That
 * server (and AWS) is gone, so corrections are now appended to the local
 * [RunReport] on the phone instead. The old YOLO "auto_success" training-pair
 * logging was removed together with the YOLO detector.
 *
 * TODO(firestore): optionally sync these events to Firestore later.
 */
object FailureReportClient {

    private const val TAG = "WAYLO_DOT"

    data class CorrectedTarget(
        val bounds: Rect?,
        val text: String?,
        val contentDescription: String?,
        val viewId: String?
    )

    /** Record a user_correction event in the local run report. Never throws. */
    fun reportUserCorrection(
        sessionId: String,
        taskDescription: String?,
        stepNumber: Int?,
        findDescription: String,
        correctionText: String?,
        correctedTarget: CorrectedTarget?,
        currentPackage: String?,
        currentActivity: String?
    ) {
        val body = JSONObject().apply {
            put("sessionId", sessionId)
            put("source", "user_correction")
            put("findDescription", findDescription)
            taskDescription?.let { put("taskDescription", it) }
            stepNumber?.let { put("stepNumber", it) }
            correctionText?.let { put("correctionText", it) }
            currentPackage?.let { put("currentPackage", it) }
            currentActivity?.let { put("currentActivity", it) }
            correctedTarget?.let { put("correctedTarget", it.toJson()) }
        }
        try {
            RunReport.event("failure_report $body")
            Log.d(TAG, "FailureReportClient: recorded user_correction locally")
        } catch (e: Exception) {
            Log.w(TAG, "FailureReportClient: could not record (${e.message})")
        }
    }

    /** `internal` so the payload shape stays unit-testable. */
    internal fun CorrectedTarget.toJson(): JSONObject = JSONObject().apply {
        bounds?.let {
            put(
                "bounds",
                JSONObject().apply {
                    put("left", it.left); put("top", it.top); put("right", it.right); put("bottom", it.bottom)
                }
            )
        }
        text?.let { put("text", it) }
        contentDescription?.let { put("contentDescription", it) }
        viewId?.let { put("viewId", it) }
    }
}
