package com.waylo.guidance

import org.junit.Assert.assertEquals
import org.junit.Assert.assertNull
import org.junit.Test

class PickMemoryTest {

    private class MemStore : PickMemory.Store {
        var json: String? = null
        override fun read() = json
        override fun write(json: String) { this.json = json }
    }

    @Test
    fun `save then load by package and step text`() {
        val store = MemStore()
        val mem = PickMemory(store)
        mem.save("com.whatsapp", "Tap  Chats", PickMemory.Fraction(0.25f, 0.5f))
        // a fresh instance over the same store sees it; key is normalized
        val loaded = PickMemory(store).load("com.whatsapp", "tap chats")
        assertEquals(0.25f, loaded!!.fx, 0.0001f)
        assertEquals(0.5f, loaded.fy, 0.0001f)
        assertNull(mem.load("com.other", "tap chats"))
    }

    @Test
    fun `corrupt store loads as empty`() {
        val store = MemStore().apply { json = "{{{" }
        assertNull(PickMemory(store).load("a", "b"))
    }

    @Test
    fun `fraction and pixel conversion round-trip`() {
        val f = PickMemory.toFraction(540, 1200, 1080, 2400)
        assertEquals(0.5f, f.fx, 0.0001f)
        assertEquals(0.5f, f.fy, 0.0001f)
        assertEquals(Pair(540, 1200), PickMemory.toPixels(f, 1080, 2400))
        // different screen size scales
        assertEquals(Pair(360, 800), PickMemory.toPixels(f, 720, 1600))
    }

    @Test
    fun `toFraction clamps out-of-screen points`() {
        val f = PickMemory.toFraction(-10, 5000, 1080, 2400)
        assertEquals(0f, f.fx, 0.0001f)
        assertEquals(1f, f.fy, 0.0001f)
    }

    @Test
    fun `nearestCandidate picks the closest within radius`() {
        val centers = listOf(100 to 200, 540 to 1200, 900 to 2000)
        val remembered = PickMemory.toFraction(550, 1180, 1080, 2400)
        assertEquals(1, PickMemory.nearestCandidate(remembered, centers, 1080, 2400))
        val far = PickMemory.Fraction(0.5f, 0.05f)
        assertNull(PickMemory.nearestCandidate(far, centers, 1080, 2400))
    }
}
