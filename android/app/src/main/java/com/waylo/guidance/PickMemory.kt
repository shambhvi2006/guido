package com.waylo.guidance

import android.content.Context
import android.util.Log
import org.json.JSONObject
import kotlin.math.hypot

/**
 * Remembers which of several look-alike buttons the user picked ("Which
 * one?"), so next time the same step is ambiguous Waylo picks it
 * automatically. Ported from the Mac app's PickMemory.
 *
 * The pick is stored as a position relative to the screen (fractions 0–1),
 * keyed by `app package + step text`, as JSON in SharedPreferences.
 */
class PickMemory(private val store: Store) {

    /** Tiny key-value abstraction so this is unit-testable without Android. */
    interface Store {
        fun read(): String?
        fun write(json: String)
    }

    data class Fraction(val fx: Float, val fy: Float)

    fun save(appPackage: String?, stepText: String, pick: Fraction) {
        val obj = load()
        obj.put(key(appPackage, stepText), JSONObject().put("fx", pick.fx.toDouble()).put("fy", pick.fy.toDouble()))
        store.write(obj.toString())
        Log.i(TAG, "PickMemory saved ${key(appPackage, stepText)} -> $pick")
    }

    fun load(appPackage: String?, stepText: String): Fraction? {
        val o = load().optJSONObject(key(appPackage, stepText)) ?: return null
        return Fraction(o.optDouble("fx").toFloat(), o.optDouble("fy").toFloat())
    }

    private fun load(): JSONObject = try {
        store.read()?.let { JSONObject(it) } ?: JSONObject()
    } catch (e: Exception) {
        JSONObject()
    }

    companion object {
        private const val TAG = "GUIDO_DOT"
        private const val PREFS = "waylo_pick_memory"
        private const val KEY = "picks"

        /** A remembered pick only applies if a candidate is this close to it (fraction of the screen diagonal-ish). */
        const val MATCH_RADIUS = 0.08f

        fun key(appPackage: String?, stepText: String): String =
            "${appPackage.orEmpty()}|${stepText.lowercase().trim().replace(Regex("\\s+"), " ")}"

        fun toFraction(x: Int, y: Int, screenW: Int, screenH: Int): Fraction =
            Fraction(
                (x.toFloat() / screenW.coerceAtLeast(1)).coerceIn(0f, 1f),
                (y.toFloat() / screenH.coerceAtLeast(1)).coerceIn(0f, 1f)
            )

        fun toPixels(f: Fraction, screenW: Int, screenH: Int): Pair<Int, Int> =
            Pair(Math.round(f.fx * screenW), Math.round(f.fy * screenH))

        /**
         * Index of the candidate (given as screen-centre points) nearest to the
         * remembered pick, or null if none is within [MATCH_RADIUS].
         */
        fun nearestCandidate(remembered: Fraction, centers: List<Pair<Int, Int>>, screenW: Int, screenH: Int): Int? {
            var best: Int? = null
            var bestD = Float.MAX_VALUE
            centers.forEachIndexed { i, (x, y) ->
                val f = toFraction(x, y, screenW, screenH)
                val d = hypot(f.fx - remembered.fx, f.fy - remembered.fy)
                if (d < bestD) { bestD = d; best = i }
            }
            return best?.takeIf { bestD <= MATCH_RADIUS }
        }

        fun forContext(context: Context): PickMemory {
            val prefs = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)
            return PickMemory(object : Store {
                override fun read(): String? = prefs.getString(KEY, null)
                override fun write(json: String) { prefs.edit().putString(KEY, json).apply() }
            })
        }
    }
}
