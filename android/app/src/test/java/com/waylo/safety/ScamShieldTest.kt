package com.waylo.safety

import com.waylo.i18n.AppLanguage
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ScamShieldTest {

    @Test fun `english OTP request is flagged`() {
        assertEquals("otp", ScamShield.localCheck("Dear customer, share the OTP sent to your phone")?.phrase)
    }

    @Test fun `phrases are matched across line breaks and case`() {
        assertNotNull(ScamShield.localCheck("Your ACCOUNT WILL\nBE BLOCKED today"))
        assertNotNull(ScamShield.localCheck("Please install AnyDesk"))
        assertNotNull(ScamShield.localCheck("Click this link to claim"))
    }

    @Test fun `whole words only for latin`() {
        assertNull(ScamShield.localCheck("Company photos and the hotpot recipe"))
        assertNull(ScamShield.localCheck("Japan cards"))
    }

    @Test fun `hindi and punjabi red flags`() {
        assertEquals("ओटीपी", ScamShield.localCheck("कृपया अपना ओटीपी बताएं")?.phrase)
        assertEquals("केवाईसी", ScamShield.localCheck("तुरंत केवाईसी अपडेट करें")?.phrase)
        assertEquals("ਲਾਟਰੀ", ScamShield.localCheck("ਤੁਹਾਡੀ ਲਾਟਰੀ ਨਿਕਲੀ ਹੈ")?.phrase)
    }

    @Test fun `ordinary screens pass`() {
        assertNull(ScamShield.localCheck("Chats  Status  Calls  Mom: see you at 5"))
        assertNull(ScamShield.localCheck(""))
    }

    @Test fun `parse accepts fenced json`() {
        val v = ScamShield.parse("```json\n{\"risk\":\"Danger\",\"reason\":\"Asks for your PIN.\",\"do\":\"Close it.\"}\n```")
        assertEquals(ScamShield.Risk.DANGER, v?.risk)
        assertEquals("Asks for your PIN.", v?.reason)
        assertEquals("Close it.", v?.todo)
    }

    @Test fun `parse rejects unknown risk, missing reason and junk`() {
        assertNull(ScamShield.parse("{\"risk\":\"maybe\",\"reason\":\"x\",\"do\":\"y\"}"))
        assertNull(ScamShield.parse("{\"risk\":\"safe\",\"reason\":\"\",\"do\":\"y\"}"))
        assertNull(ScamShield.parse("I think it is safe"))
    }

    @Test fun `parse safe and careful`() {
        assertEquals(ScamShield.Risk.SAFE, ScamShield.parse("{\"risk\":\"safe\",\"reason\":\"A chat.\",\"do\":\"\"}")?.risk)
        assertEquals(ScamShield.Risk.CAREFUL, ScamShield.parse("{\"risk\":\"careful\",\"reason\":\"Unknown sender.\",\"do\":\"Ask family.\"}")?.risk)
    }

    @Test fun `prompt carries language, red flags and screen text`() {
        val p = ScamShield.prompt("Win a prize now", AppLanguage.PA, hasScreenshot = false)
        assertTrue(p.contains("Punjabi"))
        assertTrue(p.contains("UPI PIN"))
        assertTrue(p.contains("Win a prize now"))
    }
}
