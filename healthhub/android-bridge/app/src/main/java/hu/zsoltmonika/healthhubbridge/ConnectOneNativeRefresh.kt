package hu.zsoltmonika.healthhubbridge

import android.appwidget.AppWidgetManager
import android.content.ComponentName
import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import androidx.work.*
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import java.util.concurrent.TimeUnit
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

internal object ConnectOneNativeRefresh {
    private val refreshLock = java.util.concurrent.locks.ReentrantLock()
    private const val KEY_ALIAS = "co_widget_device_v1"
    private const val PERIOD = "co_widget_periodic_v1"
    private const val ONCE = "co_widget_refresh_v1"
    private const val ENDPOINT = "https://sho-connect-one.duckdns.org/connect-one/v1/connections"
    private const val CALENDAR_LABELS_ENDPOINT = "https://vhsrupphzcjkdrusonzh.supabase.co/functions/v1/sho-connect-one-calendar-labels-v1"
    private fun storage(c:Context) = c.getSharedPreferences("co_widget_native_lease_v1",Context.MODE_PRIVATE)
    fun owner(c:Context):String? = when(c.getSharedPreferences(SyncScheduler.PREFS,Context.MODE_PRIVATE).getString("device_owner_profile",null)){
        "zsolt" -> "z"; "monika" -> "m"; else -> null
    }
    private fun key():SecretKey {
        val ks=KeyStore.getInstance("AndroidKeyStore").apply { load(null) }
        return (ks.getKey(KEY_ALIAS,null) as? SecretKey) ?: KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").run {
            init(KeyGenParameterSpec.Builder(KEY_ALIAS,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build())
            generateKey()
        }
    }
    private fun encrypt(secret:String,profile:String):String {
        val cipher=Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.ENCRYPT_MODE,key());cipher.updateAAD(profile.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(cipher.iv+cipher.doFinal(secret.toByteArray(Charsets.UTF_8)),Base64.NO_WRAP)
    }
    private fun decrypt(blob:String,profile:String):String {
        val raw=Base64.decode(blob,Base64.NO_WRAP);require(raw.size>28)
        val cipher=Cipher.getInstance("AES/GCM/NoPadding")
        cipher.init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,raw.copyOfRange(0,12)));cipher.updateAAD(profile.toByteArray(Charsets.UTF_8))
        return cipher.doFinal(raw.copyOfRange(12,raw.size)).toString(Charsets.UTF_8).also { require(Regex("^[A-Za-z0-9_-]{43}$").matches(it)) }
    }
    internal data class PairingOffer(val ticket:String,val profile:String,val keyHash:String)
    private data class PendingPair(val offer:PairingOffer,val secret:String,val expiresAt:Long)
    private var pendingPair:PendingPair?=null
    private fun randomSecret():String = Base64.encodeToString(ByteArray(32).also { SecureRandom().nextBytes(it) }, Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
    private fun hash(secret:String):String = MessageDigest.getInstance("SHA-256").digest(secret.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it.toInt() and 255) }
    @Synchronized fun preparePairing(c:Context):PairingOffer? {
        val profile=owner(c)?:return null
        val secret=randomSecret()
        val offer=PairingOffer(randomSecret(),profile,hash(secret))
        pendingPair=PendingPair(offer,secret,android.os.SystemClock.elapsedRealtime()+10*60_000L)
        return offer
    }
    @Synchronized fun pairingOffer(c:Context,ticket:String?):PairingOffer? {
        val pending=pendingPair?:return null
        if(pending.expiresAt<=android.os.SystemClock.elapsedRealtime()||owner(c)!=pending.offer.profile){pendingPair=null;return null}
        return pending.offer.takeIf { it.ticket==ticket }
    }
    @Synchronized fun finishPairing(c:Context,ticket:String):Boolean {
        val offer=pairingOffer(c,ticket)?:return false
        val pending=pendingPair?:return false
        // The existing lease is not changed before authenticated web approval.
        val stored=runCatching { storage(c).edit().putString("profile",offer.profile).putString("sealed",encrypt(pending.secret,offer.profile)).commit() }.getOrDefault(false)
        if(!stored)return false
        pendingPair=null
        lockAll(c)
        schedule(c,afterPairing=true)
        return true
    }
    @Synchronized fun newPairingCode(c:Context):String? = runCatching {
        pendingPair=null
        val profile=owner(c)?:return null
        val bytes=ByteArray(32).also { SecureRandom().nextBytes(it) }
        val secret=Base64.encodeToString(bytes,Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
        require(storage(c).edit().putString("profile",profile).putString("sealed",encrypt(secret,profile)).commit())
        lockAll(c)
        MessageDigest.getInstance("SHA-256").digest(secret.toByteArray(Charsets.UTF_8)).joinToString("") { "%02x".format(it.toInt() and 255) }
    }.getOrNull()
    private fun lease(c:Context):Pair<String,String>? = runCatching {
        val profile=owner(c)?:return null
        if(storage(c).getString("profile",null)!=profile)return null
        val sealed=storage(c).getString("sealed",null)?:return null
        profile to decrypt(sealed,profile)
    }.getOrNull()
    @Synchronized fun clear(c:Context){
        pendingPair=null
        storage(c).edit().clear().commit()
        lockAll(c)
        WorkManager.getInstance(c).cancelUniqueWork(PERIOD)
        WorkManager.getInstance(c).cancelUniqueWork(ONCE)
    }
    fun lockAll(c:Context){
        val m=AppWidgetManager.getInstance(c)
        m.getAppWidgetIds(ComponentName(c,ConnectOneWidgetProvider::class.java)).forEach { ConnectOneWidgetProvider.render(c,m,it) }
    }
    fun schedule(c:Context,afterPairing:Boolean=false){
        val work=WorkManager.getInstance(c)
        // Run even while offline so old launcher rows are cleared before attempting a fetch.
        work.enqueueUniquePeriodicWork(PERIOD,ExistingPeriodicWorkPolicy.KEEP,
            PeriodicWorkRequestBuilder<ConnectOneRefreshWorker>(15,TimeUnit.MINUTES).build())
        work.enqueueUniqueWork(ONCE,if(afterPairing) ExistingWorkPolicy.APPEND_OR_REPLACE else ExistingWorkPolicy.KEEP,OneTimeWorkRequestBuilder<ConnectOneRefreshWorker>().build())
    }
    fun scheduleAfterSettings(c:Context){
        val work=WorkManager.getInstance(c)
        work.enqueueUniquePeriodicWork(PERIOD,ExistingPeriodicWorkPolicy.KEEP,
            PeriodicWorkRequestBuilder<ConnectOneRefreshWorker>(15,TimeUnit.MINUTES).build())
        work.enqueueUniqueWork(ONCE,ExistingWorkPolicy.REPLACE,OneTimeWorkRequestBuilder<ConnectOneRefreshWorker>().build())
    }
    fun stopIfEmpty(c:Context){
        val m=AppWidgetManager.getInstance(c)
        if(m.getAppWidgetIds(ComponentName(c,ConnectOneWidgetProvider::class.java)).isEmpty())clear(c)
    }
    private fun request(cfg:ConnectOnePilotConfig,profile:String,options:PremiumWidgetOptions,v2:Boolean=true):JSONObject {
        val request=JSONObject().put("type",listOf("mail","month","agenda","combined")[cfg.type])
            .put("connectionIds",JSONObject.NULL).put("maxRows",cfg.rows).put("days",cfg.days)
            .put("firstDay",if(cfg.monday)"mon" else "sun").put("unreadOnly",cfg.unreadOnly).put("showTitles",cfg.titles)
        if(v2){
            request.put("version",2).put("showDetails",cfg.titles&&options.details).put("showPreview",cfg.titles&&options.details&&options.preview)
            if(cfg.type==1)options.month?.let{month->request.put("monthDate",month.toString());options.selected?.let{request.put("selectedDate",it.toString())}}
            if(cfg.type==0)options.account?.let{request.put("connectionIds",org.json.JSONArray().put(it))}
        }
        return JSONObject().put("profile",profile).put("nativeWidgetRequest",request)
    }
    private fun fetch(cfg:ConnectOnePilotConfig,profile:String,secret:String,options:PremiumWidgetOptions,v2:Boolean=true):ConnectOneLiveSnapshot? {
        val conn=(URL(ENDPOINT).openConnection() as HttpURLConnection).apply {
            instanceFollowRedirects=false;connectTimeout=10_000;readTimeout=45_000
            requestMethod="POST";doOutput=true
            setRequestProperty("Authorization","Bearer "+secret)
            setRequestProperty("Origin","https://zsoltandmonika-cloud.github.io")
            setRequestProperty("Content-Type","application/json")
            setRequestProperty("Accept","application/json")
        }
        try {
            conn.outputStream.use { it.write(request(cfg,profile,options,v2).toString().toByteArray(Charsets.UTF_8)) }
            val status=conn.responseCode
            if(v2&&status==400&&options.account==null&&options.month==null){
                // Old server accepts only V1. Never downgrade an authorization failure.
                val error=conn.errorStream?.bufferedReader()?.use{it.readText().take(2048)}
                if(runCatching{JSONObject(error?:"{}").optString("error")}.getOrNull() in setOf("invalid_widget_request","invalid_body"))
                    return fetch(cfg,profile,secret,options,false)
            }
            if(status!=200)return null
            val data=conn.inputStream.use { input ->
                val out=java.io.ByteArrayOutputStream();val buffer=ByteArray(4096)
                while(true){val n=input.read(buffer);if(n<0)break;if(out.size()+n>70_000)return null;out.write(buffer,0,n)}
                out.toString("UTF-8")
            }
            val raw=JSONObject(data).getJSONObject("widget").toString()
            val parsed=ConnectOneLiveSnapshot.parse(raw,profile,listOf("mail","month","agenda","combined")[cfg.type],cfg.titles,System.currentTimeMillis(),options.details,options.preview)?:return null
            if(parsed.version<2||cfg.type==0)return parsed
            conn.disconnect()
            // Device-secret-authenticated metadata only; never fetch original event content here.
            val labels=runCatching{fetchCalendarLabels(profile,secret,cfg.titles,options.details)}.getOrDefault(emptyList())
            return parsed.withCalendarLabels(labels)
        } finally { conn.disconnect() }
    }
    private fun fetchCalendarLabels(profile:String,secret:String,showTitles:Boolean,showDetails:Boolean):List<ConnectOneCalendarLabel>{
        val conn=(URL(CALENDAR_LABELS_ENDPOINT).openConnection() as HttpURLConnection).apply{
            instanceFollowRedirects=false;connectTimeout=5_000;readTimeout=8_000
            requestMethod="POST";doOutput=true
            setRequestProperty("Authorization","Bearer "+secret)
            setRequestProperty("Content-Type","application/json")
            setRequestProperty("Accept","application/json")
        }
        try{
            val body=JSONObject().put("profile",profile).put("showTitles",showTitles).put("showDetails",showDetails)
            conn.outputStream.use{it.write(body.toString().toByteArray(Charsets.UTF_8))}
            if(conn.responseCode!=200)return emptyList()
            val raw=conn.inputStream.use{input->
                val out=java.io.ByteArrayOutputStream();val buffer=ByteArray(4096)
                while(true){val n=input.read(buffer);if(n<0)break;if(out.size()+n>1_048_576)return emptyList();out.write(buffer,0,n)}
                out.toString("UTF-8")
            }
            return ConnectOneLiveSnapshot.parseCalendarLabels(raw,profile)?:emptyList()
        }finally{conn.disconnect()}
    }
    fun refresh(c:Context){
        // Serialize queued refreshes instead of silently dropping a saved mode change.
        refreshLock.lock()
        try {
        val manager=AppWidgetManager.getInstance(c)
        val ids=manager.getAppWidgetIds(ComponentName(c,ConnectOneWidgetProvider::class.java))
        val currentLease=lease(c)
        if(currentLease==null){lockAll(c);return}
        val (profile,secret)=currentLease
        // Clear all existing rows first, including widgets beyond the per-run cap.
        lockAll(c)
        PremiumWidgetAvatar.refresh(c,profile)
        val configs=c.getSharedPreferences("connect_one_widget_pilot_v1",Context.MODE_PRIVATE)
        val snapshots=mutableMapOf<String,ConnectOneLiveSnapshot?>()
        ids.take(12).forEach { id ->
            val cfg=ConnectOnePilotConfig.decode(configs.getString("widget:$id",null))
            if(cfg==null){ConnectOneWidgetProvider.render(c,manager,id);return@forEach}
            // Clear prior rows before networking; a failed refresh must not present them as live.
            ConnectOneWidgetProvider.render(c,manager,id)
            val options=PremiumWidgetOptions.read(c,id,profile)
            val requestKey=request(cfg,profile,options).toString()
            val snap=if(snapshots.containsKey(requestKey)) snapshots[requestKey] else runCatching { fetch(cfg,profile,secret,options) }.getOrNull().also { snapshots[requestKey]=it }
            if(lease(c)==currentLease && owner(c)==profile && configs.getString("widget:$id",null)==cfg.encode() && PremiumWidgetOptions.read(c,id,profile)==options)
                ConnectOneWidgetProvider.render(c,manager,id,profile,snap)
        }
        ids.drop(12).forEach { ConnectOneWidgetProvider.render(c,manager,it) }
        } finally { refreshLock.unlock() }
    }
}
class ConnectOneRefreshWorker(context:Context,params:WorkerParameters):Worker(context,params) {
    override fun doWork():Result {
        return try { ConnectOneNativeRefresh.refresh(applicationContext);Result.success() }
        catch(_:Exception){ ConnectOneNativeRefresh.lockAll(applicationContext);Result.failure() }
    }
}
