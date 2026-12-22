package hu.zsoltmonika.healthhubbridge

import android.app.Activity
import android.app.AlertDialog
import android.content.Context
import android.content.SharedPreferences
import android.os.Build
import androidx.work.*
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.sync.Mutex
import kotlinx.coroutines.sync.withLock
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL

/** Shared layout only. Never copy widget IDs, theme, enabled flags, tokens or health data. */
internal object VoiceLayoutCodec {
    val ranges = linkedMapOf("x" to 0..10000, "y" to 0..10000,
        "cropX" to -120..120, "cropY" to -120..120, "width" to 32..96,
        "height" to 32..96, "opacity" to 0..100, "radius" to 0..48)
    private const val SCHEMA = "sho.voice-layout/1"
    fun valid(layout: Map<String, Int>, widthDp: Int, heightDp: Int): Boolean =
        layout.keys == ranges.keys && ranges.all { (key, range) -> layout[key]?.let { it in range } == true } &&
        layout.getValue("x") <= widthDp - layout.getValue("width") - 8 &&
        layout.getValue("y") <= heightDp - layout.getValue("height") - 48 &&
        layout.getValue("height") <= heightDp / 3

    fun encode(layout: Map<String, Int>, geometry: String): String =
        JSONObject().put("schema", SCHEMA).put("sourceProfile", "zsolt")
            .put("geometry", geometry).put("layout", JSONObject(layout)).toString()

    fun decode(raw: String, geometry: String, widthDp: Int, heightDp: Int): Map<String, Int> {
        require(raw.length <= 8192)
        val root = JSONObject(raw)
        require(root.keys().asSequence().toSet() == setOf("schema", "sourceProfile", "geometry", "layout"))
        require(root.getString("schema") == SCHEMA && root.getString("sourceProfile") == "zsolt")
        require(root.getString("geometry") == geometry)
        val json = root.getJSONObject("layout")
        require(json.keys().asSequence().toSet() == ranges.keys)
        val layout = ranges.keys.associateWith { key ->
            val n = json.get(key)
            require(n is Int)
            n
        }
        require(valid(layout, widthDp, heightDp))
        return layout
    }
    fun fingerprint(layout: Map<String, Int>): String =
        ranges.keys.joinToString(",") { layout.getValue(it).toString() }
}

object VoiceLayoutSync {
    private const val PREF = "lena_inline_voice_v1"
    private const val FILE = "/HealthHub/orchestrator/voice-layout-v1.json"
    private const val CONSENT = "voice_sync_consent_v1"
    private const val REV = "voice_sync_revision_v1"
    private const val LAST = "voice_sync_last_layout_v1"
    private const val STATUS = "voice_sync_status_v1"
    private const val BACKUP = "voice_sync_original_layout_v1"
    private const val BACKUP_OWNER = "voice_sync_original_owner_v1"
    private val lock = Mutex()
    private data class Geometry(val key: String, val w: Int, val h: Int)
    private data class Remote(val revision: String, val text: String)

    private fun geometry(c: Context): Geometry {
        val m = c.applicationContext.resources.displayMetrics
        val w = Math.round(m.widthPixels / m.density)
        val h = Math.round(m.heightPixels / m.density)
        return Geometry("${Build.MANUFACTURER}:${Build.MODEL}:${m.densityDpi}:$w:$h", w, h)
    }
    private fun identity(p: SharedPreferences): String? {
        val owner = p.getString("device_owner_profile", null)
        val suffix = p.getString("dropbox_account_suffix_v1", null)
        if (owner !in setOf("zsolt", "monika") || suffix == null ||
            !DropboxAccountMatch.validExpected(suffix) ||
            !DropboxVaultClient.hasRefreshToken(p)) return null
        return "$owner:$suffix"
    }
    // Read exactly the values saved by Pixel Tossing. No invented defaults.
    private fun snapshot(p: SharedPreferences): Map<String, Int>? {
        val all = p.all
        return VoiceLayoutCodec.ranges.keys.associateWith { key ->
            all[key] as? Int ?: return null
        }
    }
    private fun prefs(c: Context) = c.getSharedPreferences(PREF, Context.MODE_PRIVATE)

