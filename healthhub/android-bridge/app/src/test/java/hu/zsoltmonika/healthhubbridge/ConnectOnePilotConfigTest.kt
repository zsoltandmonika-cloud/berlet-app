package hu.zsoltmonika.healthhubbridge

import org.junit.Assert.*
import org.junit.Test

class ConnectOnePilotConfigTest {
    @Test fun roundTrip() {
        val c = ConnectOnePilotConfig(type=3,rose=true,opacity=0,font=125,rows=12,days=31,mask=5,titles=true,monday=false,unreadOnly=true)
        assertEquals(c, ConnectOnePilotConfig.decode(c.encode()))
    }
    @Test fun boundsAndAccountSelection() {
        val c=ConnectOnePilotConfig(type=9,opacity=-5,font=300,rows=0,days=0,mask=37).clean()
        assertEquals(3,c.type); assertEquals(0,c.opacity); assertEquals(130,c.font)
        assertEquals(2,c.rows); assertEquals(1,c.days); assertEquals(5,c.mask)
        assertTrue(c.selected(0)); assertFalse(c.selected(1)); assertTrue(c.selected(2))
    }
    @Test fun missingOrCorruptConfigurationFailsClosed() {
        assertNull(ConnectOnePilotConfig.decode(null))
        assertNull(ConnectOnePilotConfig.decode("bad"))
        assertNull(ConnectOnePilotConfig.decode("0,0,75,100,5,7,31,0,1,0,unexpected"))
    }
    @Test fun defaultHasNoTitlesAndSupportsZeroAccounts() {
        assertFalse(ConnectOnePilotConfig().titles)
        val c=ConnectOnePilotConfig(mask=0)
        assertTrue((0..4).none { c.selected(it) })
    }
}
