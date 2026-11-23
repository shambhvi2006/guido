package com.waylo.family

/**
 * What the phone may tell the family dashboard — pure, unit-tested.
 * Only the event type, the task text the user asked for, the app name,
 * the language and where the AI ran. Never screenshots, screen text, OTPs
 * or other personal data.
 */
object FamilyEvents {
    const val TASK_STARTED = "task_started"
    const val TASK_COMPLETED = "task_completed"
    const val STUCK = "stuck"
    const val SCAM_WARNING = "scam_warning"
    val TYPES = setOf(TASK_STARTED, TASK_COMPLETED, STUCK, SCAM_WARNING)

    /** Allowed field names (mirrors the keys().hasOnly() check in firestore.rules). */
    val FIELDS = setOf("type", "task", "app", "language", "ai", "at")

    private const val MAX_TASK_CHARS = 120

    /** Long digit runs (OTPs, phone, card or Aadhaar numbers) are masked even in task text. */
    private val DIGITS = Regex("\\d{4,}")

    fun cleanTask(task: String?): String =
        (task ?: "").replace(DIGITS, "••••").trim().take(MAX_TASK_CHARS)

    /** The document body, minus the server timestamp "at" (added by the caller). */
    fun body(type: String, task: String?, app: String?, language: String, ai: String?): Map<String, Any> {
        require(type in TYPES) { "unknown event type $type" }
        return mapOf(
            "type" to type,
            "task" to cleanTask(task),
            "app" to (app ?: "").take(60),
            "language" to language,
            "ai" to (ai ?: "none")
        )
    }

    /** A fresh 6-digit pairing code (never starts with 0, so it reads clearly). */
    fun newPairCode(random: java.util.Random = java.security.SecureRandom()): String =
        (100_000 + random.nextInt(900_000)).toString()
}