    @JvmStatic fun show(activity: Activity) {
        val p = prefs(activity)
        val auth = activity.getSharedPreferences(SyncScheduler.PREFS, Context.MODE_PRIVATE)
        val who = identity(auth)
        val active = who != null && p.getString(CONSENT, null) == who
        val canRestore = who != null && p.getString(BACKUP_OWNER, null) == who && p.contains(BACKUP)
        val role = who?.substringBefore(':')
        val info = if (role == "zsolt") "Zsolt: a mentett Pixel Tossing értékek megosztása közös alapként."
            else "Mónika: a közös elrendezés átvétele. A saját témád és widgetengedélyed nem változik."
        val dialog = AlertDialog.Builder(activity).setTitle("SHO · Voice Layout Sync")
            .setMessage(info + "\nAzonos, hitelesített Dropbox Vault és készülékgeometria szükséges.\nÁllapot: " +
                (p.getString(STATUS, "Nincs szinkronizálva") ?: "Nincs szinkronizálva"))
            .setNegativeButton("Bezárás", null)
        if (who != null) {
            dialog.setPositiveButton(if (active) "Szinkron most" else "Engedélyezés és szinkron") { _, _ ->
                if (identity(auth) != who) return@setPositiveButton
                val e = p.edit().putString(CONSENT, who)
                // Explicit follower opt-in may adopt again after a local override.
                if (!active && role == "monika") e.remove(LAST).remove(REV)
                if (e.commit()) enqueue(activity)
            }
        }
        if (active || (role == "monika" && canRestore)) dialog.setNeutralButton("Helyi mód") { _, _ ->
            p.edit().remove(CONSENT).putString(STATUS, "Helyi mód").commit()
            if (role == "monika" && p.contains(BACKUP)) AlertDialog.Builder(activity)
                .setMessage("Visszaállítod a közös elrendezés előtti beállításokat?")
                .setNegativeButton("Jelenlegi marad", null)
                .setPositiveButton("Visszaállítás") { _, _ ->
                    if (identity(auth) == who) try {
                        val backup = JSONObject(p.getString(BACKUP, null)!!)
                        val e = p.edit().remove(LAST).remove(REV).remove(BACKUP).remove(BACKUP_OWNER)
                        VoiceLayoutCodec.ranges.keys.forEach { key ->
                            if (backup.isNull(key)) e.remove(key) else e.putInt(key, backup.getInt(key))
                        }
                        e.commit()
                    } catch (_: Exception) { p.edit().putString(STATUS, "Visszaállítás nem sikerült").apply() }
                }.show()
        }
        dialog.show()
    }

    private fun enqueue(c: Context) {
        val request = OneTimeWorkRequestBuilder<VoiceLayoutSyncWorker>()
            .setConstraints(Constraints.Builder().setRequiredNetworkType(NetworkType.CONNECTED).build())
            .build()
        WorkManager.getInstance(c).enqueueUniqueWork("sho-voice-layout-sync-v1", ExistingWorkPolicy.KEEP, request)
    }

    suspend fun sync(context: Context): Unit = lock.withLock {
        val c = context.applicationContext
        val p = prefs(c)
        val auth = c.getSharedPreferences(SyncScheduler.PREFS, Context.MODE_PRIVATE)
        val who = identity(auth) ?: return@withLock
        if (p.getString(CONSENT, null) != who) return@withLock
        val g = geometry(c)
        if (g.h <= g.w) return@withLock
        val role = who.substringBefore(':')
        val local = snapshot(p)
        val previous = p.getString(LAST, null)
        val previousRev = p.getString(REV, null)
        fun stillCurrent() = identity(auth) == who && p.getString(CONSENT, null) == who &&
            geometry(c) == g && snapshot(p) == local && p.getString(REV, null) == previousRev
        fun status(s: String) {
            if (identity(auth) == who && p.getString(CONSENT, null) == who)
                p.edit().putString(STATUS, s).apply()
        }
        try {
            if (role == "zsolt" && (local == null || !VoiceLayoutCodec.valid(local, g.w, g.h))) {
                status("Először mentsd a Pixel Tossing beállításokat."); return@withLock
            }
            if (role == "monika" && previous != null &&
                (local == null || VoiceLayoutCodec.fingerprint(local) != previous)) {
                p.edit().remove(CONSENT).putString(STATUS, "Helyi módosítás megőrizve. Új átvételhez engedélyezd ismét.").commit()
                return@withLock
            }
            val token = DropboxVaultClient.accessToken(auth)
            val remote = read(token)
            if (!stillCurrent()) return@withLock
            if (role == "zsolt") {
                val values = requireNotNull(local)
                val fingerprint = VoiceLayoutCodec.fingerprint(values)
                if (remote != null && remote.revision != previousRev) {
                    // A different publisher/reinstall must not silently overwrite.
                    val existing = VoiceLayoutCodec.decode(remote.text, g.key, g.w, g.h)
                    if (existing != values) {
                        status("Központi verzióütközés; a meglévő elrendezés megmaradt."); return@withLock
                    }
                }
                if (remote == null && previousRev != null) {
                    status("Központi fájl hiányzik; nincs automatikus újrapublikálás."); return@withLock
                }
                val existing = remote?.let { VoiceLayoutCodec.decode(it.text, g.key, g.w, g.h) }
                val revision = if (existing == values) requireNotNull(remote).revision else
                    write(token, remote?.revision, VoiceLayoutCodec.encode(values, g.key))
                withContext(Dispatchers.Main.immediate) {
                    if (identity(auth) == who && p.getString(CONSENT, null) == who && p.getString(REV, null) == previousRev)
                        p.edit().putString(REV, revision).putString(LAST, fingerprint)
                            .putString(STATUS, "Közös elrendezés mentve").commit()
                }
            } else {
                if (remote == null) { status("A közös elrendezés még nem érhető el ebben a Vaultban."); return@withLock }
                val incoming = VoiceLayoutCodec.decode(remote.text, g.key, g.w, g.h)
                if (!stillCurrent()) return@withLock
                if (remote.revision == previousRev && previous != null) {
                    status("Szinkronban"); return@withLock
                }
                withContext(Dispatchers.Main.immediate) {
                if (!stillCurrent()) return@withContext
                val edit = p.edit()
                if (p.getString(BACKUP_OWNER, null) != who || !p.contains(BACKUP)) {
                    // Store the exact pre-import values (including absent keys).
                    val old = JSONObject()
                    val all = p.all
                    VoiceLayoutCodec.ranges.keys.forEach { key -> old.put(key, all[key] as? Int ?: JSONObject.NULL) }
                    edit.putString(BACKUP, old.toString()).putString(BACKUP_OWNER, who)
                }
                incoming.forEach { (key, value) -> edit.putInt(key, value) }
                edit.putString(REV, remote.revision).putString(LAST, VoiceLayoutCodec.fingerprint(incoming))
                    .putString(STATUS, "Közös elrendezés átvéve").commit()
                }
            }
        } catch (e: CancellationException) { throw e }
        catch (_: Exception) { status("Sync nem sikerült; a helyi elrendezés megmaradt.") }
    }

