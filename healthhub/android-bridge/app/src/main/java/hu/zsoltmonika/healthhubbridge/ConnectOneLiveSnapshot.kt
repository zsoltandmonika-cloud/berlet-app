package hu.zsoltmonika.healthhubbridge

import org.json.JSONObject
import org.json.JSONArray
import java.time.Instant
import java.time.LocalDate

// Native projection boundary. Authentication is established by the future
// scoped device transport, not by the appearance settings or the JSON itself.
internal data class ConnectOneLiveRow(
    val label: String, val color: String, val title: String?,
    val at: Instant, val end: Instant?, val unread: Boolean?
)
internal data class ConnectOneLiveDay(val date: LocalDate, val outside: Boolean, val count: Int, val colors: List<String>)
internal data class ConnectOneLiveSnapshot(
    val profile: String, val type: String, val observedAt: Long, val date: LocalDate,
    val unread: Int?, val mailComplete: Boolean, val calendarComplete: Boolean,
    val mail: List<ConnectOneLiveRow>, val agenda: List<ConnectOneLiveRow>, val days: List<ConnectOneLiveDay>
) {
    fun fresh(now: Long) = observedAt <= now + 60_000 && now - observedAt <= 5 * 60_000

    companion object {
        private val color = Regex("^#[0-9a-fA-F]{6}$")
        private val types = setOf("mail", "month", "agenda", "combined")
        private fun JSONObject.exact(allowed: Set<String>) = require(keys().asSequence().all { it in allowed })
        private fun JSONObject.string(key: String, max: Int): String =
            (get(key) as? String ?: error("invalid_string")).also {
                require(it.length <= max && it.none { c -> c.isISOControl() })
            }
        private fun JSONObject.flag(key: String) = get(key) as? Boolean ?: error("invalid_flag")
        private fun JSONObject.integer(key: String, max: Int): Int {
            val value = get(key) as? Number ?: error("invalid_integer")
            val long = value.toLong()
            require(value.toDouble() == long.toDouble() && long in 0..max.toLong())
            return long.toInt()
        }
        private fun JSONArray.objects(max: Int): List<JSONObject> {
            require(length() <= max)
            return (0 until length()).map { getJSONObject(it) }
        }
        private fun row(r: JSONObject, mail: Boolean, titles: Boolean): ConnectOneLiveRow {
            r.exact(setOf("label","color","title") + if (mail) setOf("at","unread") else setOf("start","end"))
            val c = r.string("color",7).also { require(color.matches(it)) }
            val at = Instant.parse(r.string(if (mail) "at" else "start",40))
            val end = if (mail) null else Instant.parse(r.string("end",40)).also { require(it > at) }
            val title = if (titles && r.has("title")) r.string("title",512) else null
            return ConnectOneLiveRow(r.string("label",80),c,title,at,end,if (mail) r.flag("unread") else null)
        }
        fun parse(raw: String, expectedProfile: String, expectedType: String, allowTitles: Boolean, now: Long): ConnectOneLiveSnapshot? = runCatching {
            require(raw.length <= 65_536 && expectedProfile in setOf("z","m") && expectedType in types)
            val j = JSONObject(raw)
            j.exact(setOf("version","profile","type","observedAt","date","unread","mailComplete","calendarComplete","mail","agenda","days"))
            require(j.integer("version",1)==1 && j.string("profile",1)==expectedProfile && j.string("type",8)==expectedType)
            val value = j.get("observedAt") as? Number ?: error("invalid_time")
            val at = value.toLong()
            require(at > 0 && value.toDouble()==at.toDouble())
            val unread = if (j.isNull("unread")) null else j.integer("unread",Int.MAX_VALUE)
            val mail = j.getJSONArray("mail").objects(12).map { row(it,true,allowTitles) }
            val agenda = j.getJSONArray("agenda").objects(12).map { row(it,false,allowTitles) }
            val days = j.getJSONArray("days").objects(42).map { d ->
                d.exact(setOf("date","day","outside","count","colors"))
                val date = LocalDate.parse(d.string("date",10))
                require(d.integer("day",31)==date.dayOfMonth)
                val arr = d.getJSONArray("colors"); require(arr.length() <= 5)
                val colors = (0 until arr.length()).map { (arr.get(it) as? String ?: error("invalid_color")).also { c -> require(color.matches(c)) } }
                ConnectOneLiveDay(date,d.flag("outside"),d.integer("count",Int.MAX_VALUE),colors)
            }
            require(if(expectedType=="month") days.size==42 && mail.isEmpty() && agenda.isEmpty() else days.isEmpty())
            require(expectedType in setOf("mail","combined") || mail.isEmpty() && unread==null)
            require(expectedType in setOf("agenda","combined") || agenda.isEmpty())
            require(days.zipWithNext().all { (a,b) -> a.date.plusDays(1)==b.date })
            ConnectOneLiveSnapshot(expectedProfile,expectedType,at,LocalDate.parse(j.string("date",10)),unread,j.flag("mailComplete"),j.flag("calendarComplete"),mail,agenda,days).also { require(it.fresh(now)) }
        }.getOrNull()
    }
}
