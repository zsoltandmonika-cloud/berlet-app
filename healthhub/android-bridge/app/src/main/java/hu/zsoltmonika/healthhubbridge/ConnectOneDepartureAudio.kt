package hu.zsoltmonika.healthhubbridge

import android.app.Notification
import android.app.NotificationChannel
import android.app.NotificationManager
import android.content.Context
import android.media.AudioAttributes
import android.net.Uri

/**
 * Native sound channel preparation only. A trusted authenticated delivery
 * receiver must independently verify owner, session, device, expiry and replay.
 * No receiver, alarm, polling, notification posting or permission prompt here.
 */
internal object ConnectOneDepartureAudio {
    private const val SOUND_CHANNEL = "sho_departure_voice_v1"
    private const val SILENT_CHANNEL = "sho_departure_silent_v1"

    fun prepare(context: Context, profile: String, silent: Boolean,
                authorized: Boolean, explicitlyRequested: Boolean): String? {
        if (!authorized || !explicitlyRequested || profile !in setOf("z", "m") ||
            ConnectOneNativeRefresh.owner(context) != profile) return null
        val manager = context.getSystemService(NotificationManager::class.java) ?: return null
        if (!manager.areNotificationsEnabled()) return null
        val id = if (silent) SILENT_CHANNEL else SOUND_CHANNEL
        if (manager.getNotificationChannel(id) == null) {
            val channel = NotificationChannel(id,
                if (silent) "SHO · Smart Departure (Silent)" else "SHO · Smart Departure (Lilli)",
                NotificationManager.IMPORTANCE_DEFAULT)
            channel.description = "Generic, user-approved departure reminder"
            channel.lockscreenVisibility = Notification.VISIBILITY_PRIVATE
            channel.enableVibration(false)
            channel.setShowBadge(true)
            val sound = if (silent) null else Uri.parse(
                "android.resource://" + context.packageName + "/raw/sho_departure_hu_v1")
            channel.setSound(sound, AudioAttributes.Builder()
                .setUsage(AudioAttributes.USAGE_NOTIFICATION)
                .setContentType(AudioAttributes.CONTENT_TYPE_SONIFICATION).build())
            manager.createNotificationChannel(channel)
        }
        // Never delete/recreate channels or bypass the user's DND or OS preferences.
        // Silent posting must ALSO set Notification.Builder.setSilent(true).
        return id
    }
}
