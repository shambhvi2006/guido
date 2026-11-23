package com.waylo.family

import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Test

class FamilyEventsTest {

    @Test fun `body has only the allowed fields`() {
        val b = FamilyEvents.body(FamilyEvents.STUCK, "send photo on WhatsApp", "WhatsApp", "hi-IN", "on_device")
        assertTrue(FamilyEvents.FIELDS.containsAll(b.keys + "at"))
        assertEquals("stuck", b["type"])
        assertEquals("send photo on WhatsApp", b["task"])
    }

    @Test fun `long numbers are masked in task text`() {
        assertEquals("tell OTP •••• to bank", FamilyEvents.cleanTask("tell OTP 482913 to bank"))
        assertEquals("call 99", FamilyEvents.cleanTask("call 99"))
    }

    @Test fun `task text is capped`() {
        assertEquals(120, FamilyEvents.cleanTask("a".repeat(500)).length)
    }

    @Test(expected = IllegalArgumentException::class)
    fun `unknown type is rejected`() {
        FamilyEvents.body("screenshot", "x", null, "en-IN", null)
    }

    @Test fun `pair codes are 6 digits`() {
        repeat(200) { assertTrue(FamilyEvents.newPairCode().matches(Regex("[1-9]\\d{5}"))) }
    }
}
