package com.waylo.accessibility

import org.junit.Assert.assertEquals
import org.junit.Test

class ElementFinderSpellingTest {
    @Test fun `british spellings become american`() {
        assertEquals("color settings", ElementFinder.usSpelling("colour settings"))
        assertEquals("control center", ElementFinder.usSpelling("control centre"))
        assertEquals("send photo", ElementFinder.usSpelling("send photo"))
    }
}
