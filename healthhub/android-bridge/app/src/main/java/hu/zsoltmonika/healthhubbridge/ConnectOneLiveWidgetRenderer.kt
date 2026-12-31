package hu.zsoltmonika.healthhubbridge

import android.content.Context
import android.content.Intent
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
    // Same calendar category colors as Connect One, not profile/account colors.
    private fun decorationColor(kind:String,rose:Boolean):String=when(kind){
        "holiday" -> if(rose)"#8E3F59" else "#922841"
        "rest" -> if(rose)"#815F70" else "#78515E"
        "work" -> "#453923"
        "birthday" -> if(rose)"#62543F" else "#635137"
        "nameday" -> if(rose)"#564363" else "#4F4167"
        else -> "#394553"
    }
    private fun decorationEdge(kind:String,rose:Boolean):String=when(kind){
        "holiday" -> if(rose)"#F1BDD4" else "#E88A9D"
        "rest" -> if(rose)"#C8A4B7" else "#BC8F9E"
        "work" -> "#D6B475"
        "birthday" -> "#EDCE9B"
        "nameday" -> if(rose)"#D7B6E4" else "#CBB6ED"
        else -> "#D5DEE8"
    }
    fun render(c: Context, v: RemoteViews, cfg: ConnectOnePilotConfig, profile: String?, snapshot: ConnectOneLiveSnapshot?, now:Long,options:PremiumWidgetOptions=PremiumWidgetOptions(),widgetId:Int=0) {
        val locale=WidgetLocale.locale(c)
        fun hu()=locale.language=="hu"
        fun tr(a:String,b:String)=WidgetLocale.text(c,a,b)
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
        val count=snapshot.unread?.let{PremiumWidgetFormat.number(it,locale)}?:"–"
        v.setTextViewText(R.id.co_widget_count,count+" "+tr("új","new"))
        val partial = if(!snapshot.mailComplete || !snapshot.calendarComplete) tr(" · részleges lista"," · partial list") else ""
        val timestamp = DateTimeFormatter.ofPattern("HH:mm").withZone(zone).format(java.time.Instant.ofEpochMilli(snapshot.observedAt))
        v.setTextViewText(R.id.co_widget_subtitle,tr("Frissítve ","Updated ")+timestamp+partial)
        if(type=="mail"&&snapshot.version==2&&snapshot.accounts.isNotEmpty()){
            data class Chip(val id:String,val label:String,val color:Int,val count:Int?)
            val entries=listOf(Chip("",tr("Összes fiók","All accounts"),PremiumWidgetChrome.accent(profile=="m"),if(options.account==null)snapshot.unread else null))+
                snapshot.accounts.map{Chip(it.connectionId,it.label,Color.parseColor(it.color),it.unread)}
            v.removeAllViews(R.id.co_widget_accounts)
            // The active account occupies its own full-width last row; all other
            // accounts retain their order and use the existing centered chip layout.
            val active = entries.firstOrNull { it.id == (options.account ?: "") } ?: entries.first()
            val groups = entries.filterNot { it.id == active.id }.chunked(4) + listOf(listOf(active))
            groups.forEach { group ->
                val line=RemoteViews(c.packageName,R.layout.co_premium_chip_row)
                group.forEach{a->
                    val chip=RemoteViews(c.packageName,R.layout.co_premium_chip)
                    chip.setTextViewText(R.id.co_chip_label,a.label)
                    chip.setTextViewText(R.id.co_chip_count,a.count?.let{PremiumWidgetFormat.number(it,locale)}?:"–")
                    chip.setImageViewBitmap(R.id.co_chip_bg,PremiumWidgetChrome.chip(a.color,active.id==a.id))
                    chip.setOnClickPendingIntent(R.id.co_chip_root,ConnectOneWidgetProvider.accountCommand(c,widgetId,a.id))
                    line.addView(R.id.co_chip_row,chip)
                }
                v.addView(R.id.co_widget_accounts,line)
            }
            v.setViewVisibility(R.id.co_widget_accounts,View.VISIBLE)
        }
        if(type=="month") {
            val minHeight=android.appwidget.AppWidgetManager.getInstance(c).getAppWidgetOptions(widgetId).getInt(android.appwidget.AppWidgetManager.OPTION_APPWIDGET_MIN_HEIGHT,420)
            v.setViewLayoutHeight(R.id.co_widget_grid,(minHeight-170).coerceIn(108,210).toFloat(),TypedValue.COMPLEX_UNIT_DIP)
            val collection=RemoteViews.RemoteCollectionItems.Builder().setViewTypeCount(1)
            val headers=if(hu()) listOf("H","K","Sze","Cs","P","Szo","V") else listOf("M","T","W","T","F","S","S")
            val week=if(cfg.monday) headers else listOf(headers.last())+headers.dropLast(1)
            week.forEachIndexed { i,label ->
                val cell=RemoteViews(c.packageName,R.layout.connect_one_widget_cell)
                cell.setTextViewText(R.id.co_cell_text,label)
                cell.setViewVisibility(R.id.co_cell_dots,View.GONE)
                collection.addItem(i.toLong(),cell)
            }
            snapshot.days.forEachIndexed { i,day ->
                val cell=RemoteViews(c.packageName,R.layout.connect_one_widget_cell)
                cell.setTextViewText(R.id.co_cell_text,day.date.dayOfMonth.toString())
                cell.setTextColor(R.id.co_cell_text,if(day.outside)0xFF8C96A4.toInt() else Color.WHITE)
                cell.setTextViewTextSize(R.id.co_cell_text,TypedValue.COMPLEX_UNIT_SP,12f*cfg.font/100)
                val markers=snapshot.calendarDecorations.filter{it.date==day.date}
                val marker=markers.firstOrNull()
                if(marker!=null){
                    cell.setInt(R.id.co_cell_text,"setBackgroundColor",Color.parseColor(decorationColor(marker.kind,profile=="m")))
                    cell.setContentDescription(R.id.co_cell_text,day.date.toString()+" · "+markers.joinToString(" · "){if(hu())it.hu else it.en})
                }
                val markerColors=markers.map{decorationEdge(it.kind,profile=="m")}.distinct()
                val cellColors=(markerColors+day.colors).take(3)
                val dots=listOf(R.id.co_cell_dot1,R.id.co_cell_dot2,R.id.co_cell_dot3)
                cellColors.forEachIndexed{index,color->
                    cell.setTextColor(dots[index],Color.parseColor(color))
                    cell.setViewVisibility(dots[index],View.VISIBLE)
                }
                dots.drop(cellColors.size).forEach{cell.setViewVisibility(it,View.GONE)}
                cell.setViewVisibility(R.id.co_cell_dots,if(cellColors.isEmpty())View.GONE else View.VISIBLE)
                if(day.date==snapshot.selectedDate){
                    cell.setInt(R.id.co_cell_text,"setBackgroundResource",if(profile=="m")R.drawable.co_day_selected_rose else R.drawable.co_day_selected)
                    cell.setTextColor(R.id.co_cell_text,Color.WHITE)
                }
                if(!day.outside&&snapshot.version==2)cell.setOnClickFillInIntent(R.id.co_cell_text,Intent().putExtra("co_day",day.date.toString()))
                collection.addItem((i+7).toLong(),cell)
            }
            v.setRemoteAdapter(R.id.co_widget_grid,collection.build())
            v.setViewVisibility(R.id.co_widget_grid,View.VISIBLE)
        }
        if(type!="month"||snapshot.version==2){
            val collection=RemoteViews.RemoteCollectionItems.Builder().setViewTypeCount(1)
            val mail=snapshot.mail.filter { !cfg.unreadOnly || it.unread==true }
            val decorations=snapshot.calendarDecorations.filter{type!="month"||it.date==snapshot.selectedDate}
            val decorationRows=decorations.map{d->
                val category=when(d.kind){
                    "holiday" -> tr("Ünnepnap","Public holiday")
                    "rest" -> tr("Pihenőnap","Rest day")
                    "work" -> tr("Áthelyezett munkanap","Transferred working day")
                    "birthday" -> tr("Születésnap","Birthday")
                    else -> tr("Névnap","Name day")
                }
                val start=d.date.atStartOfDay(zone).toInstant()
                ConnectOneLiveRow(category,decorationColor(d.kind,profile=="m"),if(hu())d.hu else d.en,start,d.date.plusDays(1).atStartOfDay(zone).toInstant(),null)
            }
            // Local decoration rows are not provider items and never carry provider IDs.
            val agenda=(snapshot.agenda+decorationRows).sortedBy{it.at}
            val rows=when(type){
                "mail" -> mail
                "agenda","month" -> agenda
                // Give each source a fair share when both kinds have records.
                else -> (0 until maxOf(mail.size,agenda.size)).flatMap { listOfNotNull(mail.getOrNull(it),agenda.getOrNull(it)) }
            }.take(cfg.rows)
            rows.forEachIndexed { i,r ->
                val item=RemoteViews(c.packageName,R.layout.connect_one_widget_row)
                val calendar=r.unread==null
                val decoration=r in decorationRows
                val color=Color.parseColor(r.color)
                val title=if(decoration||cfg.titles) (r.title?.takeIf{it.isNotBlank()}?:if(calendar) tr("Névtelen esemény","Untitled event") else tr("Névtelen levél","Untitled mail")) else if(calendar) tr("Eseménynév rejtve","Event title hidden") else tr("Levél tárgya rejtve","Mail subject hidden")
                val sender=r.sender?.takeIf{cfg.titles&&options.details&&it.isNotBlank()}
                val detail=(if(calendar)r.location else r.preview)?.takeIf{cfg.titles&&options.details&&(calendar||options.preview)&&it.isNotBlank()}
                item.setTextViewText(R.id.co_row_title,title)
                item.setImageViewBitmap(R.id.co_row_separator,PremiumWidgetChrome.separator(profile=="m"))
                if(calendar){
                    item.setViewVisibility(R.id.co_row_sender,View.GONE)
                    item.setViewVisibility(R.id.co_row_timestamp,View.GONE)
                    item.setViewVisibility(R.id.co_row_time_block,View.VISIBLE)
                    item.setImageViewBitmap(R.id.co_row_time_bg,PremiumWidgetChrome.chip(color,true))
                    item.setTextViewText(R.id.co_row_time_text,if(decoration)"•" else PremiumWidgetFormat.time(r.at))
                    if(i==0||rows[i-1].unread!=null||!PremiumWidgetFormat.sameDay(rows[i-1].at,r.at)){
                        item.setViewVisibility(R.id.co_row_date,View.VISIBLE)
                        item.setTextViewText(R.id.co_row_date,PremiumWidgetFormat.date(r.at,locale))
                    }
                    item.setTextViewText(R.id.co_row_caption,if(decoration)r.label else PremiumWidgetFormat.time(r.at)+" – "+(r.end?.let{PremiumWidgetFormat.time(it)}?:"")+" · "+r.label)
                    if(detail!=null){item.setViewVisibility(R.id.co_row_preview,View.VISIBLE);item.setTextViewText(R.id.co_row_preview,"⌖ "+detail)}
                }else{
                    val name=sender?.let{PremiumWidgetFormat.sender(it)}
                    item.setTextViewText(R.id.co_row_sender,name?:r.label)
                    item.setViewVisibility(R.id.co_row_initial,View.VISIBLE)
                    val brand=if(cfg.titles&&options.details)ConnectOneWidgetBrands.bitmap(c,r.senderDomain,r.senderBrandHint) else null
                    item.setImageViewBitmap(R.id.co_row_initial,brand?:PremiumWidgetChrome.premiumMonogram(color,PremiumWidgetFormat.initials(name?:r.label),profile=="m"))
                    item.setTextViewText(R.id.co_row_timestamp,if(PremiumWidgetFormat.sameDay(r.at,java.time.Instant.ofEpochMilli(now)))PremiumWidgetFormat.time(r.at) else DateTimeFormatter.ofPattern("MM.dd.").withZone(zone).format(r.at))
                    item.setTextViewText(R.id.co_row_caption,r.label)
                    // The account remains identifiable; the compact preview omits the redundant caption unless requested.
                    item.setViewVisibility(R.id.co_row_caption,if(options.preview||snapshot.accounts.size>1)View.VISIBLE else View.GONE)
                    if(detail!=null){item.setViewVisibility(R.id.co_row_preview,View.VISIBLE);item.setTextViewText(R.id.co_row_preview,detail)}
                    if(r.unread==true||r.starred==true||r.important==true){
                        item.setViewVisibility(R.id.co_row_status,View.VISIBLE)
                        item.setTextViewText(R.id.co_row_status,if(r.starred==true)"★" else if(r.important==true)"!" else "●")
                        item.setTextColor(R.id.co_row_status,if(r.starred==true||r.important==true)PremiumWidgetChrome.accent(profile=="m") else PremiumWidgetChrome.accent(profile=="m"))
                    }
                }
                if(snapshot.version==2&&r.itemId!=null&&r.provider!=null&&r.connectionId!=null){
                    item.setOnClickFillInIntent(R.id.co_row_root,Intent().putExtra("co_profile",profile).putExtra("co_connection",r.connectionId)
                        .putExtra("co_provider",r.provider).putExtra("co_item",r.itemId).putExtra("co_kind",if(r.unread==null)"calendar" else "mail").putExtra("co_at",r.at.toString()))
                }
                item.setTextColor(R.id.co_row_title,if(r.unread==false) 0xFFD4D9E1.toInt() else Color.WHITE)
                item.setTextViewTextSize(R.id.co_row_sender,TypedValue.COMPLEX_UNIT_SP,13f*cfg.font/100)
                item.setTextViewTextSize(R.id.co_row_title,TypedValue.COMPLEX_UNIT_SP,12f*cfg.font/100)
                item.setTextViewTextSize(R.id.co_row_caption,TypedValue.COMPLEX_UNIT_SP,11f*cfg.font/100)
                collection.addItem(i.toLong(),item)
            }
            v.setRemoteAdapter(R.id.co_widget_list,collection.build())
            v.setViewVisibility(R.id.co_widget_list,View.VISIBLE)
            if(rows.isEmpty()&&type!="month"){
                v.setTextViewText(R.id.co_widget_fallback,if(snapshot.mailComplete && snapshot.calendarComplete) tr("Nincs megjeleníthető tétel","No items") else tr("Adat nem érhető el","Data unavailable"))
                v.setViewVisibility(R.id.co_widget_fallback,View.VISIBLE)
            }
        }
    }
}
