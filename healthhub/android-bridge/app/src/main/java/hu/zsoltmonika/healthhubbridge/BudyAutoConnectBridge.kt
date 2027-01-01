package hu.zsoltmonika.healthhubbridge

import android.Manifest
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.webkit.WebView
import kotlinx.coroutines.*
import org.json.JSONObject
import org.json.JSONTokener
import java.util.function.Consumer

/** One explicit web tap; only the correlation ID crosses the Android intent.
 * The authenticated native document and native-only proof complete enrollment.
 * No general-purpose JavaScript interface, no grant in a URL or Intent.
 */
internal class BudyAutoConnectBridge(
    private val activity:Sh9WebActivity,
    private val requestPermission:()->Unit
){
    companion object {
        const val PAGE="https://zsoltandmonika-cloud.github.io/berlet-app/sh9/connect-one/budy-autoconnect.html"
        const val EXTRA_REQUEST="sho_budy_autoconnect_request_v1"
        private const val LIVE_PATH="/berlet-app/sh9/connect-one/live.html"
        private const val ORIGIN="zsoltandmonika-cloud.github.io"
        private val idPattern=Regex("^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$")
        private val codePattern=Regex("^[A-Za-z0-9_-]{43}$")
        fun validId(id:String?)=id!=null&&idPattern.matches(id)
        fun requestId(raw:String?,host:String):String?{
            if(host !in setOf("budy-autoconnect","budy-auto-ready"))return null
            val prefix="healthhubconnect://"+host+"?request="
            if(raw==null||!raw.startsWith(prefix))return null
            return raw.removePrefix(prefix).takeIf{validId(it)}
        }
        private fun livePage(raw:String?):Boolean{
            val u=raw?.let{Uri.parse(it)}?:return false
            return u.scheme=="https"&&u.host==ORIGIN&&u.port==-1&&u.userInfo==null&&u.path==LIVE_PATH
        }
    }
    private class Pending(val id:String,val profile:String,val created:Long){
        var started=false
    }
    private class Active(val pending:Pending,val native:BudyNativeLease.AutoOffer,val token:String)
    private var pending:Pending?=null
    private var active:Active?=null
    private var permissionInFlight=false
    private var fetching=false
    private var busy=false
    private val scope=CoroutineScope(SupervisorJob()+Dispatchers.Main.immediate)

    fun arm(id:String?):Boolean{
        if(!BuildConfig.SHO_BUDY_ENABLED||!validId(id))return false
        val owner=ConnectOneNativeRefresh.owner(activity)?:return false
        // Do not replace a currently running enrollment or permission request.
        if(busy||permissionInFlight||fetching||pending?.id==id)return false
        reset()
        pending=Pending(id!!,owner,SystemClock.elapsedRealtime())
        return true
    }
    private fun reset(){pending=null;active=null}
    fun close(){reset();scope.cancel()}
    fun pageStarted(url:String){
        val p=pending
        if(url==PAGE&&p!=null&&!p.started){p.started=true;return}
        reset()
    }
    private fun current(view:WebView,p:Pending):Boolean =
        pending===p&&p.started&&view.url==PAGE&&ConnectOneNativeRefresh.owner(activity)==p.profile&&
            !activity.isFinishing&&!activity.isDestroyed&&SystemClock.elapsedRealtime()-p.created in 0L..115000L
    private fun publish(view:WebView,event:String,data:JSONObject,global:String?=null){
        val prefix=if(global==null)"" else "window."+global+"="+data+";"
        view.evaluateJavascript("(()=>{if(location.href!=="+JSONObject.quote(PAGE)+")return;"+prefix+
            "window.dispatchEvent(new CustomEvent("+JSONObject.quote(event)+",{detail:"+data+"}));})()",null)
    }
    private fun fail(view:WebView,p:Pending,reason:String){
        if(pending!==p)return
        if(view.url==PAGE&&!activity.isDestroyed){
            publish(view,"sho-budy-auto-error",JSONObject().put("requestId",p.id).put("reason",reason),"__shoBudyAutoFailure")
        }
        reset()
    }
    fun pageFinished(view:WebView,url:String){
        if(!BuildConfig.SHO_BUDY_ENABLED||view.url!=url)return
        if(livePage(url)){
            view.evaluateJavascript("(()=>{if(location.origin==='https://"+ORIGIN+"'&&location.pathname==='"+LIVE_PATH+"')window.__shoBudyAutoNative=true;})()",null)
            return
        }
        if(url!=PAGE)return
        val p=pending?:return
        if(!current(view,p)||busy||fetching||permissionInFlight||active!=null)return
        if(Build.VERSION.SDK_INT>=33&&activity.checkSelfPermission(Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED){
            permissionInFlight=true
            runCatching{requestPermission()}.onFailure{permissionInFlight=false;fail(view,p,"permission_denied")}
            return
        }
        obtainToken(view,p)
    }
    fun permissionResult(view:WebView,granted:Boolean){
        if(!permissionInFlight)return
        permissionInFlight=false
        val p=pending?:return
        if(!current(view,p)){reset();return}
        if(!granted){fail(view,p,"permission_denied");return}
        obtainToken(view,p)
    }
    private fun obtainToken(view:WebView,p:Pending){
        if(!current(view,p)||fetching||busy||active!=null)return
        fetching=true
        val callback=Consumer<String?>{token->
            activity.runOnUiThread{
                fetching=false
                if(!current(view,p))return@runOnUiThread
                if(token.isNullOrEmpty()){fail(view,p,"firebase_unavailable");return@runOnUiThread}
                val native=runCatching{BudyNativeLease.autoOffer(activity.applicationContext,token)}.getOrNull()
                if(native==null||native.profile!=p.profile){fail(view,p,"profile_unavailable");return@runOnUiThread}
                active=Active(p,native,token)
                val data=JSONObject().put("requestId",p.id).put("profile",p.profile)
                    .put("keyHash",native.keyHash).put("proofHash",native.proofHash)
                    .put("existingKeyHash",native.existingKeyHash?:JSONObject.NULL)
                publish(view,"sho-budy-auto-offer",data,"__shoBudyAutoOffer")
            }
        }
        // Firebase dependency is present only in the approved Budy build flavor.
        runCatching{
            Class.forName("hu.zsoltmonika.healthhubbridge.BudyFirebaseAutoConnector")
                .getMethod("requestToken",Context::class.java,Consumer::class.java)
                .invoke(null,activity.applicationContext,callback)
        }.onFailure{fetching=false;fail(view,p,"firebase_unavailable")}
    }
    fun intercept(view:WebView,uri:Uri,main:Boolean,gesture:Boolean):Boolean{
        if(uri.scheme!="healthhubconnect"||uri.host !in setOf("budy-autoconnect","budy-auto-ready"))return false
        // Consume hostile subframes and malformed custom routes as well.
        if(!main||!BuildConfig.SHO_BUDY_ENABLED)return true
        if(uri.host=="budy-autoconnect"){
            val id=requestId(uri.toString(),"budy-autoconnect")
            if(gesture&&livePage(view.url)&&arm(id))view.loadUrl(PAGE)
            return true
        }
        val a=active?:return true
        val id=requestId(uri.toString(),"budy-auto-ready")
        if(id!=a.pending.id||!current(view,a.pending)||busy)return true
        active=null;busy=true
        view.evaluateJavascript("(()=>{if(location.href!=="+JSONObject.quote(PAGE)+")return null;const f=window.__shoBudyAutoTake;return typeof f==='function'?f("+JSONObject.quote(a.pending.id)+"):null;})()"){ raw->
            if(!current(view,a.pending)){busy=false;return@evaluateJavascript}
            val value=runCatching{
                val str=JSONTokener(raw?:"null").nextValue() as? String?:error("claim")
                require(str.length<=1024);JSONObject(str)
            }.getOrNull()
            val state=value?.opt("state")
            val fields=value?.keys()?.asSequence()?.toSet()
            val code=value?.opt("code") as? String
            val paired=state=="paired"&&fields==setOf("state")
            val grant=state=="grant"&&fields==setOf("state","code","expiresIn")&&code!=null&&codePattern.matches(code)&&value?.opt("expiresIn")==120
            if(!paired&&!grant){busy=false;fail(view,a.pending,"claim_invalid");return@evaluateJavascript}
            scope.launch{
                try{
                    val connected=withContext(Dispatchers.IO){
                        runCatching{
                            if(paired)BudyNativeLease.confirmAutoExisting(activity.applicationContext,a.native,a.token)
                            else BudyNativeLease.pairAuto(activity.applicationContext,a.native,code!!,a.token)
                        }.getOrDefault(false)
                    }
                    if(current(view,a.pending)){
                        publish(view,"sho-budy-auto-result",JSONObject().put("requestId",a.pending.id).put("connected",connected))
                        reset()
                    }
                }finally{busy=false}
            }
        }
        return true
    }
}
