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
        assertNull(ConnectOnePilotConfig.decode("0,0,75,bad,5,7,31,0,1,0"))
        assertNull(ConnectOnePilotConfig.decode("0,2,75,100,5,7,31,0,1,0"))
        assertNull(ConnectOnePilotConfig.decode("0,0,75,100,5,7,31,0,1,0,1,#112233,#ABCDEF,#GGGGGG,#123456,#654321"))
    }
    @Test fun legacyPreferencesMigrateWithoutLosingExistingValues() {
        val c = ConnectOnePilotConfig.decode("3,1,0,125,12,31,5,1,0,1")!!
        assertEquals(3,c.type); assertTrue(c.rose); assertEquals(0,c.opacity)
        assertEquals(5,c.mask); assertTrue(c.frame); assertEquals(5,c.accountColors.size)
        assertEquals(c,ConnectOnePilotConfig.decode(c.encode()))
    }
    @Test fun perInstanceFrameAndColorsRemainIndependent() {
        val a = ConnectOnePilotConfig(frame=false,opacity=0,accountColors=listOf("#112233","#ABCDEF","#123456","#654321","#AABBCC"))
        val b = ConnectOnePilotConfig(frame=true,opacity=100)
        assertEquals(a,ConnectOnePilotConfig.decode(a.encode()))
        assertEquals(b,ConnectOnePilotConfig.decode(b.encode()))
        assertNotEquals(a.accountColors,b.accountColors)
        assertFalse(a.frame); assertTrue(b.frame)
    }
    @Test fun portableCodeMatchesWebFixture() {
        val code="SHOCO1:3,1,0,125,12,31,5,1,0,1,0,#112233,#AABBCC,#AABBCC,#AABBCC,#AABBCC"
        val cfg=ConnectOnePilotConfig.fromPortableCode(code)!!
        assertEquals(code,cfg.portableCode());assertTrue(cfg.rose);assertFalse(cfg.frame)
        assertEquals(5,cfg.mask);assertEquals("#112233",cfg.accountColors[0])
    }
    @Test fun portableCodeRejectsClampingMalformedAndLegacyPayloads() {
        val code="SHOCO1:3,1,0,125,12,31,5,1,0,1,0,#112233,#AABBCC,#AABBCC,#AABBCC,#AABBCC"
        assertNull(ConnectOnePilotConfig.fromPortableCode(code.replace(",125,",",999,")))
        assertNull(ConnectOnePilotConfig.fromPortableCode(code+",extra"))
        assertNull(ConnectOnePilotConfig.fromPortableCode(code.replace("#112233","#GGGGGG")))
        assertNull(ConnectOnePilotConfig.fromPortableCode("SHOCO1:3,1,0,125,12,31,5,1,0,1"))
    }
    @Test fun notificationPolicyRequiresConsentAndPermission() {
        val now=java.time.Instant.parse("2026-12-26T09:00:00Z")
        assertFalse(ConnectOneAlertPreference().permits(now,true,true))
        val enabled=ConnectOneAlertPreference(enabled=true)
        assertFalse(enabled.permits(now,false,true));assertFalse(enabled.permits(now,true,false))
        assertTrue(enabled.permits(now,true,true));assertFalse(enabled.showContent)
    }
    @Test fun quietHoursMatchBudapestSummerAndWinter() {
        val p=ConnectOneAlertPreference(enabled=true,quiet=true)
        assertFalse(p.permits(java.time.Instant.parse("2026-12-26T21:00:00Z"),true,true))
        assertTrue(p.permits(java.time.Instant.parse("2026-12-27T06:00:00Z"),true,true))
        assertFalse(p.permits(java.time.Instant.parse("2026-07-26T20:00:00Z"),true,true))
        assertTrue(p.permits(java.time.Instant.parse("2026-07-27T05:00:00Z"),true,true))
    }
    @Test fun notificationChannelIdsAreStableAndProfileScoped() {
        val id="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        val a=ConnectOneNotificationChannels.channelId("m",id)
        assertEquals(a,ConnectOneNotificationChannels.channelId("m",id.uppercase()))
        assertNotEquals(a,ConnectOneNotificationChannels.channelId("z",id))
        assertNotEquals(a,ConnectOneNotificationChannels.channelId("m","bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb"))
        assertFalse(a.contains(id));assertTrue(a.startsWith("sho_connect_one_"))
    }
    @Test fun defaultHasNoTitlesAndSupportsZeroAccounts() {
        assertFalse(ConnectOnePilotConfig().titles)
        val c=ConnectOnePilotConfig(mask=0)
        assertTrue((0..4).none { c.selected(it) })
    }
}
