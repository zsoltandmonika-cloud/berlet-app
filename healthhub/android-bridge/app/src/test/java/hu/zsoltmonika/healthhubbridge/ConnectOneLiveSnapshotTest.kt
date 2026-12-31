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
    private fun v2():JSONObject {
        val x=fixture().put("version",2)
        val a="aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa"
        x.put("accounts",org.json.JSONArray().put(JSONObject().put("connectionId",a).put("provider","gmail").put("label","Work").put("color","#AABBCC").put("unread",42)))
        x.getJSONArray("mail").getJSONObject(0).put("connectionId",a).put("provider","gmail").put("itemId","message1").put("sender","Example").put("preview","Snippet").put("important",true)
        return x
    }
    @Test fun v2ConsentAndItemIdentity() {
        val safe=ConnectOneLiveSnapshot.parse(v2().toString(),"m","mail",false,now,true,true)!!
        assertEquals(2,safe.version)
        assertEquals("message1",safe.mail.first().itemId)
        assertNull(safe.mail.first().sender)
        assertNull(safe.mail.first().preview)
        val detailed=ConnectOneLiveSnapshot.parse(v2().toString(),"m","mail",true,now,true,false)!!
        assertEquals("Example",detailed.mail.first().sender)
        assertNull(detailed.mail.first().preview)
        val full=ConnectOneLiveSnapshot.parse(v2().toString(),"m","mail",true,now,true,true)!!
        assertEquals("Snippet",full.mail.first().preview)
        assertEquals(true,full.mail.first().important)
    }
    @Test fun v2RejectsForeignAccountReference() {
        val x=v2()
        x.getJSONArray("mail").getJSONObject(0).put("connectionId","bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")
        assertNull(ConnectOneLiveSnapshot.parse(x.toString(),"m","mail",true,now,true,true))
    }
    @Test fun widgetBrandsRequireTitleAndDetailConsent() {
        val x=v2()
        val row=x.getJSONArray("mail").getJSONObject(0)
        row.put("senderDomain","MENEDZSERPRAXIS.HU").put("senderBrandHint","adopraxis")
        val allowed=ConnectOneLiveSnapshot.parse(x.toString(),"m","mail",true,now,true,false)!!
        assertEquals("menedzserpraxis.hu",allowed.mail.first().senderDomain)
        assertEquals("adopraxis",allowed.mail.first().senderBrandHint)
        assertNull(ConnectOneLiveSnapshot.parse(x.toString(),"m","mail",true,now,false,false)!!.mail.first().senderDomain)
        assertNull(ConnectOneLiveSnapshot.parse(x.toString(),"m","mail",false,now,true,false)!!.mail.first().senderDomain)
        row.put("senderDomain","unrelated.example")
        assertNull(ConnectOneLiveSnapshot.parse(x.toString(),"m","mail",true,now,true,false)!!.mail.first().senderBrandHint)
    }
    @Test fun publicCalendarDecorationIsNotProviderEvent() {
        val x=v2().put("type","agenda").put("unread",JSONObject.NULL).put("mail",org.json.JSONArray())
        val d=JSONObject().put("date","2026-12-27").put("kind","rest").put("hu","Pihenőnap").put("en","Rest day")
        x.put("calendarDecorations",org.json.JSONArray().put(d))
        val parsed=ConnectOneLiveSnapshot.parse(x.toString(),"m","agenda",false,now)!!
        assertEquals("rest",parsed.calendarDecorations.first().kind)
        assertTrue(parsed.agenda.isEmpty())
        d.put("kind","birthday")
        assertNull(ConnectOneLiveSnapshot.parse(x.toString(),"m","agenda",false,now))
        d.put("date","2027-12-27")
        assertNull(ConnectOneLiveSnapshot.parse(x.toString(),"m","agenda",true,now))
    }
}
