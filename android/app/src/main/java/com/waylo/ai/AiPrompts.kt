package com.waylo.ai

import com.waylo.i18n.AppLanguage
import org.json.JSONObject

/**
 * Prompt building + response parsing for [AiRouter]. Pure Kotlin (only
 * org.json) so it's covered by JVM unit tests without touching the network.
 */
object AiPrompts {

    /** Max visible elements sent to the model (on-device limit is ~4000 tokens per request). */
    const val MAX_ELEMENTS = 60

    fun languageRule(language: AppLanguage): String = when (language) {
        AppLanguage.EN -> "Write every spoken instruction in simple English."
        AppLanguage.HI -> "Write every spoken instruction in simple Hindi, using Devanagari script."
        AppLanguage.PA -> "Write every spoken instruction in simple Punjabi, using Gurmukhi script."
    }

    /**
     * Turn raw screen labels into a compact numbered list. Blank/duplicate
     * labels are dropped and each label is trimmed to 60 chars.
     */
    fun compactScreen(labels: List<String>, max: Int = MAX_ELEMENTS): String {
        val seen = LinkedHashSet<String>()
        for (raw in labels) {
            val l = raw.replace(Regex("\\s+"), " ").trim().take(60)
            if (l.isNotEmpty()) seen.add(l)
            if (seen.size >= max) break
        }
        return seen.mapIndexed { i, l -> "${i + 1}. $l" }.joinToString("\n")
    }

    fun planPrompt(task: String, screenText: String, language: AppLanguage): String = """
You help an elderly, first-time Android phone user do one task, one tap at a time.
Task: "$task"

Elements visible on the phone screen right now (from the accessibility tree):
${screenText.ifBlank { "(unknown)" }}

Give the shortest list of taps (max 8) to finish the task, starting from this screen.
${languageRule(language)} Keep each instruction under 12 words.
"findDescription" MUST be copied EXACTLY as the label appears on screen (same language, same spelling). If the target is not on this screen yet, use the label it will most likely have.
Answer ONLY with JSON, no other text:
{"appPackage":"<android package name or empty>","steps":[{"stepNumber":1,"instruction":"...","findDescription":"...","alternateLabels":["..."]}]}
""".trim()

    fun pickNumberPrompt(question: String, count: Int, language: AppLanguage): String = """
The screenshot shows a phone screen with $count red numbered circles (1 to $count) drawn on possible buttons.
The user wants: "$question"
Which numbered circle is the right one to tap? Answer with ONLY the number (1 to $count), or the word none if no circle fits.
""".trim()

    fun locatePrompt(task: String, stepIndex: Int, totalSteps: Int, findDescription: String, language: AppLanguage): String = """
User task: "$task" (step ${stepIndex + 1} of $totalSteps). We expect an element: "$findDescription".
Look at the screenshot. Is it visible? ${languageRule(language)}
Answer ONLY with JSON: {"found":true|false,"x":0,"y":0,"updatedFindDescription":"exact on-screen label","instruction":"one short sentence telling the user where it is"}
""".trim()

    fun troubleshootPrompt(task: String, stepIndex: Int, totalSteps: Int, findDescription: String, language: AppLanguage): String = """
User task: "$task" (step ${stepIndex + 1} of $totalSteps). We expected "$findDescription" but it is not on screen.
Look at the screenshot and decide how the user can continue. ${languageRule(language)}
"findDescription" must be copied exactly from a label on screen.
Answer ONLY with JSON: {"recoverable":true|false,"explanation":"...","newSteps":[{"stepNumber":1,"instruction":"...","findDescription":"..."}]}
""".trim()

    /** "Read this to me": explain a photo of a bill / letter / medicine box / SMS. */
    fun readThisPrompt(language: AppLanguage): String =
        "Explain this simply for an elderly person in ${language.englishName}: what is it, what is important " +
            "(amounts, dates, deadlines), and what they need to do. Max 5 short sentences. " +
            "If it asks for an OTP, PIN or bank details, warn them not to share these."

    fun explainPrompt(prompt: String, language: AppLanguage): String =
        "$prompt\n${languageRule(language).replace("spoken instruction", "sentence")} Use short, simple sentences."

    /** Strip ``` fences and return the outermost {...} block, or null. */
    fun extractJsonObject(text: String): String? {
        val start = text.indexOf('{')
        val end = text.lastIndexOf('}')
        if (start < 0 || end <= start) return null
        return text.substring(start, end + 1)
    }

    /** Parse a model plan reply into steps (reuses [PlanParser]). Empty list on failure. */
    fun parsePlan(text: String): List<Step> {
        val json = extractJsonObject(text) ?: return emptyList()
        return try {
            val obj = JSONObject(json)
            if (!obj.has("success")) obj.put("success", true)
            PlanParser.parse(obj.toString())?.steps ?: emptyList()
        } catch (e: Exception) {
            emptyList()
        }
    }

    /** Parse a "which number?" reply. Null for "none", junk, or out of range. */
    fun parsePickNumber(text: String, count: Int): Int? {
        val t = text.trim().lowercase()
        val n = Regex("\\d+").find(t)?.value?.toIntOrNull()
        if (n == null || t.startsWith("none")) return null
        return n.takeIf { it in 1..count }
    }
}
