package com.waylo.ai

import org.junit.Assert.assertEquals
import org.junit.Test

class AiCallLogTest {
    @Test fun `keeps the newest ten, newest first`() {
        AiCallLog.clear()
        repeat(12) { i -> AiCallLog.add("fn$i", AiResult<String>("x", AiSource.CLOUD, latencyMs = i.toLong())) }
        val r = AiCallLog.recent()
        assertEquals(10, r.size)
        assertEquals("fn11", r.first().fn)
        assertEquals("fn2", r.last().fn)
    }
}
