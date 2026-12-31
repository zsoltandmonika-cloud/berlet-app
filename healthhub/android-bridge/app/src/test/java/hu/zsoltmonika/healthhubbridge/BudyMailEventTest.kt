package hu.zsoltmonika.healthhubbridge

import org.junit.Assert.*
import org.junit.Test

class BudyMailEventTest {
    private val now=100000L
    private val id="12345678-1234-4234-8234-123456789abc"
    private val payload=mapOf("kind" to "sho-connect-one-mail-v1","eventId" to id,"expiresAt" to now+30000L,"silent" to false,"vibration" to true)
    @Test fun opaqueAndStrict(){
        assertEquals(id,BudyMailEvent.parse(payload,now)?.eventId)
        assertNull(BudyMailEvent.parse(payload+("subject" to "private"),now))
        assertNull(BudyMailEvent.parse(payload+("expiresAt" to now),now))
        assertNull(BudyMailEvent.parse(payload+("expiresAt" to now+60001L),now))
        assertNull(BudyMailEvent.parse(payload+("silent" to true),now))
        assertNull(BudyMailEvent.parse(payload+("eventId" to "https://evil.invalid"),now))
    }
    @Test fun fcmStringData(){
        val wire=payload.mapValues{it.value.toString()}
        assertEquals(BudyMailEvent.parse(payload,now),BudyMailEvent.parseFcmData(wire,now))
        assertNull(BudyMailEvent.parseFcmData(wire+("silent" to "True"),now))
        assertNull(BudyMailEvent.parseFcmData(wire+("expiresAt" to "9999999999999999999"),now))
        assertNull(BudyMailEvent.parseFcmData(wire+("sender" to "private"),now))
    }
    @Test fun profileAndAuthorization(){
        val e=BudyMailEvent.parse(payload,now)!!
        assertTrue(BudyMailEvent.accepts(e,now,"z","z",true,true))
        assertFalse(BudyMailEvent.accepts(e,now,"z","m",true,true))
        assertFalse(BudyMailEvent.accepts(e,now,"z","z",false,true))
        assertFalse(BudyMailEvent.accepts(e,now,"z","z",true,false))
        assertFalse(BudyMailEvent.accepts(e,e.expiresAt,"z","z",true,true))
    }
    @Test fun routeContainsOnlyOpaqueId(){
        assertEquals("https://zsoltandmonika-cloud.github.io/berlet-app/sh9/connect-one/live.html#sho-budy-event-"+id,BudyMailEvent.browserUrl(id))
        assertNull(BudyMailEvent.browserUrl("https://evil.invalid"))
        assertNull(BudyMailEvent.browserUrl(null))
    }
    @Test fun replayIdentity(){
        val key=BudyMailEvent.replayKey("z",id,false)
        assertEquals("budy:z:"+id,key)
        assertEquals(key,BudyMailEvent.replayKey("z",id.uppercase(),false))
        assertNotEquals(key,BudyMailEvent.replayKey("m",id,false))
        assertNotEquals(key,BudyMailEvent.replayKey("z",id,true))
        assertNull(BudyMailEvent.replayKey("z","invalid",false))
        assertNull(BudyMailEvent.replayKey("",id,false))
    }
}
