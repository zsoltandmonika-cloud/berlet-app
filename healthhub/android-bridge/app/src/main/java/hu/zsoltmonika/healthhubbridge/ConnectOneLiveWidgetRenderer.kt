package hu.zsoltmonika.healthhubbridge

import android.content.Context
import android.graphics.Color
import android.os.Build
import android.util.TypedValue
import android.view.View
import android.widget.RemoteViews
import java.time.ZoneId
import java.time.format.DateTimeFormatter
import java.util.Locale

// Called only by a trusted native refresh path after a valid, profile-bound
// server response. Null/stale/revoked snapshots show a locked widget.
// No cached sample rows, stored payloads or credentials.
internal object ConnectOneLiveWidgetRenderer {
    private val zone = ZoneId.of("Europe/Budapest")
    private fun hu() = Locale.getDefault().language == "hu"
    private fun tr(a:String,b:String) = if(hu()) a else b
    fun render(c: Context, v: RemoteViews, cfg: ConnectOnePilotConfig, profile: String?, snapshot: ConnectOneLiveSnapshot?, now:Long) {
        v.setViewVisibility(R.id.co_widget_list,View.GONE)
        v.setViewVisibility(R.id.co_widget_grid,View.GONE)
        v.setViewVisibility(R.id.co_widget_fallback,View.GONE)
        val type = listOf("mail","month","agenda","combined")[cfg.type]
        if (profile==null || snapshot==null || snapshot.profile!=profile || snapshot.type!=type || !snapshot.fresh(now)) {
            v.setTextViewText(R.id.co_widget_subtitle,tr("Kapcsolódás szükséges","Connection required"))
            return
        }
        if(Build.VERSION.SDK_INT < 31) {
            v.setTextViewText(R.id.co_widget_subtitle,tr("Android 12+ szükséges","Android 12+ required"))
            return
        }
        val count = snapshot.unread?.let { tr("$it olvasatlan","$it unread") } ?: tr("Olvasatlan: nincs adat","Unread: unavailable")
        val partial = if(!snapshot.mailComplete || !snapshot.calendarComplete) tr(" · részleges"," · partial") else ""
        val timestamp = DateTimeFormatter.ofPattern("HH:mm").withZone(zone).format(java.time.Instant.ofEpochMilli(snapshot.observedAt))
        v.setTextViewText(R.id.co_widget_subtitle,(if(type in setOf("mail","combined")) count else snapshot.date.toString())+" · "+timestamp+partial)
        if(type=="month") {
            val collection=RemoteViews.RemoteCollectionItems.Builder().setViewTypeCount(1)
            val headers=if(hu()) listOf("H","K","Sze","Cs","P","Szo","V") else listOf("M","T","W","T","F","S","S")
            val week=if(cfg.monday) headers else listOf(headers.last())+headers.dropLast(1)
            week.forEachIndexed { i,label ->
                val cell=RemoteViews(c.packageName,R.layout.connect_one_widget_cell)
                cell.setTextViewText(R.id.co_cell_text,label);collection.addItem(i.toLong(),cell)
            }
            snapshot.days.forEachIndexed { i,day ->
                val cell=RemoteViews(c.packageName,R.layout.connect_one_widget_cell)
                cell.setTextViewText(R.id.co_cell_text,day.date.dayOfMonth.toString()+if(day.count>0) "•" else "")
                cell.setTextColor(R.id.co_cell_text,day.colors.firstOrNull()?.let { Color.parseColor(it) }?:if(day.outside) 0xFF999999.toInt() else Color.WHITE)
                cell.setTextViewTextSize(R.id.co_cell_text,TypedValue.COMPLEX_UNIT_SP,12f*cfg.font/100)
                collection.addItem((i+7).toLong(),cell)
            }
            v.setRemoteAdapter(R.id.co_widget_grid,collection.build())
            v.setViewVisibility(R.id.co_widget_grid,View.VISIBLE)
        } else {
            val collection=RemoteViews.RemoteCollectionItems.Builder().setViewTypeCount(1)
            val mail=snapshot.mail.filter { !cfg.unreadOnly || it.unread==true }
            val rows=when(type){
                "mail" -> mail
                "agenda" -> snapshot.agenda
                // Give each source a fair share when both kinds have records.
                else -> (0 until maxOf(mail.size,snapshot.agenda.size)).flatMap { listOfNotNull(mail.getOrNull(it),snapshot.agenda.getOrNull(it)) }
            }.take(cfg.rows)
            val formatter=DateTimeFormatter.ofPattern("MM.dd. HH:mm").withZone(zone)
            rows.forEachIndexed { i,r ->
                val item=RemoteViews(c.packageName,R.layout.connect_one_widget_row)
                val title=(if(cfg.titles) r.title else null)?:if(r.unread==null) tr("Esemény","Event") else tr("Levél","Mail")
                item.setInt(R.id.co_row_color,"setBackgroundColor",Color.parseColor(r.color))
                item.setTextViewText(R.id.co_row_title,(if(r.unread==true) "• " else "")+title)
                item.setTextColor(R.id.co_row_title,if(r.unread==false) 0xFFD4D9E1.toInt() else Color.WHITE)
                item.setTextViewText(R.id.co_row_caption,r.label+" · "+formatter.format(r.at))
                item.setTextViewTextSize(R.id.co_row_title,TypedValue.COMPLEX_UNIT_SP,13f*cfg.font/100)
                item.setTextViewTextSize(R.id.co_row_caption,TypedValue.COMPLEX_UNIT_SP,10f*cfg.font/100)
                collection.addItem(i.toLong(),item)
            }
            v.setRemoteAdapter(R.id.co_widget_list,collection.build())
            v.setViewVisibility(R.id.co_widget_list,View.VISIBLE)
            if(rows.isEmpty()){
                v.setTextViewText(R.id.co_widget_fallback,if(snapshot.mailComplete && snapshot.calendarComplete) tr("Nincs megjeleníthető tétel","No items") else tr("Adat nem érhető el","Data unavailable"))
                v.setViewVisibility(R.id.co_widget_fallback,View.VISIBLE)
            }
        }
    }
}