    private suspend fun read(token: String): Remote? = withContext(Dispatchers.IO) {
        val conn = URL("https://content.dropboxapi.com/2/files/download").openConnection() as HttpURLConnection
        try {
            conn.requestMethod = "POST"
            conn.connectTimeout = 10000; conn.readTimeout = 10000
            conn.setRequestProperty("Authorization", "Bearer $token")
            conn.setRequestProperty("Dropbox-API-Arg", JSONObject().put("path", FILE).toString())
            if (conn.responseCode == 409) {
                val response = JSONObject(conn.errorStream.bufferedReader().use { it.readText() })
                val detail = response.getJSONObject("error")
                if (detail.optString(".tag") == "path" &&
                    detail.optJSONObject("path")?.optString(".tag") == "not_found") return@withContext null
                error("Dropbox read rejected")
            }
            check(conn.responseCode in 200..299)
            val rev = JSONObject(conn.getHeaderField("Dropbox-API-Result")).getString("rev")
            check(rev.isNotBlank())
            val data = conn.inputStream.use { stream ->
                val out = java.io.ByteArrayOutputStream()
                val buffer = ByteArray(1024)
                while (true) {
                    val n = stream.read(buffer)
                    if (n < 0) break
                    check(out.size() + n <= 8192)
                    out.write(buffer, 0, n)
                }
                out.toString("UTF-8")
            }
            Remote(rev, data)
        } finally { conn.disconnect() }
    }

    private suspend fun write(token: String, revision: String?, raw: String): String = withContext(Dispatchers.IO) {
        val conn = URL("https://content.dropboxapi.com/2/files/upload").openConnection() as HttpURLConnection
        try {
            val mode = if (revision == null) JSONObject().put(".tag", "add")
                else JSONObject().put(".tag", "update").put("update", revision)
            conn.requestMethod = "POST"; conn.doOutput = true
            conn.connectTimeout = 10000; conn.readTimeout = 10000
            conn.setRequestProperty("Authorization", "Bearer $token")
            conn.setRequestProperty("Content-Type", "application/octet-stream")
            conn.setRequestProperty("Dropbox-API-Arg", JSONObject().put("path", FILE)
                .put("mode", mode).put("autorename", false).put("strict_conflict", true).put("mute", true).toString())
            conn.outputStream.use { it.write(raw.toByteArray(Charsets.UTF_8)) }
            check(conn.responseCode in 200..299)
            JSONObject(conn.inputStream.bufferedReader().use { it.readText() }).getString("rev").also { check(it.isNotBlank()) }
        } finally { conn.disconnect() }
    }
}
class VoiceLayoutSyncWorker(context: Context, params: WorkerParameters) : CoroutineWorker(context, params) {
    override suspend fun doWork(): Result {
        VoiceLayoutSync.sync(applicationContext)
        return Result.success()
    }
}
