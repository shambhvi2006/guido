package com.waylo.safety

import com.waylo.ai.AiPrompts
import com.waylo.i18n.AppLanguage
import org.json.JSONObject

/**
 * "Is this safe?" — pure logic, unit-tested.
 *
 * 1. [localCheck]: rules from shared/scam-rules.json in English, Hindi and
 *    Punjabi. Runs first, needs no AI and no internet. Risky word + pressure
 *    = DANGER; risky word alone = CAREFUL.
 * 2. [prompt] / [parse]: the AI check, which answers
 *    `{"risk":"safe|careful|danger","reason":"…","do":"…"}`.
 */
object ScamShield {

    enum class Risk { SAFE, CAREFUL, DANGER }

    data class Verdict(val risk: Risk, val reason: String, val todo: String)

    /** Result of the offline check. [phrases] are the rule phrases that matched. */
    enum class LocalLevel { DANGER, CAREFUL }
    data class LocalHit(val level: LocalLevel, val phrase: String, val pressure: String? = null)

    /** Below this many characters of screen text we also send a screenshot. */
    const val SHORT_TEXT_CHARS = 40

    private const val MAX_SCREEN_CHARS = 3000

    /** The rules from shared/scam-rules.json (also used by the Chrome extension). */
    class Rules(
        val latinRisky: List<String>, val latinPressure: List<String>,
        val latinAlwaysRed: List<String>, val latinNegations: List<String>,
        val indicRisky: List<String>, val indicPressure: List<String>,
        val indicAlwaysRed: List<String>, val indicNegations: List<String>
    ) {
        private fun re(phrase: String) = Regex(
            "(?<![\\p{L}\\p{N}])" + phrase.split(" ").joinToString("\\s+") { Regex.escape(it) } + "(?![\\p{L}\\p{N}])",
            RegexOption.IGNORE_CASE
        )
        val risky = latinRisky.map { it to re(it) }
        val pressure = latinPressure.map { it to re(it) }
        val alwaysRed = latinAlwaysRed.map { it to re(it) }
        val negations = latinNegations.map { re(it) }

        companion object {
            fun parse(json: String): Rules {
                val o = JSONObject(json)
                fun list(group: String, key: String): List<String> {
                    val a = o.getJSONObject(group).getJSONArray(key)
                    return (0 until a.length()).map { a.getString(it) }
                }
                return Rules(
                    list("latin", "risky"), list("latin", "pressure"), list("latin", "alwaysRed"), list("latin", "negations"),
                    list("indic", "risky"), list("indic", "pressure"), list("indic", "alwaysRed"), list("indic", "negations")
                )
            }
        }
    }

    @Volatile private var cached: Rules? = null

    /** Rules bundled as the asset scam-rules.json. */
    fun rules(context: android.content.Context): Rules =
        cached ?: Rules.parse(context.assets.open("scam-rules.json").bufferedReader().use { it.readText() })
            .also { cached = it }

    /**
     * Offline check, no AI:
     *  - DANGER: an always-red phrase (lottery, AnyDesk…), or a risky word
     *    (OTP, KYC, Aadhaar…) together with pressure/sharing (share, blocked,
     *    within 24 hours, click this link…). "Do not share" doesn't count as sharing.
     *  - CAREFUL: a risky word alone (e.g. a real bank OTP SMS).
     *  - null: nothing risky; let the AI decide.
     */
    fun localCheck(rules: Rules, screenText: String): LocalHit? {
        if (screenText.isBlank()) return null
        rules.alwaysRed.firstOrNull { (_, r) -> r.containsMatchIn(screenText) }?.let { return LocalHit(LocalLevel.DANGER, it.first) }
        rules.indicAlwaysRed.firstOrNull { screenText.contains(it) }?.let { return LocalHit(LocalLevel.DANGER, it) }

        val risky = rules.risky.firstOrNull { (_, r) -> r.containsMatchIn(screenText) }?.first
            ?: rules.indicRisky.firstOrNull { screenText.contains(it) }
            ?: return null

        var unNegated = screenText
        rules.negations.forEach { unNegated = it.replace(unNegated, " ") }
        rules.indicNegations.forEach { unNegated = unNegated.replace(it, " ") }
        val pressure = rules.pressure.firstOrNull { (_, r) -> r.containsMatchIn(unNegated) }?.first
            ?: rules.indicPressure.firstOrNull { unNegated.contains(it) }

        return if (pressure != null) LocalHit(LocalLevel.DANGER, risky, pressure) else LocalHit(LocalLevel.CAREFUL, risky)
    }

    fun prompt(screenText: String, language: AppLanguage, hasScreenshot: Boolean): String {
        val text = screenText.take(MAX_SCREEN_CHARS)
        return """
You protect an elderly person in India from phone scams. Decide if the phone screen below is safe.
Red flags: asking for an OTP, UPI PIN, CVV, Aadhaar or PAN number; "KYC update"; "your account will be blocked"; lottery or prize; "click this link"; installing screen-sharing apps (AnyDesk, TeamViewer); unknown callers or people asking for money.
${if (hasScreenshot) "A screenshot of the screen is attached." else ""}
Screen text:
\"\"\"
$text
\"\"\"
Write "reason" and "do" as one short sentence each in simple ${language.englishName}.
Answer ONLY with JSON, no other text:
{"risk":"safe|careful|danger","reason":"<one sentence>","do":"<one sentence: what to do>"}
""".trim()
    }

    /** Parse the model's reply. Null if it isn't the JSON we asked for. */
    fun parse(reply: String): Verdict? {
        val json = AiPrompts.extractJsonObject(reply) ?: return null
        return try {
            val o = JSONObject(json)
            val risk = when (o.optString("risk").trim().lowercase()) {
                "safe" -> Risk.SAFE
                "careful" -> Risk.CAREFUL
                "danger" -> Risk.DANGER
                else -> return null
            }
            val reason = o.optString("reason").trim()
            val todo = o.optString("do").trim()
            if (reason.isEmpty()) null else Verdict(risk, reason, todo)
        } catch (e: Exception) {
            null
        }
    }
}
