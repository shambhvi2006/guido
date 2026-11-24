package com.waylo.ai

/** The last few AI calls, in memory only, for the Diagnostics screen. No prompts or answers are kept. */
object AiCallLog {
    data class Entry(val fn: String, val source: AiSource, val latencyMs: Long, val error: String?, val atMillis: Long)

    private const val MAX = 10
    private val entries = ArrayDeque<Entry>()

    @Synchronized
    fun add(fn: String, r: AiResult<*>, now: Long = System.currentTimeMillis()) {
        entries.addFirst(Entry(fn, r.source, r.latencyMs, r.error?.take(160), now))
        while (entries.size > MAX) entries.removeLast()
    }

    @Synchronized
    fun recent(): List<Entry> = entries.toList()

    @Synchronized
    fun clear() = entries.clear()
}
