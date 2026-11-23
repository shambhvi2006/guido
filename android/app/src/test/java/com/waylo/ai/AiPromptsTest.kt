package com.waylo.ai

import com.waylo.i18n.AppLanguage
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class AiPromptsTest {

    @Test
    fun `compactScreen numbers, trims and dedupes labels`() {
        val out = AiPrompts.compactScreen(listOf("  Search ", "", "Search", "Settings\n gear"))
        assertEquals("1. Search\n2. Settings gear", out)
    }

    @Test
    fun `compactScreen caps the element count`() {
        val out = AiPrompts.compactScreen((1..100).map { "b$it" }, max = 5)
        assertEquals(5, out.lines().size)
    }

    @Test
    fun `plan prompt carries task, screen, language rule and exact-label rule`() {
        val p = AiPrompts.planPrompt("open youtube", "1. YouTube", AppLanguage.HI)
        assertTrue(p.contains("open youtube"))
        assertTrue(p.contains("1. YouTube"))
        assertTrue(p.contains("Devanagari"))
        assertTrue(p.contains("EXACTLY"))
        assertTrue(p.contains("\"steps\""))
    }

    @Test
    fun `punjabi prompt asks for Gurmukhi`() {
        assertTrue(AiPrompts.languageRule(AppLanguage.PA).contains("Gurmukhi"))
    }

    @Test
    fun `parsePlan handles fenced JSON without success field`() {
        val reply = """
            ```json
            {"appPackage":"com.google.android.youtube","steps":[
              {"stepNumber":1,"instruction":"यूट्यूब खोलें","findDescription":"YouTube","alternateLabels":["YT"]},
              {"stepNumber":2,"instruction":"Tap Library","findDescription":"Library"}]}
            ```
        """.trimIndent()
        val steps = AiPrompts.parsePlan(reply)
        assertEquals(2, steps.size)
        assertEquals("YouTube", steps[0].findDescription)
        assertEquals(listOf("YT"), steps[0].alternateLabels)
        assertEquals("यूट्यूब खोलें", steps[0].instruction)
    }

    @Test
    fun `parsePlan returns empty for junk`() {
        assertTrue(AiPrompts.parsePlan("sorry I can't").isEmpty())
        assertTrue(AiPrompts.parsePlan("{not json}").isEmpty())
    }

    @Test
    fun `parsePickNumber accepts in-range numbers only`() {
        assertEquals(2, AiPrompts.parsePickNumber("2", 3))
        assertEquals(3, AiPrompts.parsePickNumber(" The answer is 3.", 3))
        assertNull(AiPrompts.parsePickNumber("none", 3))
        assertNull(AiPrompts.parsePickNumber("7", 3))
        assertNull(AiPrompts.parsePickNumber("no idea", 3))
    }

    @Test
    fun `extractJsonObject finds outer braces`() {
        assertEquals("{\"a\":{\"b\":1}}", AiPrompts.extractJsonObject("x {\"a\":{\"b\":1}} y"))
        assertNull(AiPrompts.extractJsonObject("nothing"))
    }

    @Test
    fun `readThisPrompt names the language and the scam warning`() {
        val p = AiPrompts.readThisPrompt(AppLanguage.HI)
        assertTrue(p.contains("Hindi"))
        assertTrue(p.contains("OTP"))
        assertTrue(p.contains("Max 5 short sentences"))
    }
}
