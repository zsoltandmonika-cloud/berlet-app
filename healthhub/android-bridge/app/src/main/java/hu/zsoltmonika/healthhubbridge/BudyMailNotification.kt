package hu.zsoltmonika.healthhubbridge

import android.Manifest
import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.PendingIntent
import android.content.ContentResolver
import android.content.Context
import android.content.Intent
import android.content.pm.PackageManager
import android.graphics.BitmapFactory
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.net.Uri
import android.os.Build
import androidx.core.content.ContextCompat

/**
 * Native candidate only. No receiver or automatic enrollment is installed.
 * A trusted, profile-bound native transport must verify the live server binding
 * before calling deliver. The web push route must not also alert this device.
 */
internal object BudyMailNotification {
    const val ACTION_OPEN = "hu.zsoltmonika.healthhubbridge.BUDY_MAIL_OPEN"
    const val EXTRA_EVENT = "sho_budy_event_id"
    private const val NOTIFICATION_ID = 1473
    // Both callers hold the object lock. Reserve before posting so a process
    // restart or a dismissed notification cannot replay a valid push.
    private fun postOnce(context:Context,manager:NotificationManager,tag:String,expiry:Long,n:Notification):Boolean {
        val now=System.currentTimeMillis()
        if(expiry<=now||expiry>now+60000L)return false
        val seen=context.getSharedPreferences("budy_recent_v1",Context.MODE_PRIVATE)
        val active=seen.all.filterValues{it is Long && it>now && it<=now+60000L}
        if(tag in active||manager.activeNotifications.any{it.tag==tag&&it.id==NOTIFICATION_ID})return true
        if(active.size>=256)return false
        val edit=seen.edit()
        (seen.all.keys-active.keys).forEach{edit.remove(it)}
        if(!edit.putLong(tag,expiry).commit())return false
        return try{
            manager.notify(tag,NOTIFICATION_ID,n)
            true
        }catch(_:RuntimeException){
            seen.edit().remove(tag).commit()
            false
        }
    }

