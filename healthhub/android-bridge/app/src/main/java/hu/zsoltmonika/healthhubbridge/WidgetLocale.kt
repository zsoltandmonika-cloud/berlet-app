package hu.zsoltmonika.healthhubbridge

import android.content.Context
import java.util.Locale

internal object WidgetLocale {
    private fun prefs(c:Context)=c.getSharedPreferences("co_widget_locale_v1",Context.MODE_PRIVATE)
    fun locale(c:Context):Locale {
        val p=ConnectOneNativeRefresh.owner(c)
        return when(p?.let{prefs(c).getString(it,null)}){"hu"->Locale.forLanguageTag("hu-HU");"en"->Locale.UK;else->Locale.forLanguageTag("hu-HU")}
    }
    fun text(c:Context,hu:String,en:String)=if(locale(c).language=="hu")hu else en
    fun sync(c:Context,profile:String,language:String){
        if(profile!=ConnectOneNativeRefresh.owner(c)||language !in setOf("hu","en"))return
        if(prefs(c).getString(profile,null)==language)return
        if(prefs(c).edit().putString(profile,language).commit())ConnectOneNativeRefresh.schedule(c,afterPairing=true)
    }
}
