package hu.zsoltmonika.healthhubbridge

import org.junit.Assert.*
import org.junit.Test

class BudyAutoConnectTest {
    private val id="12345678-1234-4234-8234-123456789abc"
    @Test fun exactCorrelationOnly(){
        val start="healthhubconnect://budy-autoconnect?request="+id
        val ready="healthhubconnect://budy-auto-ready?request="+id
        assertEquals(id,BudyAutoConnectBridge.requestId(start,"budy-autoconnect"))
        assertEquals(id,BudyAutoConnectBridge.requestId(ready,"budy-auto-ready"))
        assertNull(BudyAutoConnectBridge.requestId(start,"budy-auto-ready"))
        for(bad in listOf(start+"&code=secret",start+"#secret",start+"&request="+id,
            start.replace("request=","token="),start.replace("healthhubconnect","https"),
            start.replace("budy-autoconnect","budy-autoconnect.evil"),start.replace(id,"a".repeat(43)))){
            assertNull(BudyAutoConnectBridge.requestId(bad,"budy-autoconnect"))
        }
        assertFalse(BudyAutoConnectBridge.validId(null))
        assertTrue(BudyAutoConnectBridge.validId(id))
    }
}
