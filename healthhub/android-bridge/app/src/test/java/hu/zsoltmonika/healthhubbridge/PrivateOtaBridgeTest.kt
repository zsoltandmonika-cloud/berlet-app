package hu.zsoltmonika.healthhubbridge
import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test
class PrivateOtaBridgeTest {
    private val app="hu.zsoltmonika.healthhubbridge"
    private fun fixture()=JSONObject().put("ticket","A".repeat(43)).put("version","0.15.50").put("versionCode",77).put("applicationId",app).put("sha256","a".repeat(64)).put("size",16000000)
    @Test fun exactNewerCandidate(){val r=PrivateOtaBridge.parse(fixture(),76,app);assertNotNull(r);assertEquals(77,r!!.code)}
    @Test fun rejectsWrongIdentityDowngradeAndMalformedValues(){
        for(x in listOf(fixture().put("applicationId",app+".pilot"),fixture().put("versionCode",76),fixture().put("versionCode","77"),fixture().put("version","bad"),fixture().put("size",120L*1024L*1024L+1),fixture().put("sha256","b"),fixture().put("ticket","bad")))assertNull(PrivateOtaBridge.parse(x,76,app))
    }
}
