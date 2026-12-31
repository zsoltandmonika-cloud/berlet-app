package hu.zsoltmonika.healthhubbridge

import android.content.Context
import android.graphics.Bitmap
import android.graphics.BitmapFactory
import org.json.JSONObject

/** Bundled decorative marks. No sender trust claim, no network, no mailbox lookup. */
internal object ConnectOneWidgetBrands {
    private const val ROOT="co-widget-brands"
    private val keyPattern=Regex("^[a-z0-9][a-z0-9_-]{0,63}$")
    private var registry:JSONObject?=null
    private var loaded=false
    private val cache=android.util.LruCache<String,Bitmap>(24)
    @Synchronized fun bitmap(c:Context,domain:String?,hint:String?):Bitmap? {
        if(domain==null)return null
        if(!loaded){
            loaded=true
            registry=runCatching{
                c.assets.open("$ROOT/manifest.json").bufferedReader().use{JSONObject(it.readText())}
                    .also{require(it.getInt("version")==1)}
            }.getOrNull()
        }
        val manifest=registry?:return null
        val key=if(hint=="adopraxis"&&domain=="menedzserpraxis.hu"&&manifest.optString("hint")=="adopraxis")
            "adopraxis" else manifest.optJSONObject("domains")?.optString(domain).orEmpty()
        if(!keyPattern.matches(key))return null
        cache.get(key)?.let{return it}
        return runCatching{
            c.assets.open("$ROOT/$key.png").use{BitmapFactory.decodeStream(it)}
                ?.takeIf{it.width==96&&it.height==96}
                ?.also{cache.put(key,it)}
        }.getOrNull()
    }
}
