package com.waylo.safety

import com.waylo.ai.AiPrompts
import com.waylo.i18n.AppLanguage
import org.json.JSONObject

/**
 * "Is this safe?" — pure logic, unit-tested.
 *
 * 1. [localCheck]: a keyword list in English, Hindi and Punjabi. Runs first,
 *    needs no AI and no internet. Any hit = DANGER.
 * 2. [prompt] / [parse]: the AI check, which answers
 *    `{"risk":"safe|careful|danger","reason":"…","do":"…"}`.
 */
object ScamShield {

    enum class Risk { SAFE, CAREFUL, DANGER }

    data class Verdict(val risk: Risk, val reason: String, val todo: String)

    /** A red-flag phrase found on screen. [phrase] is the keyword as written in our list. */
    data class LocalHit(val phrase: String)

    /** Below this many characters of screen text we also send a screenshot. */
    const val SHORT_TEXT_CHARS = 40

    private const val MAX_SCREEN_CHARS = 3000

    /**
     * Red-flag phrases. Latin entries are matched as whole words, so "pan"
     * inside "company" never matches. Hindi/Punjabi are matched as
     * substrings (Indic words carry vowel signs that break \b).
     */
    val RED_FLAGS_LATIN = listOf(
        "otp", "one time password", "one-time password", "upi pin", "cvv", "aadhaar", "aadhar",
        "pan card", "pan number", "kyc update", "update kyc", "update your kyc", "kyc pending", "complete your kyc",
        "account will be blocked", "account has been blocked", "account blocked", "account will be suspended",
        "lottery", "you have won", "you won", "lucky draw", "prize money", "claim your prize",
        "click this link", "click the link", "click on the link",
        "anydesk", "teamviewer", "quicksupport", "rustdesk", "share your screen", "screen sharing"
    )

    val RED_FLAGS_INDIC = listOf(
        // Hindi (machine-written list, needs native review)
        "ओटीपी", "यूपीआई पिन", "आधार", "पैन कार्ड", "केवाईसी", "खाता बंद", "अकाउंट ब्लॉक", "खाता ब्लॉक",
        "लॉटरी", "इनाम", "आपने जीता", "लिंक पर क्लिक",
        // Punjabi (machine-written list, needs native review)
        "ਓਟੀਪੀ", "ਯੂਪੀਆਈ ਪਿੰਨ", "ਆਧਾਰ", "ਪੈਨ ਕਾਰਡ", "ਕੇਵਾਈਸੀ", "ਖਾਤਾ ਬੰਦ", "ਲਾਟਰੀ", "ਇਨਾਮ", "ਤੁਸੀਂ ਜਿੱਤ", "ਲਿੰਕ ਤੇ ਕਲਿੱਕ", "ਲਿੰਕ 'ਤੇ ਕਲਿੱਕ"
    )

    private val latinPatterns = RED_FLAGS_LATIN.map { phrase ->
        phrase to Regex("(?<![\\p{L}\\p{N}])" + phrase.split(" ").joinToString("\\s+") { Regex.escape(it) } + "(?![\\p{L}\\p{N}])", RegexOption.IGNORE_CASE)
    }

    /** The first red flag on screen, or null. */
    fun localCheck(screenText: String): LocalHit? {
        if (screenText.isBlank()) return null
        latinPatterns.firstOrNull { (_, re) -> re.containsMatchIn(screenText) }?.let { return LocalHit(it.first) }
        RED_FLAGS_INDIC.firstOrNull { screenText.contains(it) }?.let { return LocalHit(it) }
        return null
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
