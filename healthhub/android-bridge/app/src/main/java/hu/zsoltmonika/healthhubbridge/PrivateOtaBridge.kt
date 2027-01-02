package hu.zsoltmonika.healthhubbridge

import android.app.AlertDialog
import android.content.Context
import android.content.pm.PackageManager
import android.net.Uri
import android.os.Build
import android.os.SystemClock
import android.util.Base64
import android.webkit.WebView
import android.widget.Toast
import androidx.core.content.FileProvider
import androidx.lifecycle.Lifecycle
import kotlinx.coroutines.*
import org.json.JSONObject
import org.json.JSONTokener
import java.io.File
import java.net.HttpURLConnection
import java.net.URL
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.UUID

/** Explicit native consent, no JS interface or reusable web/widget credential. */
internal class PrivateOtaBridge(private val activity: Sh9WebActivity) {
    companion object {
        const val PAGE = "https://zsoltandmonika-cloud.github.io/berlet-app/sh9/connect-one/private-ota.html"
        const val EXTRA_OPEN = "sho_private_ota_open_v1"
        private const val DOWNLOAD = "https://sho-connect-one.duckdns.org/connect-one/v1/private-ota-download"
        private const val ORIGIN = "https://zsoltandmonika-cloud.github.io"
        private const val SIGNER = "1045e5cc520eded12ebdec76eaf946cda0888f8cbccc7a2cdfc62a6aec92eb1e"
        private const val MAX = 120L * 1024L * 1024L
        private val secret = Regex("^[A-Za-z0-9_-]{43}$")
        private val digest = Regex("^[a-f0-9]{64}$")
        private val version = Regex("^[0-9]+\\.[0-9]+\\.[0-9]+$")
        private fun sha(bytes: ByteArray) = MessageDigest.getInstance("SHA-256").digest(bytes).joinToString("") { "%02x".format(it.toInt() and 255) }
        internal data class Release(val ticket: String, val name: String, val code: Int, val hash: String, val size: Long)
        internal fun parse(raw: JSONObject, installed: Int, app: String): Release? = runCatching {
            val t=raw.getString("ticket"); val v=raw.getString("version"); val code=raw.getInt("versionCode")
            val hash=raw.getString("sha256"); val size=raw.getLong("size")
            require(raw.getString("applicationId")==app && secret.matches(t) && version.matches(v) &&
                code>installed && digest.matches(hash) && size in 10000L..MAX)
            require(raw.get("versionCode") is Int && (raw.get("size") is Int || raw.get("size") is Long))
            Release(t,v,code,hash,size)
        }.getOrNull()
    }

    private data class Offer(val id: String,val profile: String,val proof: String,val created: Long,val generation: Long)
    private var offer: Offer? = null
    private var generation = 0L
    private var busy = false
    private var dialog: AlertDialog? = null
    private val scope = CoroutineScope(SupervisorJob()+Dispatchers.Main.immediate)
    private fun toast(text:String) { if (!activity.isFinishing && !activity.isDestroyed) Toast.makeText(activity,text,Toast.LENGTH_LONG).show() }
    private fun current(view: WebView, o: Offer): Boolean =
        view.url==PAGE && generation==o.generation && ConnectOneNativeRefresh.owner(activity)==o.profile &&
        !activity.isFinishing && !activity.isDestroyed && activity.lifecycle.currentState.isAtLeast(Lifecycle.State.RESUMED)

    fun pageStarted() { generation++;offer=null;dialog?.dismiss();dialog=null }
    fun close() { pageStarted();scope.cancel() }

