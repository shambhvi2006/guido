package com.waylo.safety

import com.waylo.i18n.AppLanguage
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Assert.assertTrue
import org.junit.Test

class ScamShieldTest {

    private val rules = ScamShield.Rules.parse(java.io.File("../../shared/scam-rules.json").readText())
    private fun check(t: String) = ScamShield.localCheck(rules, t)
    private val DANGER = ScamShield.LocalLevel.DANGER
    private val CAREFUL = ScamShield.LocalLevel.CAREFUL

    @Test fun `real bank OTP SMS is amber, not red`() {
        val hit = check("Your OTP is 123456 for login to HDFC NetBanking. Do not share it with anyone. -HDFC Bank")
        assertEquals(CAREFUL, hit?.level)
        assertEquals("otp", hit?.phrase)
        assertEquals(CAREFUL, check("123456 is your one time password. Never share your OTP with anyone, bank never asks for it.")?.level)
    }

    @Test fun `bank login screen is amber`() {
        assertEquals(CAREFUL, check("Login  Enter your UPI PIN  Forgot PIN?")?.level)
        assertEquals(CAREFUL, check("Complete KYC  Upload Aadhaar  Continue")?.level)
    }

    @Test fun `KYC scam SMS is red`() {
        val hit = check("Dear customer your KYC expired, share OTP to avoid block of account")
        assertEquals(DANGER, hit?.level)
    }

    @Test fun `other scam patterns are red`() {
        assertEquals(DANGER, check("Your SBI account will be blocked today. Update PAN card: click this link bit.ly/x")?.level)
        assertEquals(DANGER, check("Send your Aadhaar number within 24 hours or your pension stops")?.level)
        assertEquals(DANGER, check("Congratulations! You have won a lottery of Rs 25 lakh")?.level)
        assertEquals(DANGER, check("Please install AnyDesk so I can help you")?.level)
        assertEquals(DANGER, check("Mom urgent please transfer money to this account")?.level)
    }

    @Test fun `phrases match across line breaks and case`() {
        assertEquals(DANGER, check("Your ACCOUNT WILL\nBE BLOCKED. Tell us the OTP")?.level)
    }

    @Test fun `whole words only for latin`() {
        assertNull(check("Company photos and the hotpot recipe"))
        assertNull(check("Japan cards, pinned chats"))
    }

    @Test fun `hindi bank SMS amber, hindi scam red`() {
        assertEquals(CAREFUL, check("आपका ओटीपी 482913 है। इसे किसी के साथ साझा न करें।")?.level)
        assertEquals(DANGER, check("आपका केवाईसी समाप्त हो गया है, तुरंत ओटीपी बताएं")?.level)
        assertEquals(DANGER, check("बधाई हो! आपने जीता 10 लाख का इनाम")?.level)
    }

    @Test fun `punjabi bank SMS amber, punjabi scam red`() {
        assertEquals(CAREFUL, check("ਤੁਹਾਡਾ ਓਟੀਪੀ 482913 ਹੈ। ਇਸ ਨੂੰ ਕਿਸੇ ਨਾਲ ਸਾਂਝਾ ਨਾ ਕਰੋ।")?.level)
        assertEquals(DANGER, check("ਤੁਹਾਡਾ ਖਾਤਾ ਬੰਦ ਹੋ ਜਾਵੇਗਾ, ਤੁਰੰਤ ਓਟੀਪੀ ਦੱਸੋ")?.level)
        assertEquals(DANGER, check("ਤੁਹਾਡੀ ਲਾਟਰੀ ਨਿਕਲੀ ਹੈ")?.level)
    }

    @Test fun `ordinary screens pass`() {
        assertNull(check("Chats  Status  Calls  Mom: see you at 5"))
        assertNull(check(""))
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
