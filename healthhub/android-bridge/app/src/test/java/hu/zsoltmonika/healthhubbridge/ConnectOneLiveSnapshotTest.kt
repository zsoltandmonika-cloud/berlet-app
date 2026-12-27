package hu.zsoltmonika.healthhubbridge

import org.junit.Assert.*
import org.junit.Test
import org.json.JSONObject

class ConnectOneLiveSnapshotTest {
    private val now = 1798362000000L
    private fun fixture() = JSONObject("""{"version":1,"profile":"m","type":"mail","observedAt":$now,"date":"2026-12-27","unread":42,"mailComplete":false,"calendarComplete":true,"mail":[{"label":"Work","color":"#AABBCC","title":"Private","at":"2026-12-27T08:00:00Z","unread":true}],"agenda":[],"days":[]}""")
    @Test fun countAndPrivacy() {
        val x=ConnectOneLiveSnapshot.parse(fixture().toString(),"m","mail",false,now)!!
        assertEquals(42,x.unread)
        assertFalse(x.mailComplete)
        assertNull(x.mail.first().title)
        assertEquals("Private",ConnectOneLiveSnapshot.parse(fixture().toString(),"m","mail",true,now)!!.mail.first().title)
    }
    @Test fun rejectsWrongProfileStaleAndUnexpectedSecrets() {
        assertNull(ConnectOneLiveSnapshot.parse(fixture().toString(),"z","mail",true,now))
        assertNull(ConnectOneLiveSnapshot.parse(fixture().toString(),"m","agenda",true,now))
        assertNull(ConnectOneLiveSnapshot.parse(fixture().toString(),"m","mail",true,now+360_000))
        assertNull(ConnectOneLiveSnapshot.parse(fixture().put("accessToken","secret").toString(),"m","mail",true,now))
    }
}
