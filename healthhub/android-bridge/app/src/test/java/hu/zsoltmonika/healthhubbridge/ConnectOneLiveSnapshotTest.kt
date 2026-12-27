package hu.zsoltmonika.healthhubbridge

import org.junit.Assert.*
import org.junit.Test
import org.json.JSONObject
import java.time.LocalDate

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

    @Test fun widgetCalendarLabelsAreProfileBoundAndValidated() {
        val raw=JSONObject().put("profile","m").put("rows",org.json.JSONArray().put(
            JSONObject().put("connection_id","aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa")
                .put("provider","outlook").put("event_id","event-1")
                .put("event_start","2026-12-27T10:00:00Z").put("assigned_to","zsolt")
                .put("label","Munka").put("color","#AEBAC9")
        ))
        val labels=ConnectOneLiveSnapshot.parseCalendarLabels(raw.toString(),"m")!!
        assertEquals(1,labels.size)
        assertEquals("zsolt",labels.first().assignedTo)
        assertNull(ConnectOneLiveSnapshot.parseCalendarLabels(raw.toString(),"z"))
        val bad=JSONObject(raw.toString())
        bad.getJSONArray("rows").getJSONObject(0).put("color","red")
        assertNull(ConnectOneLiveSnapshot.parseCalendarLabels(bad.toString(),"m"))
    }
    @Test fun monthDotsPreferPerEventColorsWhenEveryEventIsTagged() {
        val day=LocalDate.of(2026,12,27)
        val snapshot=ConnectOneLiveSnapshot("m","month",now,day,null,true,true,emptyList(),emptyList(),
            listOf(ConnectOneLiveDay(day,false,1,listOf("#AABBCC"))),2,emptyList(),day)
        val tag=ConnectOneCalendarLabel("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","outlook","event-1",
            java.time.Instant.parse("2026-12-27T10:00:00Z"),"monika","Család","#C49A89")
        val updated=snapshot.withCalendarLabels(listOf(tag))
        assertEquals(listOf("#C49A89"),updated.days.first().colors)
        assertEquals("Család",updated.calendarLabels.first().label)
    }

    @Test fun v2RejectsForeignAccountReference() {
        val x=v2()
        x.getJSONArray("mail").getJSONObject(0).put("connectionId","bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb")
        assertNull(ConnectOneLiveSnapshot.parse(x.toString(),"m","mail",true,now,true,true))
    }
}
