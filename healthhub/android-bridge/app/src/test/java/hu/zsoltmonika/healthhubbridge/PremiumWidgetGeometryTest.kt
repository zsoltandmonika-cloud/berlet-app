package hu.zsoltmonika.healthhubbridge

import org.junit.Assert.*
import org.junit.Test

class PremiumWidgetGeometryTest {
    @Test fun portraitAndWideCornersRetainAspectRatio() {
        for ((w,h) in listOf(320 to 520,420 to 200,300 to 300,100 to 90)) {
            val g=PremiumWidgetGeometry.fromDp(w,h)
            assertTrue(g.width<=480 && g.height<=480)
            assertEquals(w.toDouble()/h,g.width.toDouble()/g.height,.02)
            assertEquals(18.0,g.radius*w/g.width.toDouble(),.25)
            assertEquals(18.0,g.radius*h/g.height.toDouble(),.25)
        }
    }
    @Test fun invalidHostSizeUsesBoundedFallback() {
        val g=PremiumWidgetGeometry.fromDp(0,-1)
        assertEquals(360,g.width)
        assertEquals(480,g.height)
        assertEquals(18f,g.radius,0f)
    }
}
