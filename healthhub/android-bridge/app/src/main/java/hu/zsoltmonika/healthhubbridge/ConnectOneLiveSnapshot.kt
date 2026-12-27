package hu.zsoltmonika.healthhubbridge

import org.json.JSONObject
import org.json.JSONArray
import java.time.Instant
import java.time.LocalDate
import java.time.ZoneId

// Native projection boundary. Authentication is established by the future
// scoped device transport, not by the appearance settings or the JSON itself.
internal data class ConnectOneLiveRow(
    val label: String, val color: String, val title: String?,
    val at: Instant, val end: Instant?, val unread: Boolean?,
    val connectionId:String?=null, val provider:String?=null, val itemId:String?=null,
    val sender:String?=null, val preview:String?=null, val starred:Boolean?=null,
    val important:Boolean?=null, val location:String?=null
)
internal data class ConnectOneLiveAccount(val connectionId:String,val provider:String,val label:String,val color:String,val unread:Int?)
internal data class ConnectOneLiveDay(val date: LocalDate, val outside: Boolean, val count: Int, val colors: List<String>)
internal data class ConnectOneCalendarLabel(val connectionId:String,val provider:String,val eventId:String,val eventStart:Instant?,val assignedTo:String,val label:String,val color:String)
internal data class ConnectOneLiveSnapshot(
    val profile: String, val type: String, val observedAt: Long, val date: LocalDate,
    val unread: Int?, val mailComplete: Boolean, val calendarComplete: Boolean,
    val mail: List<ConnectOneLiveRow>, val agenda: List<ConnectOneLiveRow>, val days: List<ConnectOneLiveDay>,
    val version:Int=1,val accounts:List<ConnectOneLiveAccount> = emptyList(),val selectedDate:LocalDate?=null,
    val calendarLabels:List<ConnectOneCalendarLabel> = emptyList()
) {
    fun fresh(now: Long) = observedAt <= now + 60_000 && now - observedAt <= 5 * 60_000
    fun withCalendarLabels(labels:List<ConnectOneCalendarLabel>):ConnectOneLiveSnapshot {
        if(labels.isEmpty())return this
        val byDate=labels.mapNotNull{label->label.eventStart?.atZone(ZoneId.of("Europe/Budapest"))?.toLocalDate()?.let{it to label.color}}
            .groupBy({it.first},{it.second})
        val updated=days.map{day->
            val custom=byDate[day.date].orEmpty().distinct()
            val colors=if(custom.isEmpty())day.colors else if(day.count>0&&custom.size>=day.count)custom else (day.colors+custom)
            day.copy(colors=colors.distinct().take(5))
        }
        return copy(calendarLabels=labels,days=updated)
    }

    companion object {
        private val color = Regex("^#[0-9a-fA-F]{6}$")
        private val uuid=Regex("^[a-fA-F0-9]{8}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{4}-[a-fA-F0-9]{12}$")
        private val providers=setOf("gmail","outlook","m365")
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
        private fun row(r:JSONObject,mail:Boolean,titles:Boolean,v2:Boolean,details:Boolean,preview:Boolean):ConnectOneLiveRow {
            r.exact(setOf("label","color","title") + (if(mail)setOf("at","unread") else setOf("start","end")) +
                (if(v2)setOf("connectionId","provider","itemId")+(if(mail)setOf("sender","preview","starred","important") else setOf("location")) else emptySet()))
            val connection=if(v2)r.string("connectionId",36).also{require(uuid.matches(it))}else null
            val provider=if(v2)r.string("provider",8).also{require(it in providers)}else null
            val item=if(v2)r.string("itemId",512).also{require(it.isNotBlank()&&it!="."&&it!="..")}else null
            fun optional(k:String,max:Int)=if(titles&&details&&r.has(k))r.string(k,max)else null
            fun flag(k:String)=if(titles&&details&&r.has(k))r.flag(k)else null
            val c = r.string("color",7).also { require(color.matches(it)) }
            val at = Instant.parse(r.string(if (mail) "at" else "start",40))
            val end = if (mail) null else Instant.parse(r.string("end",40)).also { require(it > at) }
            val title = if (titles && r.has("title")) r.string("title",512) else null
            return ConnectOneLiveRow(r.string("label",100),c,title,at,end,if(mail)r.flag("unread") else null,connection,provider,item,optional("sender",160),if(preview)optional("preview",240)else null,flag("starred"),flag("important"),optional("location",240))
        }
        fun parseCalendarLabels(raw:String,expectedProfile:String):List<ConnectOneCalendarLabel>?=runCatching {
            require(raw.length<=131_072&&expectedProfile in setOf("z","m"))
            val root=JSONObject(raw)
            root.exact(setOf("profile","rows"))
            require(root.string("profile",1)==expectedProfile)
            root.getJSONArray("rows").objects(1000).map{row->
                row.exact(setOf("connection_id","provider","event_id","event_start","assigned_to","label","color"))
                val connection=row.string("connection_id",36).also{require(uuid.matches(it))}
                val provider=row.string("provider",8).also{require(it in providers)}
                val eventId=row.string("event_id",512).also{require(it.isNotBlank())}
                val eventStart=if(row.isNull("event_start"))null else Instant.parse(row.string("event_start",40))
                val assigned=row.string("assigned_to",8).also{require(it in setOf("zsolt","monika","shared"))}
                val label=row.string("label",60)
                val color=row.string("color",7).also{require(this.color.matches(it))}
                ConnectOneCalendarLabel(connection,provider,eventId,eventStart,assigned,label,color)
            }
        }.getOrNull()

        fun parse(raw: String, expectedProfile: String, expectedType: String, allowTitles: Boolean, now: Long, allowDetails:Boolean=false,allowPreview:Boolean=false): ConnectOneLiveSnapshot? = runCatching {
            require(raw.length <= 65_536 && expectedProfile in setOf("z","m") && expectedType in types)
            val j = JSONObject(raw)
            val version=j.integer("version",2);require(version in 1..2)
            val v2=version==2
            j.exact(setOf("version","profile","type","observedAt","date","unread","mailComplete","calendarComplete","mail","agenda","days")+(if(v2)setOf("accounts","selectedDate")else emptySet()))
            require(j.string("profile",1)==expectedProfile && j.string("type",8)==expectedType)
            val value = j.get("observedAt") as? Number ?: error("invalid_time")
            val at = value.toLong()
            require(at > 0 && value.toDouble()==at.toDouble())
            val unread = if (j.isNull("unread")) null else j.integer("unread",Int.MAX_VALUE)
            val mail = j.getJSONArray("mail").objects(12).map { row(it,true,allowTitles,v2,allowDetails,allowPreview) }
            val agenda = j.getJSONArray("agenda").objects(12).map { row(it,false,allowTitles,v2,allowDetails,false) }
            val accounts=if(v2)j.getJSONArray("accounts").objects(8).map { a ->
                a.exact(setOf("connectionId","provider","label","color","unread"))
                ConnectOneLiveAccount(a.string("connectionId",36).also{require(uuid.matches(it))},a.string("provider",8).also{require(it in providers)},a.string("label",100),a.string("color",7).also{require(color.matches(it))},if(a.isNull("unread"))null else a.integer("unread",Int.MAX_VALUE))
            }else emptyList()
            require(accounts.distinctBy{it.connectionId}.size==accounts.size)
            if(v2)require((mail+agenda).all{r->accounts.any{a->a.connectionId==r.connectionId&&a.provider==r.provider}})
            val date=LocalDate.parse(j.string("date",10))
            val selected=if(v2&&expectedType=="month")LocalDate.parse(j.string("selectedDate",10)).also{require(it.withDayOfMonth(1)==date.withDayOfMonth(1))}else null
            if(selected==null)require(!j.has("selectedDate"))
            val days = j.getJSONArray("days").objects(42).map { d ->
                d.exact(setOf("date","day","outside","count","colors"))
                val date = LocalDate.parse(d.string("date",10))
                require(d.integer("day",31)==date.dayOfMonth)
                val arr = d.getJSONArray("colors"); require(arr.length() <= 5)
                val colors = (0 until arr.length()).map { (arr.get(it) as? String ?: error("invalid_color")).also { c -> require(color.matches(c)) } }
                ConnectOneLiveDay(date,d.flag("outside"),d.integer("count",Int.MAX_VALUE),colors)
            }
            require(if(expectedType=="month") days.size==42 && mail.isEmpty() && (v2||agenda.isEmpty()) else days.isEmpty())
            require(expectedType in setOf("mail","combined") || mail.isEmpty() && unread==null)
            require(expectedType in setOf("agenda","combined") || v2&&expectedType=="month" || agenda.isEmpty())
            require(days.zipWithNext().all { (a,b) -> a.date.plusDays(1)==b.date })
            ConnectOneLiveSnapshot(expectedProfile,expectedType,at,date,unread,j.flag("mailComplete"),j.flag("calendarComplete"),mail,agenda,days,version,accounts,selected).also { require(it.fresh(now)) }
        }.getOrNull()
    }
}
