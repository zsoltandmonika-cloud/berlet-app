package hu.zsoltmonika.healthhubbridge

import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.content.Intent
import android.media.AudioAttributes
import android.media.RingtoneManager
import android.provider.Settings
import java.security.MessageDigest
import java.time.Instant
import java.time.LocalTime
import java.time.ZoneId
import java.util.Locale

// Policy and channel preparation only. No receiver, push subscription,
// permission prompt, scheduling or notification posting is installed here.
// The future trusted native runtime must verify real owner/profile/account access
// and explicit account consent before it calls these methods.
internal data class ConnectOneAlertPreference(
    val enabled: Boolean = false, val silent: Boolean = false,
    val vibration: Boolean = false, val quiet: Boolean = false,
    val start: LocalTime = LocalTime.of(22,0), val end: LocalTime = LocalTime.of(7,0),
    val showContent: Boolean = false
) {
    fun permits(instant: Instant, authorized: Boolean, permission: Boolean): Boolean {
        if (!enabled || !authorized || !permission) return false
        if (!quiet) return true
        val time=instant.atZone(ZoneId.of("Europe/Budapest")).toLocalTime()
        val inQuiet=when {
            start==end -> true
            start<end -> time>=start && time<end
            else -> time>=start || time<end
        }
        return !inQuiet
    }
}
internal object ConnectOneNotificationChannels {
    private val idPattern=Regex("^[0-9a-fA-F]{8}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{4}-[0-9a-fA-F]{12}$")
    fun channelId(profile: String, connectionId: String): String {
        require(profile=="z" || profile=="m")
        require(idPattern.matches(connectionId))
        val bytes=MessageDigest.getInstance("SHA-256").digest(("connect-one-v1:"+profile+":"+connectionId.lowercase(Locale.ROOT)).toByteArray(Charsets.UTF_8))
        return "sho_connect_one_"+bytes.joinToString("") { "%02x".format(Locale.ROOT,it.toInt() and 255) }
    }
    // Call only from an explicitly authorized per-account configuration flow.
    // These booleans are not an authentication mechanism.
    fun prepare(context: Context, profile: String, connectionId: String, preference: ConnectOneAlertPreference,
                authorized: Boolean, explicitlyRequested: Boolean): String? {
        if (!authorized || !explicitlyRequested || !preference.enabled) return null
        val id=channelId(profile,connectionId)
        val manager=context.getSystemService(NotificationManager::class.java) ?: return null
        if (manager.getNotificationChannel(id)==null) {
            val channel=NotificationChannel(id,"Connect One · "+(if (profile=="m") "M" else "Z")+" · "+id.takeLast(6),NotificationManager.IMPORTANCE_DEFAULT)
            channel.description="Connect One account notifications"
            channel.enableVibration(preference.vibration)
            channel.lockscreenVisibility=android.app.Notification.VISIBILITY_SECRET
            channel.setSound(if (preference.silent) null else RingtoneManager.getDefaultUri(RingtoneManager.TYPE_NOTIFICATION),
                AudioAttributes.Builder().setUsage(AudioAttributes.USAGE_NOTIFICATION).build())
            manager.createNotificationChannel(channel)
        }
        // Never recreate/delete a channel to bypass the owner's OS sound settings.
        return id
    }
    fun settingsIntent(context: Context, profile: String, connectionId: String, authorized: Boolean): Intent? {
        if (!authorized) return null
        val id=channelId(profile,connectionId)
        val manager=context.getSystemService(NotificationManager::class.java) ?: return null
        if(manager.getNotificationChannel(id)==null)return null
        return Intent(Settings.ACTION_CHANNEL_NOTIFICATION_SETTINGS)
            .putExtra(Settings.EXTRA_APP_PACKAGE,context.packageName)
            .putExtra(Settings.EXTRA_CHANNEL_ID,id)
    }
}
