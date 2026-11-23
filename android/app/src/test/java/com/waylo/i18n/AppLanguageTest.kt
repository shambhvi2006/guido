package com.waylo.i18n

import com.waylo.ocr.OcrAnalyzer
import com.waylo.ocr.OcrElement
import org.junit.Assert.assertEquals
import org.junit.Test

class AppLanguageTest {

    @Test
    fun `locale tags`() {
        assertEquals("en-IN", AppLanguage.EN.tag)
        assertEquals("hi-IN", AppLanguage.HI.tag)
        assertEquals("pa-IN", AppLanguage.PA.tag)
    }

    @Test
    fun `fromTag accepts tag or name and defaults to English`() {
        assertEquals(AppLanguage.HI, AppLanguage.fromTag("hi-IN"))
        assertEquals(AppLanguage.PA, AppLanguage.fromTag("PA"))
        assertEquals(AppLanguage.EN, AppLanguage.fromTag(null))
        assertEquals(AppLanguage.EN, AppLanguage.fromTag("fr-FR"))
    }

    @Test
    fun `Hindi OCR merge drops duplicate lines from the second recognizer`() {
        fun el(t: String, x: Int, y: Int) = OcrElement(t, android.graphics.Rect(), 1f, x, y)
        val latin = listOf(el("Settings", 100, 100))
        val deva = listOf(el("settings", 102, 101), el("सेटिंग्स", 100, 300))
        val merged = OcrAnalyzer.mergeLines(latin, deva)
        assertEquals(listOf("Settings", "सेटिंग्स"), merged.map { it.text })
    }
}
