package com.waylo.accessibility

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class ElementFinderCandidatesTest {

    private fun centers(n: Int) = (0 until n).map { Pair(100 + it * 200, 500) }

    @Test
    fun `clear winner gives no candidates`() {
        assertTrue(ElementFinder.selectAmbiguous(listOf(80, 50, 40), centers(3)).isEmpty())
    }

    @Test
    fun `near tie gives the close candidates only`() {
        assertEquals(listOf(0, 1, 2), ElementFinder.selectAmbiguous(listOf(80, 78, 75, 60), centers(4)))
    }

    @Test
    fun `caps at four`() {
        assertEquals(4, ElementFinder.selectAmbiguous(listOf(80, 80, 80, 80, 80, 80), centers(6)).size)
    }

    @Test
    fun `weak top score gives nothing`() {
        assertTrue(ElementFinder.selectAmbiguous(listOf(30, 29), centers(2)).isEmpty())
    }

    @Test
    fun `parent and child at the same spot count once`() {
        val c = listOf(Pair(100, 500), Pair(105, 498), Pair(700, 500))
        assertEquals(listOf(0, 2), ElementFinder.selectAmbiguous(listOf(80, 79, 78), c))
    }

    @Test
    fun `duplicates only leaves a single candidate - not ambiguous`() {
        val c = listOf(Pair(100, 500), Pair(101, 501))
        assertTrue(ElementFinder.selectAmbiguous(listOf(80, 79), c).isEmpty())
    }

    @Test
    fun `tokenize keeps Hindi and Punjabi words`() {
        assertEquals(listOf("सेटिंग्स"), ElementFinder.tokenize("सेटिंग्स!"))
        assertEquals(listOf("ਸੈਟਿੰਗਾਂ"), ElementFinder.tokenize("ਸੈਟਿੰਗਾਂ"))
        assertEquals(listOf("open", "settings"), ElementFinder.tokenize("Open the Settings."))
    }
}
