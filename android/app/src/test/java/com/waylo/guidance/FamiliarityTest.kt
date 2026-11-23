package com.waylo.guidance

import com.waylo.guidance.Familiarity.Level
import org.junit.Assert.assertEquals
import org.junit.Test

class FamiliarityTest {

    @Test fun `runs 1 and 2 get full guidance`() {
        assertEquals(Level.FULL, Familiarity.levelFor(0, enabled = true))
        assertEquals(Level.FULL, Familiarity.levelFor(1, enabled = true))
    }

    @Test fun `runs 3 and 4 get short phrases`() {
        assertEquals(Level.SHORT, Familiarity.levelFor(2, enabled = true))
        assertEquals(Level.SHORT, Familiarity.levelFor(3, enabled = true))
    }

    @Test fun `run 5 and later try it yourself first`() {
        assertEquals(Level.TRY_FIRST, Familiarity.levelFor(4, enabled = true))
        assertEquals(Level.TRY_FIRST, Familiarity.levelFor(50, enabled = true))
    }

    @Test fun `turned off means always full`() {
        assertEquals(Level.FULL, Familiarity.levelFor(10, enabled = false))
    }

    @Test fun `key normalizes task text and includes the app`() {
        assertEquals(Familiarity.key("Send  Photo ", "com.whatsapp"), Familiarity.key("send photo", "com.whatsapp"))
        assertEquals("send photo|", Familiarity.key("Send photo", null))
    }
}