    fun intercept(view:WebView, uri:Uri, main:Boolean, gesture:Boolean):Boolean {
        if(uri.scheme!="healthhubconnect" || uri.host !in setOf("private-ota-start","private-ota-ready")) return false
        // Every matching custom URI is consumed, including hostile subframes.
        if(!main || view.url!=PAGE || uri.port!=-1 || uri.userInfo!=null || uri.fragment!=null ||
            !uri.path.isNullOrEmpty()) return true
        if(uri.host=="private-ota-start"){
            if(!gesture || uri.query!=null || busy || dialog!=null)return true
            val p=ConnectOneNativeRefresh.owner(activity)?:return true
            if(!OtaUpdateManager.unknownSourcesAllowed(activity)){
                toast("A HH One OTA-telepítési engedélye szükséges.")
                return true
            }
            val proof=Base64.encodeToString(ByteArray(32).also{SecureRandom().nextBytes(it)},Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
            val o=Offer(UUID.randomUUID().toString(),p,proof,SystemClock.elapsedRealtime(),generation)
            if(!current(view,o))return true
            offer=o
            val data=JSONObject().put("request",o.id).put("profile",p).put("proofHash",sha(proof.toByteArray(Charsets.UTF_8))).put("installedCode",BuildConfig.VERSION_CODE)
            view.evaluateJavascript("(()=>{if(location.href!=="+JSONObject.quote(PAGE)+")return;window.dispatchEvent(new CustomEvent('sho-private-ota-offer',{detail:"+data+"}));})()",null)
            return true
        }
        val o=offer?:return true
        val id=uri.getQueryParameter("request")
        if(uri.queryParameterNames!=setOf("request") || uri.getQueryParameters("request").size!=1 ||
            id!=o.id || !current(view,o) || SystemClock.elapsedRealtime()-o.created !in 0L..90000L || busy || dialog!=null) return true
        offer=null
        // The ticket stays out of URLs and Intents. The document may read only
        // its own one-time ticket; the matching proof remains native-only.
        view.evaluateJavascript("(()=>{if(location.href!=="+JSONObject.quote(PAGE)+")return null;const f=window.__shoPrivateOtaTakeResult;return typeof f==='function'?f("+JSONObject.quote(o.id)+"):null;})()"){ result ->
            if(!current(view,o)||busy||dialog!=null)return@evaluateJavascript
            val raw=runCatching{JSONTokener(result?:"null").nextValue() as? String}.getOrNull()
            val release=raw?.takeIf{it.length<=4096}?.let{runCatching{parse(JSONObject(it),BuildConfig.VERSION_CODE,activity.packageName)}.getOrNull()}
            if(release==null){toast("Nincs jóváhagyott privát frissítés.");return@evaluateJavascript}
            dialog=AlertDialog.Builder(activity).setTitle("HH One · Privát frissítés")
                .setMessage("Ellenőrzött jelölt: v"+release.name+" (#"+release.code+"). Letöltés és Android-telepítési jóváhagyás?")
                .setNegativeButton("Mégse",null)
                .setPositiveButton("Ellenőrzés és letöltés"){_,_->download(view,o,release)}
                .create().also { d->d.setOnDismissListener{if(dialog===d)dialog=null};d.show() }
        }
        return true
    }

    private fun download(view:WebView,o:Offer,r:Release){
        if(busy||!current(view,o)||!OtaUpdateManager.unknownSourcesAllowed(activity))return
        busy=true
        scope.launch {
            var staged:File?=null
            try {
                withContext(Dispatchers.IO){ staged=fetch(activity,o,r) }
                if(!current(view,o)||!OtaUpdateManager.unknownSourcesAllowed(activity))return@launch
                val uri=FileProvider.getUriForFile(activity,activity.packageName+".ota",staged!!)
                OtaUpdateManager.openSystemInstaller(activity,uri)
                staged=null // the installer still needs this private content URI
            } catch(_:CancellationException){throw CancellationException()}
              catch(_:Exception){toast("A privát frissítés ellenőrzése sikertelen. Új próbához kérj új jogosultságot.")}
            finally{staged?.delete();busy=false}
        }
    }

    private fun fetch(context:Context,o:Offer,r:Release):File {
        require(Build.VERSION.SDK_INT>=28 && ConnectOneNativeRefresh.owner(context)==o.profile)
        val folder=File(context.cacheDir,"ota").apply{mkdirs()}
        // Clean old private candidates only, never the existing public OTA cache.
        folder.listFiles()?.filter{it.name.startsWith("hh-private-")&&it.isFile&&System.currentTimeMillis()-it.lastModified()>3600000L}?.forEach{it.delete()}
        val tmp=File.createTempFile("hh-private-",".apk",folder)
        val conn=URL(DOWNLOAD).openConnection() as HttpURLConnection
        var success=false
        try{
            conn.instanceFollowRedirects=false;conn.connectTimeout=10000;conn.readTimeout=45000
            conn.requestMethod="POST";conn.doOutput=true;conn.useCaches=false
            conn.setRequestProperty("Origin",ORIGIN);conn.setRequestProperty("Content-Type","application/json")
            conn.setRequestProperty("Accept","application/vnd.android.package-archive")
            val body=JSONObject().put("ticket",r.ticket).put("proof",o.proof).put("profile",o.profile).put("sha256",r.hash).put("versionCode",r.code).toString().toByteArray(Charsets.UTF_8)
            conn.setFixedLengthStreamingMode(body.size);conn.outputStream.use{it.write(body)}
            require(conn.responseCode==200 && conn.contentLengthLong==r.size && conn.contentType?.substringBefore(';')=="application/vnd.android.package-archive")
            val digest=MessageDigest.getInstance("SHA-256");var total=0L
            conn.inputStream.use{input->tmp.outputStream().use{output->
                val buffer=ByteArray(65536)
                while(true){val n=input.read(buffer);if(n<0)break;total+=n;require(total<=r.size&&total<=MAX);digest.update(buffer,0,n);output.write(buffer,0,n)}
            }}
            require(total==r.size && digest.digest().joinToString(""){"%02x".format(it.toInt() and 255)}==r.hash)
            @Suppress("DEPRECATION")
            val candidate=context.packageManager.getPackageArchiveInfo(tmp.absolutePath,PackageManager.GET_SIGNING_CERTIFICATES)?:error("archive")
            @Suppress("DEPRECATION")
            val installed=context.packageManager.getPackageInfo(context.packageName,PackageManager.GET_SIGNING_CERTIFICATES)
            fun verified(info:android.content.pm.PackageInfo):Boolean {
                val certs=info.signingInfo?.apkContentsSigners?:return false
                return certs.size==1&&sha(certs[0].toByteArray())==SIGNER
            }
            require(candidate.packageName==context.packageName&&candidate.longVersionCode==r.code.toLong()&&candidate.versionName==r.name&&verified(candidate)&&verified(installed))
            require(ConnectOneNativeRefresh.owner(context)==o.profile)
            success=true;return tmp
        }finally{conn.disconnect();if(!success)tmp.delete()}
    }
}
