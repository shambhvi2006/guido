package com.waylo.guidance

import android.content.Context
import com.waylo.data.PlanCache

/**
 * "Learns to let go": the more often someone completes the same task in the
 * same app, the less Guido says, so they build their own confidence.
 *
 *  - runs 1–2: full guidance (dot + the full spoken step)
 *  - runs 3–4: dot + a short phrase only
 *  - run 5+:   the dot waits [TRY_FIRST_DELAY_MS] for the user to tap on
 *              their own, with a one-time "You've done this before — try it yourself."
 *
 * Counts live in SharedPreferences on the phone. Can be turned off in Settings.
 */
object Familiarity {

    enum class Level { FULL, SHORT, TRY_FIRST }

    const val TRY_FIRST_DELAY_MS = 5_000L
    const val TAG = "GUIDO_LETGO"

    private const val PREFS = "guido_familiarity"
    private const val KEY_ENABLED = "enabled"
    private const val PREFIX_COUNT = "count|"
    private const val PREFIX_ANNOUNCED = "announced|"

    /**
     * [completedBefore] = runs of this task finished before the one starting now.
     * So the 1st and 2nd runs (0 or 1 before) are FULL.
     */
    fun levelFor(completedBefore: Int, enabled: Boolean): Level = when {
        !enabled -> Level.FULL
        completedBefore <= 1 -> Level.FULL
        completedBefore <= 3 -> Level.SHORT
        else -> Level.TRY_FIRST
    }

    fun key(task: String, appPackage: String?): String =
        PlanCache.normalize(task) + "|" + (appPackage ?: "")

    private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

    fun isEnabled(context: Context): Boolean = prefs(context).getBoolean(KEY_ENABLED, true)

    fun setEnabled(context: Context, enabled: Boolean) {
        prefs(context).edit().putBoolean(KEY_ENABLED, enabled).apply()
    }

    fun completedCount(context: Context, key: String): Int = prefs(context).getInt(PREFIX_COUNT + key, 0)

    fun recordCompleted(context: Context, key: String): Int {
        val n = completedCount(context, key) + 1
        prefs(context).edit().putInt(PREFIX_COUNT + key, n).apply()
        return n
    }

    fun level(context: Context, key: String): Level = levelFor(completedCount(context, key), isEnabled(context))

    /** True the first time it's called for [key]; false afterwards. */
    fun takeTryYourselfAnnouncement(context: Context, key: String): Boolean {
        val p = prefs(context)
        if (p.getBoolean(PREFIX_ANNOUNCED + key, false)) return false
        p.edit().putBoolean(PREFIX_ANNOUNCED + key, true).apply()
        return true
    }
}
