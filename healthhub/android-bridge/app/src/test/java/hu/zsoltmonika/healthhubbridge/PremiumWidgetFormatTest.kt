package hu.zsoltmonika.healthhubbridge

import org.junit.Assert.*
import org.junit.Test
import java.time.Instant
import java.util.Locale

class PremiumWidgetFormatTest {
    @Test fun cleanSenderAndInitials(){
        assertEquals("GitHub",PremiumWidgetFormat.sender("GitHub <notifications@github.com>"))
        assertEquals("GH",PremiumWidgetFormat.initials("Git Hub <notifications@github.com>"))
        assertEquals("ÁK",PremiumWidgetFormat.initials("Ágnes Kiss"))
        assertEquals("A",PremiumWidgetFormat.initials("Alice <alice@example.org>"))
        assertEquals("A",PremiumWidgetFormat.initials("<alice>"))
    }
    @Test fun localDayAndTime(){
        val a=Instant.parse("2026-12-27T23:15:00Z")
        val b=Instant.parse("2026-12-28T08:00:00Z")
        assertTrue(PremiumWidgetFormat.sameDay(a,b))
        assertEquals("00:15",PremiumWidgetFormat.time(a))
        assertEquals("49,795",PremiumWidgetFormat.number(49795,Locale.UK))
    }
    @Test fun storedCalendarModeDoesNotMutateMailConfiguration(){
        val mail=ConnectOnePilotConfig(type=0,titles=true,rows=7)
        val calendar=ConnectOnePilotConfig(type=2,days=31,titles=true)
        val monthly=calendar.copy(type=1)
        assertEquals(2,ConnectOnePilotConfig.decode(calendar.encode())!!.type)
        assertEquals(1,ConnectOnePilotConfig.decode(monthly.encode())!!.type)
        assertEquals(0,ConnectOnePilotConfig.decode(mail.encode())!!.type)
        assertEquals(31,ConnectOnePilotConfig.decode(monthly.encode())!!.days)
    }
}
