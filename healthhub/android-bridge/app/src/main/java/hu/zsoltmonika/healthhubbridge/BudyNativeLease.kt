package hu.zsoltmonika.healthhubbridge

import android.content.Context
import android.security.keystore.KeyGenParameterSpec
import android.security.keystore.KeyProperties
import android.util.Base64
import org.json.JSONObject
import java.net.URL
import javax.net.ssl.HttpsURLConnection
import java.security.KeyStore
import java.security.MessageDigest
import java.security.SecureRandom
import javax.crypto.Cipher
import javax.crypto.KeyGenerator
import javax.crypto.SecretKey
import javax.crypto.spec.GCMParameterSpec

/** Dedicated notification-only credential. Never reuse the read-only widget lease. */
internal object BudyNativeLease {
    private const val ALIAS="sho_budy_mail_native_v1"
    private const val ROOT="https://sho-connect-one.duckdns.org/connect-one/v1/"
    private val secretPattern=Regex("^[A-Za-z0-9_-]{43}$")
    private fun prefs(c:Context)=c.getSharedPreferences(ALIAS,Context.MODE_PRIVATE)
    private fun key():SecretKey{
        val ks=KeyStore.getInstance("AndroidKeyStore").apply{load(null)}
        return (ks.getKey(ALIAS,null) as? SecretKey)?:KeyGenerator.getInstance(KeyProperties.KEY_ALGORITHM_AES,"AndroidKeyStore").run{
            init(KeyGenParameterSpec.Builder(ALIAS,KeyProperties.PURPOSE_ENCRYPT or KeyProperties.PURPOSE_DECRYPT)
                .setBlockModes(KeyProperties.BLOCK_MODE_GCM).setEncryptionPaddings(KeyProperties.ENCRYPTION_PADDING_NONE).build());generateKey()
        }
    }
    private fun seal(profile:String,value:String):String{
        val c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.ENCRYPT_MODE,key());c.updateAAD(profile.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(c.iv+c.doFinal(value.toByteArray(Charsets.UTF_8)),Base64.NO_WRAP)
    }
    private fun open(profile:String,value:String):String{
        val raw=Base64.decode(value,Base64.NO_WRAP);require(raw.size>28)
        val c=Cipher.getInstance("AES/GCM/NoPadding");c.init(Cipher.DECRYPT_MODE,key(),GCMParameterSpec(128,raw.copyOfRange(0,12)));c.updateAAD(profile.toByteArray(Charsets.UTF_8))
        return c.doFinal(raw.copyOfRange(12,raw.size)).toString(Charsets.UTF_8).also{require(secretPattern.matches(it))}
    }
    private fun lease(c:Context):Pair<String,String>?=runCatching{
        val p=ConnectOneNativeRefresh.owner(c)?:return null
        if(prefs(c).getString("profile",null)!=p)return null
        p to open(p,prefs(c).getString("sealed",null)?:return null)
    }.getOrNull()
    private var generation=0L
    @Synchronized fun clear(c:Context){
        generation++
        prefs(c).edit().clear().apply()
        BudyMailOverlay.dismiss()
    }
    private fun tokenHash(value:String)=MessageDigest.getInstance("SHA-256").digest(value.toByteArray(Charsets.UTF_8)).joinToString(""){"%02x".format(it.toInt() and 255)}
    private var observedTokenHash:String?=null
    @Synchronized fun tokenChanged(c:Context,token:String){
        observedTokenHash=tokenHash(token)
        val stored=prefs(c).getString("token_hash",null)
        if(stored!=null && stored!=observedTokenHash)clear(c)
    }
    @Synchronized private fun current(c:Context,profile:String,token:String,expected:Long):Boolean =
        generation==expected && ConnectOneNativeRefresh.owner(c)==profile &&
            (observedTokenHash==null || observedTokenHash==tokenHash(token))
    private fun call(op:String,bearer:String,body:JSONObject):JSONObject?{
        if(op !in setOf("budy-native-redeem","budy-native-authorize","budy-native-test-ack")||!secretPattern.matches(bearer))return null
        return runCatching{
            val conn=(URL(ROOT+op).openConnection() as HttpsURLConnection).apply{
                instanceFollowRedirects=false;connectTimeout=2500;readTimeout=2500;requestMethod="POST";doOutput=true
                setRequestProperty("Authorization","Bearer "+bearer)
                setRequestProperty("Origin","https://zsoltandmonika-cloud.github.io")
                setRequestProperty("Content-Type","application/json");setRequestProperty("Accept","application/json")
            }
            try{
                conn.outputStream.use{it.write(body.toString().toByteArray(Charsets.UTF_8))}
                if(conn.responseCode!=200)return null
                val raw=conn.inputStream.use{input->
                    val out=java.io.ByteArrayOutputStream();val buf=ByteArray(1024)
                    while(true){val n=input.read(buf);if(n<0)break;if(out.size()+n>4096)return null;out.write(buf,0,n)}
                    out.toString("UTF-8")
                };JSONObject(raw)
            }finally{conn.disconnect()}
        }.getOrNull()
    }
    /** Call on background thread only following an explicit user pairing gesture. */
    @Synchronized fun generation()=generation
    fun pair(c:Context,code:String,fcmToken:String,expectedGeneration:Long):Boolean{
        val profile=ConnectOneNativeRefresh.owner(c)?:return false
        if(!secretPattern.matches(code)||fcmToken.length !in 32..4096||!fcmToken.matches(Regex("^[A-Za-z0-9_:\\-]+$")))return false
        if(!current(c,profile,fcmToken,expectedGeneration))return false
        val secret=Base64.encodeToString(ByteArray(32).also{SecureRandom().nextBytes(it)},Base64.URL_SAFE or Base64.NO_PADDING or Base64.NO_WRAP)
        val digest=MessageDigest.getInstance("SHA-256").digest(secret.toByteArray(Charsets.UTF_8)).joinToString(""){"%02x".format(it.toInt() and 255)}
        val result=call("budy-native-redeem",code,JSONObject().put("profile",profile).put("keyHash",digest).put("fcmToken",fcmToken))
        if(result?.opt("paired")!=true||result.opt("enabled")!=false||ConnectOneNativeRefresh.owner(c)!=profile)return false
        return synchronized(this){
            if(!current(c,profile,fcmToken,expectedGeneration))return false
            generation++
            runCatching{prefs(c).edit().putString("profile",profile).putString("sealed",seal(profile,secret)).putString("token_hash",tokenHash(fcmToken)).commit()}.getOrDefault(false)
        }
    }
    data class Permission(val profile:String,val sound:Boolean)
    fun authorize(c:Context,event:BudyMailEvent):Permission?{
        val old=lease(c)?:return null;val (profile,secret)=old
        if(event.expiresAt<=System.currentTimeMillis())return null
        val result=call("budy-native-authorize",secret,JSONObject().put("profile",profile).put("eventId",event.eventId))
        if(result?.opt("authorized")!=true||result.opt("sound") !is Boolean||lease(c)!=old||event.expiresAt<=System.currentTimeMillis())return null
        return Permission(profile,result.getBoolean("sound"))
    }
    fun acknowledgeTest(c:Context,testId:String):Boolean{
        if(!BudyMailEvent.validId(testId))return false
        val old=lease(c)?:return false;val (profile,secret)=old
        val result=call("budy-native-test-ack",secret,JSONObject().put("profile",profile).put("testId",testId))
        return result?.opt("tested")==true&&lease(c)==old
    }
    fun paired(c:Context)=lease(c)!=null
}
