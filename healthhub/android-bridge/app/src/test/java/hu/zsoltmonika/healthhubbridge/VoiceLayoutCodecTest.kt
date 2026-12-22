package hu.zsoltmonika.healthhubbridge

import org.json.JSONObject
import org.junit.Assert.*
import org.junit.Test

class VoiceLayoutCodecTest {
    private val geometry = "samsung:SM-S928B:480:480:1000"
    private val layout = linkedMapOf("x" to 92, "y" to 18, "cropX" to -4, "cropY" to 8,
        "width" to 40, "height" to 40, "opacity" to 0, "radius" to 20)
    private fun decode(text: String, key: String = geometry) =
        VoiceLayoutCodec.decode(text, key, 480, 1000)
    private fun rejected(text: String, key: String = geometry) {
        try { decode(text, key); fail("Invalid configuration accepted") }
        catch (_: IllegalArgumentException) {}
    }
    @Test fun exactRoundTrip() {
        val raw = VoiceLayoutCodec.encode(layout, geometry)
        assertEquals(layout, decode(raw))
        assertEquals(VoiceLayoutCodec.fingerprint(layout), VoiceLayoutCodec.fingerprint(decode(raw)))
        assertFalse(raw.contains("theme"))
        assertFalse(raw.contains("widget"))
    }
    @Test fun rejectsDifferentGeometryAndProfile() {
        val raw = VoiceLayoutCodec.encode(layout, geometry)
        rejected(raw, "different")
        rejected(JSONObject(raw).put("sourceProfile", "monika").toString())
    }
    @Test fun rejectsUnexpectedKeysAndWrongTypes() {
        val raw = VoiceLayoutCodec.encode(layout, geometry)
        val extra = JSONObject(raw)
        extra.getJSONObject("layout").put("widgetId", 42)
        rejected(extra.toString())
        val typed = JSONObject(raw)
        typed.getJSONObject("layout").put("width", "40")
        rejected(typed.toString())
        val missing = JSONObject(raw)
        missing.getJSONObject("layout").remove("x")
        rejected(missing.toString())
    }
    @Test fun rejectsInvalidBounds() {
        for ((key, value) in listOf("width" to 97, "height" to 31, "x" to 480,
            "y" to 970, "cropX" to -121, "opacity" to 101, "radius" to 49)) {
            rejected(VoiceLayoutCodec.encode(layout + (key to value), geometry))
        }
    }
}
