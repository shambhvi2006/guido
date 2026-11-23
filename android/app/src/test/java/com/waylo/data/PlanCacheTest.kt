package com.waylo.data

import com.waylo.ai.Step
import com.waylo.i18n.AppLanguage
import org.junit.Assert.assertEquals
import org.junit.Assert.assertNotNull
import org.junit.Assert.assertNull
import org.junit.Test
import java.io.File
import java.nio.file.Files

class PlanCacheTest {

    private fun tmpFile(): File = File(Files.createTempDirectory("plancache").toFile(), "plan_cache.json")
    private val steps = listOf(Step(1, "Tap YouTube", "YouTube", alternateLabels = listOf("YT")), Step(2, "Tap Library", "Library"))

    @Test
    fun `normalize lowercases, trims and collapses spaces`() {
        assertEquals("open youtube now", PlanCache.normalize("  Open   YouTube\tnow "))
    }

    @Test
    fun `hit after put, miss for other language or app`() {
        val cache = PlanCache(tmpFile())
        cache.put("Open YouTube", AppLanguage.EN, "launcher", steps)
        assertEquals(steps, cache.get("  open   youtube ", AppLanguage.EN, "launcher"))
        assertNull(cache.get("open youtube", AppLanguage.HI, "launcher"))
        assertNull(cache.get("open youtube", AppLanguage.EN, "other"))
        assertNull(cache.get("open whatsapp", AppLanguage.EN, "launcher"))
    }

    @Test
    fun `survives reload from disk`() {
        val f = tmpFile()
        PlanCache(f).put("open youtube", AppLanguage.PA, null, steps)
        val reloaded = PlanCache(f).get("open youtube", AppLanguage.PA, null)
        assertNotNull(reloaded)
        assertEquals(steps, reloaded)
    }

    @Test
    fun `evicts oldest beyond max`() {
        val cache = PlanCache(tmpFile(), maxEntries = 3)
        for (i in 1..4) cache.put("task $i", AppLanguage.EN, null, steps)
        assertEquals(3, cache.size())
        assertNull(cache.get("task 1", AppLanguage.EN, null))
        assertNotNull(cache.get("task 4", AppLanguage.EN, null))
    }

    @Test
    fun `re-putting refreshes an entry so it is not evicted first`() {
        val cache = PlanCache(tmpFile(), maxEntries = 2)
        cache.put("a", AppLanguage.EN, null, steps)
        cache.put("b", AppLanguage.EN, null, steps)
        cache.put("a", AppLanguage.EN, null, steps) // a is newest now
        cache.put("c", AppLanguage.EN, null, steps) // evicts b
        assertNotNull(cache.get("a", AppLanguage.EN, null))
        assertNull(cache.get("b", AppLanguage.EN, null))
    }
}