    private fun soundUri(context:Context):Uri? {
        val id=context.resources.getIdentifier("budy_mail_chime_loud","raw",context.packageName)
        if(id==0)return null
        return Uri.Builder().scheme(ContentResolver.SCHEME_ANDROID_RESOURCE)
            .authority(context.packageName).appendPath("raw").appendPath("budy_mail_chime_loud").build()
    }
    private fun channel(context:Context,manager:NotificationManager,event:BudyMailEvent,profile:String):String {
        val sound=if(event.silent)null else soundUri(context)
        // Do not permanently create the custom channel with a fallback ringtone.
        val mode=if(event.silent)"silent" else if(sound!=null)"loud" else "system"
        val id="sho_budy_mail_v1_${profile}_${mode}_${if(event.vibration) "v" else "nv"}"
        if(manager.getNotificationChannel(id)==null) {
            val channel=NotificationChannel(id,"Budy · "+(if(profile=="m")"M" else "Z")+" · "+mode,
                if(event.silent)NotificationManager.IMPORTANCE_LOW else NotificationManager.IMPORTANCE_HIGH)
            channel.description="Connect One · Új levél"
            channel.lockscreenVisibility=Notification.VISIBILITY_PRIVATE
            channel.enableVibration(!event.silent&&event.vibration)
            channel.setSound(if(event.silent)null else sound?:RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
            manager.createNotificationChannel(channel)
        }
        // Never reset channels, change system volume, bypass DND or request full-screen intent.
        return id
    }
    @Synchronized fun deliver(context:Context,event:BudyMailEvent,profile:String,
        authorized:Boolean,explicitlyEnabled:Boolean,preference:ConnectOneAlertPreference,
        nativeRouteExclusive:Boolean):Boolean {
        val now=System.currentTimeMillis()
        if(!nativeRouteExclusive||!BudyMailEvent.accepts(event,now,profile,ConnectOneNativeRefresh.owner(context),authorized,explicitlyEnabled))return false
        if(!preference.permits(java.time.Instant.ofEpochMilli(now),authorized,true))return false
        if(Build.VERSION.SDK_INT>=33&&ContextCompat.checkSelfPermission(context,Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return false
        val manager=context.getSystemService(NotificationManager::class.java)?:return false
        if(!manager.areNotificationsEnabled())return false
        val safe=event.copy(silent=event.silent||preference.silent,
            vibration=event.vibration&&preference.vibration&&!event.silent&&!preference.silent)
        val tag=BudyMailEvent.replayKey(profile,event.eventId,false)?:return false
        val id=channel(context,manager,safe,profile)
        if(manager.getNotificationChannel(id)?.importance==NotificationManager.IMPORTANCE_NONE)return false
        val uri=BudyMailEvent.browserUrl(event.eventId)?:return false
        val click=Intent(context,Sh9WebActivity::class.java).apply {
            action=ACTION_OPEN;data=Uri.parse(uri)
            putExtra(EXTRA_EVENT,event.eventId)
            putExtra("budy_profile",profile)
            flags=Intent.FLAG_ACTIVITY_NEW_TASK or Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP
        }
        val pending=PendingIntent.getActivity(context,0,click,PendingIntent.FLAG_IMMUTABLE or PendingIntent.FLAG_UPDATE_CURRENT)
        val publicVersion=Notification.Builder(context,id).setSmallIcon(android.R.drawable.ic_dialog_email)
            .setContentTitle("SHO · Budy").setContentText("Új levél érkezett.").build()
        val builder=Notification.Builder(context,id).setSmallIcon(android.R.drawable.ic_dialog_email)
            .setContentTitle("Budy · Connect One").setContentText("Új levél érkezett.")
            .setCategory(Notification.CATEGORY_EMAIL).setVisibility(Notification.VISIBILITY_PRIVATE)
            .setPublicVersion(publicVersion).setContentIntent(pending).setAutoCancel(true)
            .setOnlyAlertOnce(true)
        val asset=context.resources.getIdentifier("budy_postman","drawable",context.packageName)
        if(asset!=0)runCatching{BitmapFactory.decodeResource(context.resources,asset)}.getOrNull()?.let{builder.setLargeIcon(it)}
        return try{
            postOnce(context,manager,tag,event.expiresAt,builder.build())
        }catch(_:SecurityException){false}
    }

    /** Test is local, generic, user-initiated and never opens a real mailbox. */
    @Synchronized fun testChime(context:Context,profile:String,testId:String,expiry:Long):Boolean{
        val tag=BudyMailEvent.replayKey(profile,testId,true)?:return false
        if(profile!=ConnectOneNativeRefresh.owner(context)||!BudyMailEvent.validId(testId)||soundUri(context)==null)return false
        if(Build.VERSION.SDK_INT>=33&&ContextCompat.checkSelfPermission(context,Manifest.permission.POST_NOTIFICATIONS)!=PackageManager.PERMISSION_GRANTED)return false
        val manager=context.getSystemService(NotificationManager::class.java)?:return false
        if(!manager.areNotificationsEnabled())return false
        val id=channel(context,manager,BudyMailEvent(testId,System.currentTimeMillis()+60000,false,false),profile)
        if(manager.getNotificationChannel(id)?.importance==NotificationManager.IMPORTANCE_NONE)return false
        return runCatching{
            val b=Notification.Builder(context,id).setSmallIcon(android.R.drawable.ic_dialog_email)
                .setContentTitle("Budy · Teszt").setContentText("Ellenőrizd a Loud Edition hangjelzést.")
                .setVisibility(Notification.VISIBILITY_PRIVATE).setAutoCancel(true)
            val asset=context.resources.getIdentifier("budy_postman","drawable",context.packageName)
            if(asset!=0)BitmapFactory.decodeResource(context.resources,asset)?.let{b.setLargeIcon(it)}
            postOnce(context,manager,tag,expiry,b.build())
        }.getOrDefault(false)
    }

    /** Only the explicitly created, immutable native click reaches this route. */
    fun captureClick(context:Context,intent:Intent?):String? {
        if(!BuildConfig.SHO_BUDY_LIVE_ENABLED)return null
        val owner=ConnectOneNativeRefresh.owner(context)?:return null
        if(intent?.getStringExtra("budy_profile")!=owner||!BudyNativeLease.paired(context))return null
        if(intent?.action!=ACTION_OPEN)return null
        val expected=BudyMailEvent.browserUrl(intent.getStringExtra(EXTRA_EVENT))?:return null
        return expected.takeIf{intent.dataString==it}
    }
}
