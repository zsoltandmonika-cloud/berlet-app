package hu.zsoltmonika.healthhubbridge

import android.content.Context
import java.time.LocalDate
import java.time.ZoneId
import java.util.UUID

// Appearance and filters only. Scope by device owner; never save message/event content.
internal data class PremiumWidgetOptions(
    val details:Boolean=false,val preview:Boolean=false,val month:LocalDate?=null,
    val selected:LocalDate?=null,val account:String?=null
) {
    companion object {
        private fun storage(c:Context)=c.getSharedPreferences("co_premium_options_v2",Context.MODE_PRIVATE)
        fun today():LocalDate=LocalDate.now(ZoneId.of("Europe/Budapest"))
        private fun key(id:Int,profile:String)="widget:$id:$profile:"
        fun read(c:Context,id:Int,profile:String):PremiumWidgetOptions {
            require(profile in setOf("m","z"))
            val p=storage(c);val k=key(id,profile)
            val m=runCatching{LocalDate.parse(p.getString(k+"month",null))}.getOrNull()?.takeIf{it.dayOfMonth==1&&kotlin.math.abs(it.toEpochDay()-today().toEpochDay())<=365}
            val d=runCatching{LocalDate.parse(p.getString(k+"day",null))}.getOrNull()?.takeIf{m!=null&&it.withDayOfMonth(1)==m}
            val a=p.getString(k+"account",null)?.takeIf{runCatching{UUID.fromString(it).toString().equals(it,true)}.getOrDefault(false)}
            return PremiumWidgetOptions(p.getBoolean(k+"details",false),p.getBoolean(k+"preview",false),m,d,a)
        }
        fun save(c:Context,id:Int,profile:String,o:PremiumWidgetOptions):Boolean {
            if(profile !in setOf("m","z"))return false
            val k=key(id,profile)
            return storage(c).edit().putBoolean(k+"details",o.details).putBoolean(k+"preview",o.details&&o.preview)
                .putString(k+"month",o.month?.toString()).putString(k+"day",o.selected?.toString()).putString(k+"account",o.account).commit()
        }
        fun saveVerified(c:Context,id:Int,profile:String,o:PremiumWidgetOptions):Boolean {
            val expected=o.copy(preview=o.details&&o.preview)
            return save(c,id,profile,expected) && runCatching { read(c,id,profile)==expected }.getOrDefault(false)
        }
        fun remove(c:Context,id:Int){
            val p=storage(c);val e=p.edit();p.all.keys.filter{it.startsWith("widget:$id:")}.forEach{e.remove(it)};e.apply()
        }
    }
}
