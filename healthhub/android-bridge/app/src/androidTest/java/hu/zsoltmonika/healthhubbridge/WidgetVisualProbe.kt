package hu.zsoltmonika.healthhubbridge

import android.app.Instrumentation
import android.app.Activity
import android.appwidget.AppWidgetHostView
import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.os.Bundle
import android.util.TypedValue
import android.view.View
import android.widget.ImageView
import android.widget.RemoteViews
import android.widget.TextView
import android.widget.ListView
import java.io.File
import java.time.Instant
import java.time.LocalDate

// Debug-only probe. Uses real production layouts and renderer with fabricated
// fixture data, no accounts, network, credentials, or live user messages.
class WidgetVisualProbe : Instrumentation() {
    override fun onCreate(arguments: Bundle?) { super.onCreate(arguments); start() }
    override fun onStart() {
        val result=Bundle()
        try {
            runOnMainSync {
                val c=targetContext
                for(profile in listOf("m","z")) for(kind in listOf("mail","agenda")) {
                    capture(c,profile,kind)
                }
            }
            result.putString("stream","\nFour real RemoteViews render probes captured. Owner approval still required.\n")
            finish(Activity.RESULT_OK,result)
        } catch(t:Throwable) {
            result.putString("stream","\nVISUAL_PROBE_FAILED: "+t.stackTraceToString())
            finish(Activity.RESULT_CANCELED,result)
        }
    }
    private fun capture(c:Context,profile:String,kind:String) {
        val rose=profile=="m"
        val mail=kind=="mail"
        val now=Instant.parse("2026-12-29T10:00:00Z").toEpochMilli()
        val account=ConnectOneLiveAccount("aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa","outlook","Outlook","#0078D4",8)
        val rows=(0 until 4).map { i ->
            ConnectOneLiveRow(
                label="Outlook",color="#0078D4",title=if(mail)listOf("Project update","Meeting notes","Year-end agenda","Travel information")[i] else listOf("Team meeting","Planning session","Lunch break","Project review")[i],
                at=Instant.ofEpochMilli(now+(if(mail)-1 else 1)*i*3600000L),
                end=if(mail)null else Instant.ofEpochMilli(now+i*3600000L+1800000),
                unread=if(mail)i<3 else null,
                connectionId=account.connectionId,provider=account.provider,itemId="fixture-"+i,
                sender=if(mail)listOf("Anna Example","Project team","Service desk","HR Office")[i]else null
            )
        }
        val s=ConnectOneLiveSnapshot(profile,kind,now,LocalDate.parse("2026-12-29"),if(mail)8 else null,true,true,if(mail)rows else emptyList(),if(mail)emptyList() else rows,emptyList(),2,listOf(account))
        val cfg=ConnectOnePilotConfig(type=if(mail)0 else 2,titles=true,rows=4)
        val v=RemoteViews(c.packageName,R.layout.connect_one_widget)
        PremiumWidgetChrome.apply(c,v,rose,100,true)
        v.setTextViewText(R.id.co_widget_heading,"SHO Connect One")
        v.setTextViewText(R.id.co_widget_profile,if(rose) "Mónika" else "Zsolt")
        v.setTextViewText(R.id.co_widget_kind,if(mail) "E-mail" else "Calendar")
        v.setImageViewBitmap(R.id.co_widget_avatar,PremiumWidgetChrome.premiumMonogram(PremiumWidgetChrome.accent(rose),if(rose) "M" else "Z",rose))
        v.setViewVisibility(R.id.co_widget_avatar,View.VISIBLE)
        v.setViewVisibility(R.id.co_widget_count,if(mail)View.VISIBLE else View.GONE)
        v.setViewVisibility(R.id.co_widget_mail_icon,if(mail)View.VISIBLE else View.GONE)
        v.setViewVisibility(R.id.co_widget_switch,if(mail)View.GONE else View.VISIBLE)
        if(!mail){
            v.setTextColor(R.id.co_widget_agenda,Color.WHITE)
            v.setTextColor(R.id.co_widget_month,PremiumWidgetChrome.accent(rose))
            v.setInt(R.id.co_widget_agenda,"setBackgroundResource",if(rose)R.drawable.co_segment_rose_active else R.drawable.co_segment_platinum_active)
        }
        ConnectOneLiveWidgetRenderer.render(c,v,cfg,profile,s,now,PremiumWidgetOptions(details=true),0)
        val host=AppWidgetHostView(c)
        val view=v.apply(c,host)
        val width=(360*c.resources.displayMetrics.density).toInt()
        val height=(380*c.resources.displayMetrics.density).toInt()
        view.measure(View.MeasureSpec.makeMeasureSpec(width,View.MeasureSpec.EXACTLY),View.MeasureSpec.makeMeasureSpec(height,View.MeasureSpec.EXACTLY))
        view.layout(0,0,width,height)
        val list=view.findViewById<ListView>(R.id.co_widget_list)
        check(list.adapter?.count==4){"Collection did not render: "+profile+"/"+kind}
        check(list.childCount>=3){"Too few rows rendered: "+list.childCount}
        check(list.getChildAt(0).findViewById<ImageView>(R.id.co_row_separator).drawable!=null){"Row separator missing"}
        check(view.findViewById<ImageView>(R.id.co_widget_separator).drawable!=null){"Header separator missing"}
        val b=Bitmap.createBitmap(width,height,Bitmap.Config.ARGB_8888)
        b.eraseColor(Color.rgb(42,43,48))
        view.draw(Canvas(b))
        val dir=File(c.filesDir,"widget-visual").apply{mkdirs()}
        File(dir,"$profile-$kind.png").outputStream().use{check(b.compress(Bitmap.CompressFormat.PNG,100,it))}
    }
}
