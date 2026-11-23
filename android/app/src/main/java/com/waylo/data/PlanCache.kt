package com.waylo.data

import android.content.Context
import android.util.Log
import com.waylo.ai.PlanParser
import com.waylo.ai.Step
import com.waylo.i18n.AppLanguage
import org.json.JSONArray
import org.json.JSONObject
import java.io.File

/**
 * On-device memory of plans that worked. Keyed by normalized task text +
 * language + app package. Stored as one JSON file in app storage, max
 * [MAX_ENTRIES] entries, oldest dropped first.
 *
 * TODO(firestore): shared plans could sync here later (opt-in, anonymised).
 */
class PlanCache(private val file: File, private val maxEntries: Int = MAX_ENTRIES) {

    // Insertion-ordered: first entry = oldest.
    private val entries = LinkedHashMap<String, List<Step>>()
    private var loaded = false

    @Synchronized
    fun get(task: String, language: AppLanguage, appPackage: String?): List<Step>? {
        load()
        val hit = entries[key(task, language, appPackage)]
        Log.i(TAG, if (hit != null) "HIT '$task'" else "MISS '$task'")
        return hit
    }

    @Synchronized
    fun put(task: String, language: AppLanguage, appPackage: String?, steps: List<Step>) {
        if (steps.isEmpty()) return
        load()
        val k = key(task, language, appPackage)
        entries.remove(k) // re-insert as newest
        entries[k] = steps
        while (entries.size > maxEntries) entries.remove(entries.keys.first())
        save()
    }

    @Synchronized
    fun size(): Int { load(); return entries.size }

    private fun load() {
        if (loaded) return
        loaded = true
        if (!file.exists()) return
        try {
            val arr = JSONArray(file.readText())
            for (i in 0 until arr.length()) {
                val o = arr.getJSONObject(i)
                val plan = PlanParser.parse(JSONObject().put("success", true).put("steps", o.getJSONArray("steps")).toString())
                if (plan != null && plan.steps.isNotEmpty()) entries[o.getString("key")] = plan.steps
            }
        } catch (e: Exception) {
            Log.w(TAG, "load failed, starting empty: ${e.message}")
            entries.clear()
        }
    }

    private fun save() {
        try {
            val arr = JSONArray()
            for ((k, steps) in entries) arr.put(JSONObject().put("key", k).put("steps", stepsToJson(steps)))
            file.parentFile?.mkdirs()
            file.writeText(arr.toString())
        } catch (e: Exception) {
            Log.w(TAG, "save failed: ${e.message}")
        }
    }

    companion object {
        const val TAG = "GUIDO_CACHE"
        const val MAX_ENTRIES = 200

        @Volatile private var shared: PlanCache? = null

        fun get(context: Context): PlanCache =
            shared ?: synchronized(this) {
                shared ?: PlanCache(File(context.filesDir, "plan_cache.json")).also { shared = it }
            }

        /** Lowercase, trimmed, repeated whitespace collapsed. */
        fun normalize(task: String): String = task.lowercase().trim().replace(Regex("\\s+"), " ")

        fun key(task: String, language: AppLanguage, appPackage: String?): String =
            "${normalize(task)}|${language.tag}|${appPackage.orEmpty()}"

        fun stepsToJson(steps: List<Step>): JSONArray = JSONArray().apply {
            steps.forEach { s ->
                put(JSONObject().apply {
                    put("stepNumber", s.index)
                    put("instruction", s.instruction)
                    put("findDescription", s.findDescription)
                    s.elementType?.let { put("elementType", it) }
                    s.screenRegion?.let { put("screenRegion", it) }
                    s.visualDescription?.let { put("visualDescription", it) }
                    if (s.alternateLabels.isNotEmpty()) put("alternateLabels", JSONArray(s.alternateLabels))
                    s.fallbackHint?.let { put("fallbackHint", it) }
                    s.parentContainer?.let { put("parentContainer", it) }
                })
            }
        }
    }
}
