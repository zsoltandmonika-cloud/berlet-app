package hu.zsoltmonika.healthhubbridge

import android.Manifest
import android.app.TimePickerDialog
import android.app.AlertDialog
import android.os.Build
import android.provider.Settings
import android.content.Intent
import android.content.Context
import android.content.pm.PackageManager
import android.location.LocationManager
import androidx.core.content.ContextCompat
import android.graphics.Typeface
import android.net.Uri
import android.os.Bundle
import android.util.Base64
import android.view.View
import android.widget.ArrayAdapter
import android.widget.Button
import android.widget.LinearLayout
import android.widget.Spinner
import android.widget.ScrollView
import android.widget.TextView
import android.widget.EditText
import android.text.InputFilter
import android.text.InputType
import androidx.activity.ComponentActivity
import androidx.activity.result.contract.ActivityResultContracts
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.HealthConnectFeatures
import androidx.health.connect.client.PermissionController
import androidx.health.connect.client.permission.HealthPermission
import androidx.work.WorkInfo
import androidx.work.WorkManager
import kotlinx.coroutines.delay
import kotlinx.coroutines.withTimeoutOrNull
import kotlinx.coroutines.flow.first
import hu.zsoltmonika.healthhubbridge.dw.AppDetailLedger
import hu.zsoltmonika.healthhubbridge.dw.PilotState
import hu.zsoltmonika.healthhubbridge.dw.UsageAccess
import hu.zsoltmonika.healthhubbridge.dw.CollectionScheduler
import hu.zsoltmonika.healthhubbridge.dw.CollectionSchedule
import hu.zsoltmonika.healthhubbridge.dw.CollectionEngine
import hu.zsoltmonika.healthhubbridge.dw.DigitalUsageCloudSync
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.SupervisorJob
import kotlinx.coroutines.cancel
import kotlinx.coroutines.launch
import kotlinx.coroutines.withContext
import org.json.JSONObject
import java.net.HttpURLConnection
import java.net.URL
import java.net.URLEncoder
import java.security.MessageDigest
import java.security.SecureRandom
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale
import java.io.File

class MainActivity : ComponentActivity() {
    companion object {
        private const val DROPBOX_APP_KEY = DropboxVaultClient.APP_KEY
        private const val DROPBOX_REDIRECT = DropboxVaultClient.WEB_REDIRECT
        private const val HEALTHHUB_URL = DropboxVaultClient.WEB_REDIRECT
        private const val PREFS = "healthhub_connect"
    }

    private val scope = CoroutineScope(SupervisorJob() + Dispatchers.Main)
    private lateinit var status: TextView
    private lateinit var profileSpinner: Spinner
    private lateinit var saveButton: Button
    private lateinit var ownerLabel: TextView
    private lateinit var ownerButton: Button
    private lateinit var scheduleSummary: TextView
    private lateinit var scheduleToggleButton: Button
    private var pendingJson: String? = null
    private var pendingSamsungExportProfile: String? = null
    private var client: HealthConnectClient? = null
    private var pendingAutoSync = false
    // One manual export at a time. Repeated SYNC NOW taps must not overlap
    // Dropbox writes or create competing 30-day Health Connect reads.
    private var manualSyncInProgress = false
    private var registryCheckInProgress = false
    private var registryCheckButton: Button? = null
    private var registryCheckResult: TextView? = null
    private var nativeDropboxAccountLabel: TextView? = null
    private var nativeDropboxRepairLabel: TextView? = null
    private var pendingScheduleEnable = false
    private var resilientSummary: TextView? = null
    private lateinit var otaSummary: TextView
    private lateinit var otaCheckFeedback: TextView
    private lateinit var digitalSummary: TextView
    private lateinit var otaCheckButton: Button
    private var otaChecking = false
    private lateinit var gpsSummary: TextView
    private lateinit var gpsBackgroundSummary: TextView
    private lateinit var gpsToggleButton: Button
    private lateinit var gpsBootButton: Button
    private lateinit var familyShareButton: Button
    private lateinit var familyBatteryButton: Button
    private lateinit var gpsIntervalSpinner: Spinner

    private val prefs by lazy { getSharedPreferences(PREFS, MODE_PRIVATE) }

    private fun requiredPermissions(): Set<String> =
        client?.let { HealthConnectExporter.requiredPermissions(it) }
            ?: HealthConnectExporter.REQUIRED_PERMISSIONS

    private val permissionLauncher = registerForActivityResult(
        PermissionController.createRequestPermissionResultContract()
    ) { granted ->
        if (granted.containsAll(requiredPermissions())) {
            status.text = "✓ Health Connect engedélyek rendben."
            if (pendingAutoSync) {
                pendingAutoSync = false
                syncNow()
            }
        } else {
            pendingAutoSync = false
            status.text = "Hiányzik legalább egy Health Connect engedély."
        }
    }

    // Permission is requested only when the phone owner taps the Bluetooth status button.
    // Declining it leaves the Family Guard radio indicator gray/unknown.
    private val bluetoothPermissionLauncher = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        status.text = if (granted)
            "✓ Bluetooth-állapot engedélyezve. Az SH9 a következő hitelesített telefonjelentésből frissül."
        else
            "Bluetooth-állapot nincs engedélyezve; az SH9 továbbra is ismeretlennek jelöli."
        if (granted) OrchestratorScheduler.runNow(this)
    }

    // Optional terrain access has its own launcher so refusal cannot disable ordinary sync.
    private val terrainPermissionLauncher = registerForActivityResult(
        PermissionController.createRequestPermissionResultContract()
    ) { granted ->
        val obtained = granted.intersect(HealthConnectExporter.OPTIONAL_TERRAIN_PERMISSIONS)
        status.text = if (obtained.size == HealthConnectExporter.OPTIONAL_TERRAIN_PERMISSIONS.size) {
            "✓ Szintemelkedés és megmászott emeletek hozzáférése engedélyezve. Indíts SYNC NOW-t."
        } else {
            "ℹ️ A szintemelkedés és emeletadatok opcionálisak. A normál Health Connect szinkron változatlanul működik."
        }
    }

    private val backgroundPermissionLauncher = registerForActivityResult(
        PermissionController.createRequestPermissionResultContract()
    ) { granted ->
        val ok = HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND in granted
        if (ok && pendingScheduleEnable) {
            pendingScheduleEnable = false
            if (SyncScheduler.times(this).isEmpty()) SyncScheduler.addTime(this, "07:30")
            SyncScheduler.setEnabled(this, true)
            status.text = "✓ Automatikus sync engedélyezve."
            updateScheduleUi()
        } else if (!ok) {
            pendingScheduleEnable = false
            status.text = "A háttérben olvasás engedélye nélkül az ütemezett sync nem kapcsolható be."
            updateScheduleUi()
        }
    }

    private val otaNotificationPermission = registerForActivityResult(
        ActivityResultContracts.RequestPermission()
    ) { granted ->
        status.text = if (granted) "✓ HealthHub frissítési értesítések engedélyezve."
            else "A frissítések manuálisan továbbra is ellenőrizhetők."
    }

    // Separate Android location permission from Health Connect permissions.
    // Neither GPS access nor running the service is ever required for HH data sync.
    private val sh9GpsPermission = registerForActivityResult(
        ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        if (grants[Manifest.permission.ACCESS_FINE_LOCATION] == true) {
            startSh9Gps()
        } else {
            status.text = "A precíz helyengedély hiányzik. GPS életben tartás kikapcsolva."
            updateSh9GpsUi()
        }
    }

    private val saveLauncher = registerForActivityResult(
        ActivityResultContracts.CreateDocument("application/json")
    ) { uri ->
        val data = pendingJson
        if (uri != null && data != null) {
            contentResolver.openOutputStream(uri)?.use { it.write(data.toByteArray(Charsets.UTF_8)) }
            status.text = "✓ JSON elmentve. Ez a Plan B kézi importfájl."
        }
    }

    // Private Samsung Direct file export: Android document picker, no OAuth,
    // embedded browser or Dropbox credentials. The user chooses the destination.
    private val samsungExportLauncher = registerForActivityResult(
        ActivityResultContracts.CreateDocument("application/json")
    ) { uri ->
        val owner = pendingSamsungExportProfile
        pendingSamsungExportProfile = null
        if (uri != null && owner != null && BuildConfig.HH_SAMSUNG_DIRECT_AVAILABLE) {
            scope.launch {
                try {
                    check(deviceOwnerProfile() == owner) { "Telefonprofil megváltozott" }
                    val source = File(filesDir, "samsung-direct-$owner.json")
                    val jsonText = withContext(Dispatchers.IO) {
                        check(source.isFile) { "Nincs mentett Samsung-mérés" }
                        source.readText(Charsets.UTF_8)
                    }
                    val content = JSONObject(jsonText)
                    check(content.optString("profile") == owner &&
                        content.optString("schemaVersion") == "healthhub.samsung.daily/1" &&
                        content.optString("source") == "samsung-health-data-sdk-1.1.0") {
                        "Eltérő vagy érvénytelen Samsung-export"
                    }
                    withContext(Dispatchers.IO) {
                        contentResolver.openOutputStream(uri)?.use {
                            it.write(jsonText.toByteArray(Charsets.UTF_8))
                        } ?: error("Az Android nem engedi a fájl mentését")
                    }
                    status.text = "✓ Samsung Direct JSON mentve az általad választott helyre. Nincs szükség Dropbox-belépésre."
                } catch (e: Exception) {
                    if (e is kotlinx.coroutines.CancellationException) throw e
                    status.text = "Samsung fájlexport hiba: " + e.javaClass.simpleName
                }
            }
        }
    }

    private fun completeNativeOAuth(i: Intent?): Boolean {
        // Only a short-lived, one-time OAuth authorization CODE enters through
        // the external Google browser. No access/refresh tokens cross an intent.
        // The PKCE verifier stays in the app-private WebView storage.
        val data = i?.data ?: return false
        if (data.scheme != "healthhubconnect") return false
        if (data.host == "dropbox-web-return") {
            val authPrefs = getSharedPreferences("hh_one_native_pkce_v1063", MODE_PRIVATE)
            val expected = authPrefs.getString("dropbox_state", null)
            val pending = authPrefs.getLong("dropbox_pending_at", 0L)
            val code = data.getQueryParameter("code")
            val state = data.getQueryParameter("state")
            // Consume before dispatch to disallow replay even on failure.
            authPrefs.edit().remove("dropbox_state").remove("dropbox_pending_at").apply()
            val age = System.currentTimeMillis() - pending
            if (pending > 0L && age in 0L..300_000L &&
                expected != null && expected == state &&
                code != null && Regex("[A-Za-z0-9._~-]{8,1024}").matches(code)) {
                startActivity(Intent(this, Sh9WebActivity::class.java)
                    .putExtra(Sh9WebActivity.EXTRA_DROPBOX_AUTH_CODE_V1063, code)
                    .putExtra(Sh9WebActivity.EXTRA_DROPBOX_AUTH_STATE_V1063, expected)
                    .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP))
            } else {
                startActivity(Intent(this, Sh9WebActivity::class.java))
            }
            finish()
            return true
        }
        if (data.host != "auth-return") return false
        val code = data.getQueryParameter("code")
            val authPrefs = getSharedPreferences("hh_one_native_pkce_v1063", MODE_PRIVATE)
            val pending = authPrefs.getLong("pending_at", 0L)
            authPrefs.edit().remove("pending_at").apply()
            val age = System.currentTimeMillis() - pending
            if (pending > 0L && age in 0L..300_000L &&
                code != null && Regex("[A-Za-z0-9._~-]{8,1024}").matches(code)) {
                startActivity(Intent(this, Sh9WebActivity::class.java)
                    .putExtra(Sh9WebActivity.EXTRA_GOOGLE_AUTH_CODE_V1063, code)
                    .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP))
            } else {
                startActivity(Intent(this, Sh9WebActivity::class.java))
            }
            finish()
            return true
    }

    // Existing exported settings route, exact display-only pilot action.
    // The local phone owner controls eligibility; callers cannot start Voice.
    private fun openLenaWidgetPilot(i: Intent?): Boolean {
        if (i == null || i.action != Intent.ACTION_VIEW) return false
        val layoutSettings = i.data?.toString() == "healthhubconnect://settings?voice=layout"
        if (!layoutSettings && i.data?.toString() != "healthhubconnect://settings?voice=widget") return false
        if (deviceOwnerProfile() !in setOf("zsolt", "monika")) {
            android.widget.Toast.makeText(this, "A Léna Live pilot ezen a telefonon nem aktív.", android.widget.Toast.LENGTH_LONG).show()
            return true
        }
        if (layoutSettings) {
            startActivity(Intent(this, LenaWidgetSettingsActivity::class.java))
        } else if (LenaWidgetInlineActivity.enabled(this)) {
            startActivity(Intent(this, LenaWidgetInlineActivity::class.java))
        } else {
            startActivity(Intent(this, LenaWidgetQuickActivity::class.java))
        }
        return true
    }

    // Only a correlation ID is accepted here. The native WebView must
    // independently authenticate and claim the browser-authorized request.
    private fun openBudyAutoConnect(i:Intent?):Boolean{
        if(i==null||i.action!=Intent.ACTION_VIEW||i.data?.scheme!="healthhubconnect"||i.data?.host!="budy-autoconnect")return false
        val id=BudyAutoConnectBridge.requestId(i.data?.toString(),"budy-autoconnect")
        if(BuildConfig.SHO_BUDY_ENABLED&&id!=null&&ConnectOneNativeRefresh.owner(this)!=null){
            startActivity(Intent(this,Sh9WebActivity::class.java)
                .putExtra(BudyAutoConnectBridge.EXTRA_REQUEST,id)
                .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP))
        }else android.widget.Toast.makeText(this,"A BUDY AutoConnect nem érhető el ezen a készüléken.",android.widget.Toast.LENGTH_LONG).show()
        return true
    }

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        if(openBudyAutoConnect(intent)){finish();return}
        if (openLenaWidgetPilot(intent)) { finish(); return }
        if (completeNativeOAuth(intent)) return
        setContentView(buildUi())
        // Upgrade the owner's existing Samsung 3-hour canary schedule to the
        // new persisted 1/2/3-hour preference without resetting stored data.
        if (BuildConfig.HH_SAMSUNG_DIRECT_CANDIDATE) {
            runCatching {
                val bridge = Class.forName(
                    "hu.zsoltmonika.healthhubbridge.SamsungDirectBackgroundSync"
                )
                bridge.getMethod("reconcileHourlyDefault", Context::class.java)
                    .invoke(bridge.getField("INSTANCE").get(null), this)
            }
        }
        DropboxVaultClient.ensureCredentialVersion(prefs)
        initHealthConnect()
        SyncScheduler.scheduleAll(this)
        ResilientHealthSync.schedule(this)
        DailyContentScheduler.schedule(this)
        OrchestratorScheduler.schedule(this)
        CollectionScheduler.reconcile(this)
        scheduleDigitalAppDetailCatchUp()
        OrchestratorScheduler.runNow(this)
        OtaUpdateManager.schedule(this)
        updateScheduleUi()
        updateDigitalStatus()
        handleIntent(intent)
        showFamilyGuardRequest(intent)
        showDropboxAccountReviewRequest(intent)
        updateResilientStatus()
        updateOtaStatus()
        updateSh9GpsUi()
        checkOta(false)
        // Single-app rule: app icon opens the LIVE SH9 launcher. Native settings
        // are reachable only by an explicit deep-link, notification or user action.
        // Never rely on the legacy SH9_START_DEFAULT preference, which can be OFF
        // on already installed phones and otherwise traps users in two entrypoints.
        if (savedInstanceState == null &&
            !BuildConfig.HH_SAMSUNG_DIRECT_AVAILABLE &&
            intent?.getBooleanExtra("openNativeSettings", false) != true &&
            intent?.data == null) {
            openSh9WithRemoteAdminConsent()
        }
    }

    private fun openSh9WithRemoteAdminConsent() {
        val openLauncher = { startActivity(Intent(this, Sh9WebActivity::class.java)) }
        // Never enable remotely or silently. Owner sees a single clear choice
        // on first launch after upgrading this signed HH One application.
        if (deviceOwnerProfile() == null || OneRemoteAdmin.consent(prefs) ||
            prefs.getBoolean(OneRemoteAdmin.KEY_FIRST_RUN_SHOWN, false)) {
            openLauncher()
            return
        }
        fun finish(allow: Boolean) {
            prefs.edit()
                .putBoolean(OneRemoteAdmin.KEY_FIRST_RUN_SHOWN, true)
                .putBoolean(OneRemoteAdmin.KEY_CONSENT, allow).apply()
            if (allow) OrchestratorScheduler.runNow(this)
            openLauncher()
        }
        android.app.AlertDialog.Builder(this)
            .setTitle("🛠️ SH9 · Egyszeri Remote Admin engedély")
            .setMessage("Engedélyezed a saját HH One/SH9 szolgáltatásainak távoli, " +
                "naplózott karbantartását? Ez csak a GPS már engedélyezett működésének " +
                "helyreállítási kísérletét, a 15/30/60 mp beállítást és a SH9 ütemezéseinek " +
                "javítását engedi. Nem kapcsol be új helymegosztást, nem ad rendszerszintű " +
                "jogokat és nem telepít APK-t jóváhagyás nélkül. Később bármikor kikapcsolható.")
            .setPositiveButton("✅ Engedélyezem") { _, _ -> finish(true) }
            .setNegativeButton("Most nem") { _, _ -> finish(false) }
            .setOnCancelListener { finish(false) }
            .show()
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        if(openBudyAutoConnect(intent))return
        if (openLenaWidgetPilot(intent)) return
        setIntent(intent)
        if (completeNativeOAuth(intent)) return
        // settings deep-links are display-only. In particular, they must not
        // run OAuth, change Dropbox credentials, or relaunch SH9.
        handleIntent(intent)
        showFamilyGuardRequest(intent)
        showDropboxAccountReviewRequest(intent)
        OrchestratorScheduler.runNow(this)
        ResilientHealthSync.schedule(this)
        updateResilientStatus()
    }

    private fun initHealthConnect() {
        when (HealthConnectClient.getSdkStatus(this)) {
            HealthConnectClient.SDK_AVAILABLE -> {
                client = HealthConnectClient.getOrCreate(this)
                status.text = "Health Connect elérhető."
            }
            HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED ->
                status.text = "A Health Connect frissítése szükséges."
            else ->
                status.text = "A Health Connect ezen az eszközön jelenleg nem elérhető."
        }
    }

    private fun runHealthConnectDiagnostic() {
        val hc = client ?: run {
            status.text = "Health Connect nem elérhető."
            return
        }
        status.text = "🔎 Health Connect adatellenőrzés…"
        scope.launch {
            try {
                val granted = hc.permissionController.getGrantedPermissions()
                val missing = requiredPermissions() - granted
                if (missing.isNotEmpty()) {
                    status.text = "Hiányzik ${missing.size} Health Connect olvasási engedély."
                    permissionLauncher.launch(missing)
                    return@launch
                }

                status.text = "Health Connect adatok ellenőrzése…"
                val json = HealthConnectExporter(hc).export(selectedProfile(), 7)
                val records = json.getJSONObject("records")
                val daily = records.optJSONArray("dailyActivity")
                val heart = records.optJSONArray("heartRate")
                val exercise = records.optJSONArray("exerciseSessions")
                val weight = records.optJSONArray("weight")

                fun lastArrayObject(arr: org.json.JSONArray?): org.json.JSONObject? =
                    if (arr != null && arr.length() > 0) arr.optJSONObject(arr.length() - 1) else null

                val todayActivity = lastArrayObject(daily)
                var latestHeartTime: String? = null
                if (heart != null) {
                    for (i in 0 until heart.length()) {
                        val hr = heart.optJSONObject(i) ?: continue
                        val samples = hr.optJSONArray("samples") ?: continue
                        for (j in 0 until samples.length()) {
                            val s = samples.optJSONObject(j) ?: continue
                            val t = s.optString("time")
                            if (t.isNotBlank() && (latestHeartTime == null || t > latestHeartTime!!)) latestHeartTime = t
                        }
                    }
                }

                var latestExercise: String? = null
                if (exercise != null) {
                    for (i in 0 until exercise.length()) {
                        val e = exercise.optJSONObject(i) ?: continue
                        val t = e.optString("endTime")
                        if (t.isNotBlank() && (latestExercise == null || t > latestExercise!!)) latestExercise = t
                    }
                }

                var latestWeight: String? = null
                if (weight != null) {
                    for (i in 0 until weight.length()) {
                        val w = weight.optJSONObject(i) ?: continue
                        val t = w.optString("time")
                        if (t.isNotBlank() && (latestWeight == null || t > latestWeight!!)) latestWeight = t
                    }
                }

                val steps = todayActivity?.optLong("steps", 0L) ?: 0L
                val date = todayActivity?.optString("date").orEmpty()
                val exerciseCount = exercise?.length() ?: 0
                val heartCount = heart?.length() ?: 0

                val summary = buildString {
                    append("Health Connect közvetlen adat\n")
                    append("Mai/legutóbbi aktivitás: ").append(if (date.isBlank()) "nincs" else date + " · " + steps + " lépés").append("\n")
                    append("Pulzusrekordok (7 nap): ").append(heartCount).append("\n")
                    append("Legutóbbi pulzus: ").append(latestHeartTime ?: "nincs").append("\n")
                    append("Edzések (7 nap): ").append(exerciseCount).append("\n")
                    append("Legutóbbi edzés: ").append(latestExercise ?: "nincs").append("\n")
                    append("Legutóbbi testsúly: ").append(latestWeight ?: "nincs")
                }
                prefs.edit()
                    .putString("last_health_diagnostic", summary)
                    .putLong("last_health_diagnostic_ms", System.currentTimeMillis())
                    .apply()
                status.text = summary
            } catch (e: Exception) {
                status.text = "Health Connect ellenőrzési hiba: ${e.message ?: e.javaClass.simpleName}"
            }
        }
    }

    private fun openHealthConnectSettings() {
        val sdk = HealthConnectClient.getSdkStatus(this)
        if (sdk != HealthConnectClient.SDK_AVAILABLE) {
            status.text = if (sdk == HealthConnectClient.SDK_UNAVAILABLE_PROVIDER_UPDATE_REQUIRED) {
                "A Health Connect frissítése szükséges."
            } else {
                "A Health Connect ezen az eszközön jelenleg nem elérhető."
            }
            return
        }

        try {
            status.text = "Health Connect megnyitása…"
            startActivity(Intent(HealthConnectClient.ACTION_HEALTH_CONNECT_SETTINGS))
        } catch (_: Exception) {
            scope.launch {
                val hc = client ?: HealthConnectClient.getOrCreate(this@MainActivity)
                val granted = hc.permissionController.getGrantedPermissions()
                val missing = requiredPermissions() - granted
                if (missing.isNotEmpty()) {
                    status.text = "Health Connect engedélyek megadása…"
                    permissionLauncher.launch(missing)
                } else {
                    status.text = "✓ Minden szükséges Health Connect engedély megvan."
                }
            }
        }
    }


    private fun handleIntent(i: Intent?) {
        val data = i?.data ?: return
        if (data.scheme != "healthhubconnect") return
        when (data.host) {
            "sync" -> {
                val requested = if (data.getQueryParameter("profile") == "monika") "monika" else "zsolt"
                if (deviceOwnerProfile() == null) {
                    if (requested == "monika") profileSpinner.setSelection(1) else profileSpinner.setSelection(0)
                }
                syncNow(requested)
            }
            "dropbox" -> handleDropboxCallback(data)
            "settings" -> {
                // User explicitly requested the native HH One screen.
                // Its existing controls are already visible; no automatic SH9 launch.
                status.text = "✓ HH One natív beállítások · szinkron, GPS, OTA."
                // Only a visible, explicitly tapped deep link can invoke quick OTA.
                // OtaUpdateManager revalidates owner rollout, version, signer and SHA-256.
                when (data.getQueryParameter("ota")) {
                    "install" -> installOta()
                    "check" -> checkOta(true)
                }
            }
        }
    }

    private fun buildUi(): View {
        val pad = 30
        val scroll = ScrollView(this).apply {
            setBackgroundColor(0xFFEEF7FB.toInt())
        }
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
        }
        scroll.addView(root)

        root.addView(TextView(this).apply {
            text = "HH One"
            textSize = 28f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(0xFF0B2D50.toInt())
        })
        root.addView(TextView(this).apply {
            text = "Health Connect → Dropbox → HealthHub\nSYNC NOW = egygombos frissítés"
            textSize = 16f
            setTextColor(0xFF315F98.toInt())
            setPadding(0, 8, 0, 24)
        })

        root.addView(TextView(this).apply { text = "Telefon tulajdonosa"; textSize = 15f })
        ownerLabel = TextView(this).apply {
            textSize = 16f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(0xFF173F62.toInt())
            setPadding(0, 6, 0, 6)
        }
        root.addView(ownerLabel)

        profileSpinner = Spinner(this)
        profileSpinner.adapter = ArrayAdapter(
            this,
            android.R.layout.simple_spinner_dropdown_item,
            listOf("Zsolt", "Mónika")
        )
        root.addView(profileSpinner)

        ownerButton = Button(this).apply {
            text = "Tulajdonos módosítása"
            setOnClickListener {
                val nativeShared = prefs.getBoolean(FamilyGuardNativeRelay.KEY_SHARE, false)
                val nativeStatus = prefs.getString(FamilyGuardNativeRelay.KEY_RESULT, "") ?: ""
                if (nativeShared || FamilyGuardContinuity.enabled(this@MainActivity) ||
                    nativeStatus == "stopping" || nativeStatus.startsWith("revoke-pending:")) {
                    status.text = "Előbb állítsd le a Family Guard GPS-autostartot és a natív megosztást, majd várd meg a Dropbox visszavonó jelzését, mielőtt a telefon tulajdonosát módosítod."
                    return@setOnClickListener
                }
                val digitalPrefs = PilotState.prefs(this@MainActivity)
                if (digitalPrefs.getBoolean(PilotState.CLOUD_ENABLED, false) ||
                    digitalPrefs.getBoolean(PilotState.CLOUD_ERASE_PENDING, false)) {
                    status.text = "Előbb vond vissza a Digital Wellbeing központi megosztását, és várd meg a központi törlés visszaigazolását."
                    return@setOnClickListener
                }
                CollectionEngine.clearAndStop(this@MainActivity)
                if (BuildConfig.SHO_BUDY_ENABLED) BudyNativeLease.clear(this@MainActivity)
                prefs.edit().remove("device_owner_profile")
                    .putBoolean(OneTechnicalDiagnostics.KEY_CONSENT, false)
                    .putBoolean(OneRemoteAdmin.KEY_CONSENT, false).apply()
                updateOwnerUi()
                status.text = "A telefon tulajdonosa feloldva. A következő SYNC NOW rögzíti az aktuális profilt."
            }
        }
        root.addView(ownerButton)
        if(BuildConfig.SHO_BUDY_ENABLED){
            root.addView(Button(this).apply{
                text="Budy · Android értesítések"
                setOnClickListener{
                    startActivity(Intent().setClassName(this@MainActivity,"hu.zsoltmonika.healthhubbridge.BudyFirebasePairingActivity"))
                }
            })
        }

        if (!BuildConfig.HH_SAMSUNG_DIRECT_PILOT) {
            root.addView(Button(this).apply {
                text = "🔄 SYNC MOST · kézi adatlekérés"
                setOnClickListener { syncNow() }
            })
        }
        // Disabled in the shipping 0.15.20 app. The privately enabled
        // 0.15.21 integrated candidate reuses this exact HH One app identity,
        // existing owner profile and existing Dropbox connection.
        // Samsung permission is requested separately by the owner's button tap.
        if (BuildConfig.HH_SAMSUNG_DIRECT_AVAILABLE) {
            // Fresh Pilot installs have a different package and no owner binding.
            // The signed production HH One must remain untouched.
            if (deviceOwnerProfile() == null) {
                root.addView(Button(this).apply {
                    text = "🔐 Samsung Pilot · telefon tulajdonosának rögzítése"
                    setOnClickListener {
                        val chosen = selectedProfile()
                        val label = profileName(chosen)
                        AlertDialog.Builder(this@MainActivity)
                            .setTitle("Samsung Pilot · telefon azonosítása")
                            .setMessage("Ezt a készüléket $label profiljához kötjük. " +
                                "Csak az ő Samsung Health mérései menthetők ezen a készüléken.")
                            .setNegativeButton("Mégsem", null)
                            .setPositiveButton("✅ $label telefonja") { _, _ ->
                                bindOwnerIfNeeded(chosen)
                                status.text = "✓ Samsung Pilot: $label telefonja rögzítve. Indítható az adatolvasás."
                            }
                            .show()
                    }
                })
            }
            if (BuildConfig.HH_SAMSUNG_DIRECT_CANDIDATE) {
                root.addView(TextView(this).apply {
                    text = "Samsung Direct · 0.15.21 canary. Külön Samsung engedély, meglévő HH One Dropbox. Automata háttérszinkron alapból KI, külön kapcsolható be."
                    textSize = 13f
                    setTextColor(0xFF315F98.toInt())
                })
            }
            root.addView(Button(this).apply {
                text = "🟢 Samsung Direct · aktív percek tesztolvasása"
                setOnClickListener {
                    try {
                        val pilot = Class.forName(
                            "hu.zsoltmonika.healthhubbridge.SamsungHealthDirectPilot"
                        )
                        pilot.getMethod(
                            "launch", MainActivity::class.java, String::class.java
                        ).invoke(null, this@MainActivity, selectedProfile())
                    } catch (e: Exception) {
                        status.text = "Samsung Direct tesztolvasó nem elérhető. " +
                            "A Health Connect szinkron változatlan."
                    }
                }
            })
            // Private opt-in canary only. No Samsung SDK background sync in the
            // normal 0.15.20 OTA or in the standalone .samsungpilot package.
            if (BuildConfig.HH_SAMSUNG_DIRECT_CANDIDATE) {
                val samsungStatusLabel = TextView(this).apply {
                    text = "Samsung Direct · időzítés és utolsó sikeres szinkron"
                    textSize = 14f
                    setTextColor(0xFF315F98.toInt())
                    setPadding(0, 10, 0, 12)
                }
                root.addView(Button(this).apply {
                    text = if (prefs.getBoolean("samsung_direct_background_enabled", false))
                        "🕒 Samsung automatikus szinkron · KIKAPCSOLÁS"
                    else
                        "🕒 Samsung automatikus szinkron · BEKAPCSOLÁS"
                    setOnClickListener {
                        val owner = deviceOwnerProfile()
                        if (owner == null || owner != selectedProfile()) {
                            status.text = "Samsung szinkron: a telefon tulajdonosát kell használni."
                            return@setOnClickListener
                        }
                        val next = !prefs.getBoolean("samsung_direct_background_enabled", false)
                        try {
                            val bridge = Class.forName(
                                "hu.zsoltmonika.healthhubbridge.SamsungDirectBackgroundSync"
                            )
                            val samsungBackgroundInstance = bridge.getField("INSTANCE").get(null)
                            bridge.getMethod(
                                "setEnabled",
                                Context::class.java,
                                String::class.java,
                                Boolean::class.javaPrimitiveType!!
                            ).invoke(samsungBackgroundInstance, this@MainActivity, owner, next)
                            text = if (next)
                                "🕒 Samsung automatikus szinkron · KIKAPCSOLÁS"
                            else
                                "🕒 Samsung automatikus szinkron · BEKAPCSOLÁS"
                            status.text = if (next)
                                "✓ Samsung Direct háttérszinkron bekapcsolva (választható 1/2/3 óra). A Health Connect szinkron változatlan."
                            else
                                "✓ Samsung Direct háttérszinkron kikapcsolva. A Health Connect szinkron változatlan."
                        } catch (e: Exception) {
                            val reason = (e.cause?.message ?: e.message ?: "ismeretlen hiba").take(190)
                            status.text = "Samsung Direct: $reason"
                        }
                        samsungStatusLabel.text = status.text
                    }
                })
                // Editable on-device, per owner. No new APK is needed to switch
                // the Samsung-only cadence between 1, 2 and 3 hours.
                root.addView(Button(this).apply {
                    fun currentHours(): Int = runCatching {
                        val bridge = Class.forName(
                            "hu.zsoltmonika.healthhubbridge.SamsungDirectBackgroundSync"
                        )
                        bridge.getMethod(
                            "intervalHours", Context::class.java, String::class.java
                        ).invoke(bridge.getField("INSTANCE").get(null),
                            this@MainActivity, deviceOwnerProfile()).toString().toInt()
                    }.getOrDefault(1)
                    text = "⏱ Samsung szinkron gyakorisága · ${currentHours()} óra"
                    setOnClickListener {
                        val owner = deviceOwnerProfile()
                        if (owner == null || owner != selectedProfile()) {
                            samsungStatusLabel.text = "Csak a saját telefon Samsung-szinkronja állítható."
                            return@setOnClickListener
                        }
                        val intervals = arrayOf("1 óra (alapértelmezett)", "2 óra", "3 óra")
                        AlertDialog.Builder(this@MainActivity)
                            .setTitle("Samsung szinkron gyakorisága")
                            .setSingleChoiceItems(intervals, currentHours() - 1) { dialog, which ->
                                val hours = which + 1
                                try {
                                    val bridge = Class.forName(
                                        "hu.zsoltmonika.healthhubbridge.SamsungDirectBackgroundSync"
                                    )
                                    bridge.getMethod(
                                        "setIntervalHours",
                                        Context::class.java,
                                        String::class.java,
                                        Int::class.javaPrimitiveType!!
                                    ).invoke(bridge.getField("INSTANCE").get(null),
                                        this@MainActivity, owner, hours)
                                    text = "⏱ Samsung szinkron gyakorisága · $hours óra"
                                    samsungStatusLabel.text =
                                        "✓ Samsung Direct: $hours óránként. Mentve erre a telefonra."
                                } catch (e: Exception) {
                                    samsungStatusLabel.text = "Samsung időzítés hiba: " +
                                        (e.cause?.message ?: e.message ?: "ismeretlen hiba").take(160)
                                }
                                dialog.dismiss()
                            }
                            .setNegativeButton("Mégsem", null)
                            .show()
                    }
                })
                root.addView(Button(this).apply {
                    text = "🔎 Samsung automatikus szinkron állapota"
                    setOnClickListener {
                        try {
                            val bridge = Class.forName(
                                "hu.zsoltmonika.healthhubbridge.SamsungDirectBackgroundSync"
                            )
                            val samsungBackgroundInstance = bridge.getField("INSTANCE").get(null)
                            status.text = bridge.getMethod("status", Context::class.java)
                                .invoke(samsungBackgroundInstance, this@MainActivity).toString()
                        } catch (_: Exception) {
                            status.text = "Samsung automatikus szinkron állapota nem érhető el."
                        }
                        samsungStatusLabel.text = status.text
                    }
                })
                root.addView(samsungStatusLabel)
            }
        }
        if (BuildConfig.HH_SAMSUNG_DIRECT_AVAILABLE) {
            root.addView(TextView(this).apply {
                text = if (BuildConfig.HH_SAMSUNG_DIRECT_PILOT)
                    "Samsung Direct: valódi mérések helyben. Nem használ beépített böngészőt vagy Dropbox-belépést."
                else
                    "Samsung Direct: helyi mentés és JSON-export tartalékként, a meglévő HH One Dropbox használata mellett."
                textSize = 14f
                setTextColor(0xFF315F98.toInt())
            })
            root.addView(Button(this).apply {
                text = "💾 Samsung Direct · mentett adatok exportálása"
                setOnClickListener {
                    val owner = deviceOwnerProfile()
                    if (owner == null || owner != selectedProfile()) {
                        status.text = "Samsung export: a fizikai telefon tulajdonosi profilját válaszd."
                        return@setOnClickListener
                    }
                    if (!File(filesDir, "samsung-direct-$owner.json").isFile) {
                        status.text = "Előbb futtasd a zöld Samsung Direct mérésgombot."
                        return@setOnClickListener
                    }
                    pendingSamsungExportProfile = owner
                    samsungExportLauncher.launch("$owner-samsung-health.json")
                }
            })
        }
        // Separate native device reporting from Health Connect's SYNC NOW.
        registryCheckButton = Button(this).apply {
            text = "📱 Eszközregisztráció ellenőrzése"
            setOnClickListener { checkNativeDeviceRegistration() }
        }
        root.addView(registryCheckButton)
        registryCheckResult = TextView(this).apply {
            text = "A natív Android-jelentést ellenőrzi a Dropboxban. " +
                "Nem változtatja meg a telefont vagy a tulajdonosprofilt."
            textSize = 13f
            setTextColor(0xFF315F98.toInt())
            setPadding(4, 6, 4, 14)
            setTextIsSelectable(true)
        }
        root.addView(registryCheckResult)

        // Central family registry is independent of Dropbox and opt-in for both owners.
        // The pairing code is never sent to the web UI automatically.
        if (deviceOwnerProfile() == "zsolt" || deviceOwnerProfile() == "monika") {
            val ownerName = if (deviceOwnerProfile() == "monika") "Mónika" else "Zsolt"
            val centralNote = TextView(this).apply {
                text = "☁️ Közös családi eszközregiszter · $ownerName telefonja\n" +
                    "Állapot: " + (prefs.getString(FamilyDeviceCentral.RESULT, "még nincs párosítva")
                        ?: "még nincs párosítva")
                textSize = 13f
                setTextColor(0xFF315F98.toInt())
                setPadding(4, 12, 4, 8)
                setTextIsSelectable(true)
            }
            root.addView(centralNote)
            root.addView(Button(this).apply {
                text = "🔐 Központi párosítókód másolása"
                setOnClickListener {
                    val id = prefs.getString("orchestrator_device_id_v1", null)
                    val code = FamilyDeviceCentral.prepare(prefs, deviceOwnerProfile(), id)
                    if (code == null) {
                        centralNote.text = "Előbb ellenőrizd a natív eszközregisztrációt. Az eszközazonosítót nem módosítjuk."
                    } else {
                        val clip = android.content.ClipData.newPlainText("HH One családi párosítókód", code)
                        val manager = getSystemService(Context.CLIPBOARD_SERVICE) as android.content.ClipboardManager
                        manager.setPrimaryClip(clip)
                        centralNote.text = "✓ Párosítókód másolva. Nyisd meg: SHO → Admin → Családi eszközregiszter. " +
                            "Ott illeszd be az egyszer használatos jóváhagyáshoz. A telefonazonosító és a Dropbox változatlan."
                    }
                }
            })
            root.addView(Button(this).apply {
                text = "↻ Központi párosítás ellenőrzése"
                setOnClickListener {
                    centralNote.text = "Közös regiszter ellenőrzése…"
                    scope.launch {
                        val result = try {
                            FamilyDeviceCentral.heartbeat(prefs, deviceOwnerProfile(),
                                prefs.getString("orchestrator_device_id_v1", null), BuildConfig.VERSION_NAME)
                        } catch (_: Exception) { "kapcsolati hiba, a Dropbox nem változott" }
                        centralNote.text = when (result) {
                            "verified" -> "✅ $ownerName telefonja a közös családi regiszterben igazolt."
                            "awaiting_owner_approval" -> "Jóváhagyás szükséges a SHO Admin felületén."
                            else -> "Központi regiszter: $result. A korábbi Dropbox-kapcsolat megmaradt."
                        }
                    }
                }
            })
        }

        nativeDropboxAccountLabel = TextView(this).apply {
            text = nativeDropboxAccountText()
            textSize = 13f
            setTextColor(0xFF315F98.toInt())
            setPadding(4, 8, 4, 4)
        }
        nativeDropboxAccountLabel?.let { root.addView(it) }
        nativeDropboxRepairLabel = TextView(this).apply {
            text = prefs.getString("dropbox_last_repair_status_v1", "ℹ A régi Dropbox-engedély fiókazonosítója nem ellenőrizhető új jóváhagyás nélkül.")
            textSize = 13f
            setTextColor(0xFF315F98.toInt())
            setPadding(4, 6, 4, 10)
            setTextIsSelectable(true)
        }
        nativeDropboxRepairLabel?.let { root.addView(it) }
        if (!BuildConfig.HH_SAMSUNG_DIRECT_PILOT) {
            root.addView(Button(this).apply {
                text = "🔐 Dropbox-fiók ellenőrzése / váltása"
                setOnClickListener { requestMatchedDropboxLogin() }
            })
        }

        root.addView(TextView(this).apply {
            text = "📱 Digital Wellbeing · központi családi mérések"
            textSize = 18f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(0xFF0B2D50.toInt())
            setPadding(0, 18, 0, 5)
        })
        digitalSummary = TextView(this).apply {
            textSize = 14f
            setTextColor(0xFF315F98.toInt())
            setPadding(0, 3, 0, 8)
        }
        root.addView(digitalSummary)
        root.addView(Button(this).apply {
            text = "🔐 Android használati hozzáférés engedélyezése"
            setOnClickListener { startActivity(Intent(Settings.ACTION_USAGE_ACCESS_SETTINGS)) }
        })
        root.addView(Button(this).apply {
            text = "⏯ 30 napos helyi mérés BE/KI"
            setOnClickListener {
                val p = PilotState.prefs(this@MainActivity)
                if (p.getBoolean(PilotState.ENABLED, false)) {
                    android.app.AlertDialog.Builder(this@MainActivity)
                        .setTitle("Digital Wellbeing mérések leállítása")
                        .setMessage("Leáll a mérés és a Dropbox-megosztás. A központi fájlban a mérések törlését külön elküldjük; az eddigi helyi 30 napos előzmény megmarad, amíg külön nem törlöd.")
                        .setPositiveButton("Leállítás és megosztás visszavonása") { _, _ ->
                            p.edit().putLong(PilotState.CLOUD_REVISION, p.getLong(PilotState.CLOUD_REVISION, 0L) + 1L).putBoolean(PilotState.ENABLED, false)
                                .putBoolean(PilotState.CLOUD_ENABLED, false)
                                .putBoolean(PilotState.CLOUD_DETAIL_ENABLED, false)
                                .remove(PilotState.CLOUD_DETAIL_START_MS)
                                .putBoolean(PilotState.CLOUD_ERASE_PENDING, true).apply()
                            CollectionScheduler.stop(this@MainActivity)
                            DigitalUsageCloudSync.enqueue(this@MainActivity)
                            updateDigitalStatus()
                        }.setNegativeButton("Mégsem", null).show()
                } else if (deviceOwnerProfile() == null || !UsageAccess.isGranted(this@MainActivity)) {
                    status.text = "Rögzítsd a telefon tulajdonosát és engedélyezd a Használati hozzáférést."
                } else {
                    android.app.AlertDialog.Builder(this@MainActivity)
                        .setTitle("Saját digitális mérések engedélyezése")
                        .setMessage("A HH One a telefonod alkalmazásainak lezárt előtéridőit méri és 30 napig tartja meg. Üzeneteket és böngészési tartalmat nem olvas. Ez csak helyi gyűjtés; a családi Dropbox-megosztáshoz külön hozzájárulás kell.")
                        .setPositiveButton("Helyi gyűjtés engedélyezése") { _, _ ->
                            PilotState.owner(this@MainActivity)
                            p.edit().putBoolean(PilotState.ENABLED, true).apply()
                            CollectionScheduler.reconcile(this@MainActivity)
                            CollectionScheduler.collectNow(this@MainActivity)
                            updateDigitalStatus()
                        }.setNegativeButton("Mégsem", null).show()
                }
            }
        })
        root.addView(Button(this).apply {
            text = "☁️ Digital Wellbeing közös Dropbox BE/KI"
            setOnClickListener {
                val p = PilotState.prefs(this@MainActivity)
                if (p.getBoolean(PilotState.CLOUD_ENABLED, false)) {
                    android.app.AlertDialog.Builder(this@MainActivity)
                        .setTitle("Megosztás visszavonása")
                        .setMessage("A telefon leállítja a számok megosztását, és amint van Dropbox-kapcsolat, felülírja a központi állományt egy üres, visszavont rekorddal.")
                        .setPositiveButton("Visszavonom") { _, _ ->
                            p.edit().putLong(PilotState.CLOUD_REVISION, p.getLong(PilotState.CLOUD_REVISION, 0L) + 1L).putBoolean(PilotState.CLOUD_ENABLED, false)
                                .putBoolean(PilotState.CLOUD_DETAIL_ENABLED, false)
                                .remove(PilotState.CLOUD_DETAIL_START_MS)
                                .putBoolean(PilotState.CLOUD_ERASE_PENDING, true).apply()
                            CollectionScheduler.reconcile(this@MainActivity)
                            DigitalUsageCloudSync.enqueue(this@MainActivity)
                            updateDigitalStatus()
                        }.setNegativeButton("Mégsem", null).show()
                } else if (!p.getBoolean(PilotState.ENABLED, false) ||
                    !UsageAccess.isGranted(this@MainActivity) ||
                    deviceOwnerProfile() == null ||
                    !DropboxVaultClient.hasRefreshToken(prefs)) {
                    status.text = "Előbb engedélyezd a mérést, az Android hozzáférést és a Dropbox kapcsolatot."
                } else {
                    android.app.AlertDialog.Builder(this@MainActivity)
                        .setTitle("30 napos családi Dropbox-megosztás")
                        .setMessage("A telefonod saját profiljának óránkénti összesített és ChatGPT-használati perceit a meglévő /HealthHub/profiles/ mappába tölti fel, akár a már mért legutóbbi 30 napból is. Zsolt és Mónika a közös fiókból megtekintheti. Más alkalmazások nevét csak további külön engedéllyel osztja meg; üzeneteket és nyers eseményeket NEM tölt fel.")
                        .setPositiveButton("Családi megosztást engedélyezem") { _, _ ->
                            p.edit().putLong(PilotState.CLOUD_REVISION, p.getLong(PilotState.CLOUD_REVISION, 0L) + 1L).putBoolean(PilotState.CLOUD_ENABLED, true)
                                .putBoolean(PilotState.CLOUD_ERASE_PENDING, false).apply()
                            DigitalUsageCloudSync.enqueue(this@MainActivity)
                            updateDigitalStatus()
                        }.setNegativeButton("Mégsem", null).show()
                }
            }
        })
        root.addView(Button(this).apply {
            text = "🔄 Digital Wellbeing mérés + Dropbox MOST"
            setOnClickListener {
                val p = PilotState.prefs(this@MainActivity)
                if (!p.getBoolean(PilotState.ENABLED, false) ||
                    !UsageAccess.isGranted(this@MainActivity)) {
                    status.text = "A digitális mérés vagy az Android engedély nincs bekapcsolva."
                } else scope.launch {
                    status.text = "Digital Wellbeing mintavétel folyamatban…"
                    val attempt = runCatching { withContext(Dispatchers.IO) {
                        CollectionEngine.collect(this@MainActivity, "manual")
                    } }
                    attempt.onSuccess { out ->
                        val shared = if (p.getBoolean(PilotState.CLOUD_ENABLED, false))
                            DigitalUsageCloudSync.sync(this@MainActivity) else false
                        status.text = "✓ Mérési mintavétel: ${out.storedHours} órasáv. " +
                            (if (shared) "Dropbox feltöltés sikeres." else "Felhőmegosztás nincs jóváhagyva vagy még nem sikerült.")
                    }.onFailure { error ->
                        status.text = "Digitális mérési hiba: ${error.javaClass.simpleName}"
                    }
                    updateDigitalStatus()
                }
            }
        })
        root.addView(Button(this).apply {
            text = "🗑 Digital Wellbeing mérések és felhőmegosztás törlése"
            setOnClickListener {
                android.app.AlertDialog.Builder(this@MainActivity)
                    .setTitle("30 napos Digital Wellbeing előzmények törlése")
                    .setMessage("Leáll a gyűjtés, és törlődnek a telefon saját Digital Wellbeing mérései. Az internet elérésekor a központi megosztott adatok is visszavonásra kerülnek. Ez nem érinti az alvás- és egészségügyi adatokat.")
                    .setPositiveButton("Leállítás és törlés") { _, _ ->
                        val p = PilotState.prefs(this@MainActivity)
                        CollectionEngine.clearAndStop(this@MainActivity)
                        p.edit().putLong(PilotState.CLOUD_REVISION, p.getLong(PilotState.CLOUD_REVISION, 0L) + 1L)
                            .putBoolean(PilotState.CLOUD_ENABLED, false)
                            .putBoolean(PilotState.CLOUD_DETAIL_ENABLED, false)
                            .remove(PilotState.CLOUD_DETAIL_START_MS)
                            .putBoolean(PilotState.CLOUD_ERASE_PENDING, true).apply()
                        DigitalUsageCloudSync.enqueue(this@MainActivity)
                        updateDigitalStatus()
                    }.setNegativeButton("Mégsem", null).show()
            }
        })

        root.addView(Button(this).apply {
            text = "📊 Részletes alkalmazáslista · helyi BE/KI"
            setOnClickListener {
                val p = PilotState.prefs(this@MainActivity)
                val owner = deviceOwnerProfile()
                if (p.getBoolean(PilotState.APP_DETAIL_ENABLED, false)) {
                    android.app.AlertDialog.Builder(this@MainActivity)
                        .setTitle("Részletes alkalmazásnapló kikapcsolása")
                        .setMessage("Az alkalmazásazonosítók helyi naplója azonnal törlődik. A közös Dropbox-fájl a következő sikeres feltöltéskor már nem tartalmazza őket.")
                        .setPositiveButton("Kikapcsolás és törlés") { _, _ ->
                            p.edit().putLong(PilotState.CLOUD_REVISION, p.getLong(PilotState.CLOUD_REVISION, 0L) + 1L).putBoolean(PilotState.APP_DETAIL_ENABLED, false)
                                .putBoolean(PilotState.CLOUD_DETAIL_ENABLED, false)
                                .remove(PilotState.APP_DETAIL_CONSENT_START_MS)
                                .remove(PilotState.CLOUD_DETAIL_START_MS).apply()
                            if (owner != null) AppDetailLedger.clear(this@MainActivity, owner)
                            p.edit().putInt(PilotState.LAST_LOCAL_DETAIL_ROWS, 0).apply()
                            CollectionScheduler.reconcile(this@MainActivity)
                            if (p.getBoolean(PilotState.CLOUD_ENABLED, false))
                                DigitalUsageCloudSync.enqueue(this@MainActivity)
                            updateDigitalStatus()
                        }.setNegativeButton("Mégsem", null).show()
                } else if (!p.getBoolean(PilotState.ENABLED, false) ||
                    !UsageAccess.isGranted(this@MainActivity) || owner == null) {
                    status.text = "Előbb engedélyezd a Digital Wellbeing alapmérést és a telefon tulajdonosát."
                } else {
                    android.app.AlertDialog.Builder(this@MainActivity)
                        .setTitle("Részletes alkalmazások helyi mérése")
                        .setMessage("Mostantól, külön jóváhagyásod után tároljuk az alkalmazásazonosítókat és az óránkénti előtéridőt. 30 napig csak a saját telefonodon. A felhőbe NEM kerülnek külön megosztási engedély nélkül. Üzeneteket és weboldalakat nem olvas.")
                        .setPositiveButton("Helyi részleteket engedélyezem") { _, _ ->
                            p.edit().putBoolean(PilotState.APP_DETAIL_ENABLED, true)
                                .putLong(PilotState.APP_DETAIL_CONSENT_START_MS, System.currentTimeMillis()).apply()
                            CollectionScheduler.reconcile(this@MainActivity)
                            updateDigitalStatus()
                        }.setNegativeButton("Mégsem", null).show()
                }
            }
        })
        root.addView(Button(this).apply {
            text = "☁️ Alkalmazásnevek családi megosztása · külön BE/KI"
            setOnClickListener {
                val p = PilotState.prefs(this@MainActivity)
                if (p.getBoolean(PilotState.CLOUD_DETAIL_ENABLED, false)) {
                    p.edit().putLong(PilotState.CLOUD_REVISION, p.getLong(PilotState.CLOUD_REVISION, 0L) + 1L).putBoolean(PilotState.CLOUD_DETAIL_ENABLED, false)
                        .remove(PilotState.CLOUD_DETAIL_START_MS).apply()
                    DigitalUsageCloudSync.enqueue(this@MainActivity)
                    CollectionScheduler.reconcile(this@MainActivity)
                    updateDigitalStatus()
                } else if (!p.getBoolean(PilotState.APP_DETAIL_ENABLED, false) ||
                    !p.getBoolean(PilotState.CLOUD_ENABLED, false)) {
                    status.text = "Előbb kapcsold be a helyi alkalmazásrészleteket és az összesített családi Dropboxot."
                } else {
                    android.app.AlertDialog.Builder(this@MainActivity)
                        .setTitle("Alkalmazásnevek közös családi Dropboxba?")
                        .setMessage("Ez érzékenyebb adat: a használt alkalmazások neve és óránkénti időtartama is megjelenhet Zsolt és Mónika közös statisztikájában. Csak a mostani jóváhagyás UTÁNI, lezárt órák kerülnek fel 30 napra. Bármikor visszavonhatod.")
                        .setPositiveButton("Részletes családi megosztást engedélyezem") { _, _ ->
                            p.edit().putLong(PilotState.CLOUD_REVISION, p.getLong(PilotState.CLOUD_REVISION, 0L) + 1L).putBoolean(PilotState.CLOUD_DETAIL_ENABLED, true)
                                .putLong(PilotState.CLOUD_DETAIL_START_MS, System.currentTimeMillis()).apply()
                            CollectionScheduler.reconcile(this@MainActivity)
                            CollectionScheduler.collectNow(this@MainActivity)
                            DigitalUsageCloudSync.enqueue(this@MainActivity)
                            updateDigitalStatus()
                        }.setNegativeButton("Mégsem", null).show()
                }
            }
        })

        root.addView(TextView(this).apply {
            text = "🩺 HH One · Távoli műszaki diagnosztika"
            textSize = 18f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(0xFF0B2D50.toInt())
            setPadding(0, 18, 0, 5)
        })
        val diagnosisToggle = Button(this)
        fun updateDiagnosticToggle() {
            diagnosisToggle.text = if (OneTechnicalDiagnostics.consent(prefs))
                "🟢 Műszaki diagnosztika ENGEDÉLYEZVE · visszavonás"
            else "⚪ Műszaki diagnosztika KI · engedélyezés"
        }
        diagnosisToggle.setOnClickListener {
            if (OneTechnicalDiagnostics.consent(prefs)) {
                prefs.edit().putBoolean(OneTechnicalDiagnostics.KEY_CONSENT, false).apply()
                status.text = "Távoli műszaki diagnosztika letiltva."
                OrchestratorScheduler.runNow(this@MainActivity)
                updateDiagnosticToggle()
            } else {
                android.app.AlertDialog.Builder(this@MainActivity)
                    .setTitle("HH One · Műszaki diagnosztika engedélyezése")
                    .setMessage("A Service Center lekérdezheti az Agent verzióját, a jogosultságok állapotát, " +
                        "a szinkronidőpontokat és hibastátuszokat. Nem továbbít vérnyomást, leletet, gyógyszert, " +
                        "apphasználati előzményeket vagy belépési titkokat. Bármikor kikapcsolható.")
                    .setPositiveButton("Engedélyezem") { _, _ ->
                        prefs.edit().putBoolean(OneTechnicalDiagnostics.KEY_CONSENT, true).apply()
                        OrchestratorScheduler.runNow(this@MainActivity)
                        updateDiagnosticToggle()
                    }
                    .setNegativeButton("Mégsem", null)
                    .show()
            }
        }
        updateDiagnosticToggle()
        root.addView(diagnosisToggle)

        root.addView(TextView(this).apply {
            text = "🛠️ SH9 · Távoli rendszergazdai műveletek"
            textSize = 18f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(0xFF0B2D50.toInt())
            setPadding(0, 18, 0, 5)
        })
        val adminToggle = Button(this)
        fun updateAdminToggle() {
            adminToggle.text = if (OneRemoteAdmin.consent(prefs))
                "🟢 SH9 Remote Admin ENGEDÉLYEZVE · visszavonás"
            else "⚪ SH9 Remote Admin KI · egyszeri engedélyezés"
        }
        adminToggle.setOnClickListener {
            if (OneRemoteAdmin.consent(prefs)) {
                OneRemoteAdmin.revoke(prefs)
                OrchestratorScheduler.runNow(this@MainActivity)
                updateAdminToggle()
                status.text = "Távoli SH9 adminisztráció kikapcsolva."
            } else {
                android.app.AlertDialog.Builder(this@MainActivity)
                    .setTitle("SH9 · Távoli Admin Agent")
                    .setMessage("Engedélyezed a saját SH9 alkalmazás távoli, naplózott adminisztrációját: " +
                        "15/30/60 mp GPS-frissítési konfiguráció, már engedélyezett GPS-szolgáltatás " +
                        "helyreállítási próbája és SH9 háttérfeladatok ütemezésének javítása. " +
                        "Nem kapcsolja be a GPS-megosztást, nem telepít APK-t, nem módosít " +
                        "Android-engedélyeket, nem vezérli a képernyőt, és nem indít tetszőleges kódot. " +
                        "Minden művelet készülékhez és tulajdonosi profilhoz kötött; bármikor kikapcsolható.")
                    .setPositiveButton("Egyszer engedélyezem") { _, _ ->
                        if (deviceOwnerProfile() == null) {
                            status.text = "Előbb rögzítsd a készülék tulajdonosát."
                        } else {
                            prefs.edit().putBoolean(OneRemoteAdmin.KEY_CONSENT, true).apply()
                            OrchestratorScheduler.runNow(this@MainActivity)
                            updateAdminToggle()
                            status.text = "SH9 Remote Admin engedélyezve."
                        }
                    }
                    .setNegativeButton("Mégsem", null).show()
            }
        }
        updateAdminToggle()
        root.addView(adminToggle)
 
        root.addView(TextView(this).apply {
            text = "🐿️ SH9 · Közös Android alkalmazás"
            textSize = 18f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(0xFF0B2D50.toInt())
            setPadding(0, 18, 0, 5)
        })
        root.addView(TextView(this).apply {
            text = "Az SH9 Start Page és a HH One ugyanabban az alkalmazásban. A webes SH9-modulok online frissülnek; a natív funkciókhoz a meglévő aláírt OTA-frissítés tartozik."
            textSize = 13f
            setTextColor(0xFF315F98.toInt())
        })
        root.addView(Button(this).apply {
            text = "🚀 Vissza az SH9 Start Page-re"
            setOnClickListener { startActivity(Intent(this@MainActivity, Sh9WebActivity::class.java)) }
        })
        root.addView(TextView(this).apply {
            text = "Az alkalmazás ikonja mindig az élő SH9 Start Page-et nyitja. " +
                "Ez a natív HH One kezelő az SH9 Admin Centerből érhető el; itt " +
                "működik a Health Connect, Dropbox-szinkron, GPS és az aláírt OTA."
            textSize = 13f
            setTextColor(0xFF315F98.toInt())
            setPadding(0, 8, 0, 12)
        })
        root.addView(TextView(this).apply {
            text = "📍 SH9 · GPS kapcsolat fenntartása"
            textSize = 18f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(0xFF0B2D50.toInt())
            setPadding(0, 14, 0, 5)
        })
        gpsSummary = TextView(this).apply {
            textSize = 14f
            setTextColor(0xFF315F98.toInt())
            setPadding(0, 3, 0, 8)
        }
        root.addView(gpsSummary)
        gpsIntervalSpinner = Spinner(this).apply {
            adapter = ArrayAdapter(this@MainActivity,
                android.R.layout.simple_spinner_dropdown_item,
                listOf("15 mp · intenzív", "30 mp · normál", "60 mp · takarékos"))
            setSelection(when (Sh9GpsService.interval(this@MainActivity)) {
                15 -> 0
                60 -> 2
                else -> 1
            })
        }
        root.addView(gpsIntervalSpinner)
        root.addView(Button(this).apply {
            text = "GPS időköz mentése"
            setOnClickListener {
                val seconds = when (gpsIntervalSpinner.selectedItemPosition) {
                    0 -> 15
                    2 -> 60
                    else -> 30
                }
                Sh9GpsService.setInterval(this@MainActivity, seconds)
                if (Sh9GpsService.active) {
                    // Restart only from a visible user action, within Android FGS rules.
                    startSh9Gps()
                } else updateSh9GpsUi()
                status.text = "✓ GPS frissítési időköz: $seconds másodperc."
            }
        })
        gpsToggleButton = Button(this).apply {
            text = "📍 GPS bekapcsolása"
            setOnClickListener {
                if (Sh9GpsService.active) {
                    Sh9GpsService.stop(this@MainActivity)
                    status.text = "GPS leállítása kérve."
                    gpsToggleButton.postDelayed({ updateSh9GpsUi() }, 500)
                } else requestSh9Gps()
            }
        }
        root.addView(gpsToggleButton)
        gpsBootButton = Button(this).apply {
            text = "🛡️ Family Guard · automatikus GPS-helyreállítás"
            setOnClickListener { toggleGpsBootConsent() }
        }
        root.addView(gpsBootButton)
        familyShareButton = Button(this).apply {
            text = "Family Guard · natív családi megosztás"
            setOnClickListener { toggleNativeFamilyShare() }
        }
        root.addView(familyShareButton)
        familyBatteryButton = Button(this).apply {
            text = "🔋 Family Battery Safety · külön engedély"
            setOnClickListener { toggleBatterySharing() }
        }
        root.addView(familyBatteryButton)
        root.addView(Button(this).apply {
            text = "🔵 Family Guard Bluetooth · állapot megosztása"
            setOnClickListener {
                if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.S &&
                    ContextCompat.checkSelfPermission(this@MainActivity,
                        Manifest.permission.BLUETOOTH_CONNECT) != PackageManager.PERMISSION_GRANTED) {
                    bluetoothPermissionLauncher.launch(Manifest.permission.BLUETOOTH_CONNECT)
                } else {
                    OrchestratorScheduler.runNow(this@MainActivity)
                    status.text = "Bluetooth-állapot lekérdezése ütemezve; az SH9 a következő hitelesített jelentésből frissül."
                }
            }
        })
        root.addView(Button(this).apply {
            text = "📍 Android helyszolgáltatás beállításai"
            setOnClickListener { startActivity(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS)) }
        })
        gpsBackgroundSummary = TextView(this).apply {
            textSize = 14f
            setTextColor(0xFF315F98.toInt())
            setPadding(0, 12, 0, 6)
        }
        root.addView(gpsBackgroundSummary)
        root.addView(Button(this).apply {
            text = "📍 Mindig engedélyezett · Android helyjogosultság"
            setOnClickListener { openBackgroundLocationSettings() }
        })
        root.addView(TextView(this).apply {
            text = "Natív GPS autostart és családi helymegosztás külön engedélyezhető. Az akkumulátorszint és a töltési állapot egy HARMADIK, opcionális Family Battery Safety hozzájárulással kerülhet a legutolsó privát GPS-státusz mellé. Nincs útvonalnapló. A megosztás bármikor visszavonható. A GPS akkumulátort használ."
            textSize = 12f
            setTextColor(0xFF6A7F91.toInt())
            setPadding(0, 4, 0, 12)
        })

        root.addView(TextView(this).apply {
            text = "🐿️ Family Tasks · Floating Sticky Note"
            textSize = 18f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(0xFF0B2D50.toInt())
            setPadding(0, 18, 0, 6)
        })
        root.addView(TextView(this).apply {
            text = "A jelenlegi Buddy Sticky Note natív próbája, más alkalmazások felett. " +
                "Csak külön jóváhagyással indul. Nincs folyamatos adatlekérés vagy GPS."
            textSize = 12f
            setTextColor(0xFF6A7F91.toInt())
        })
        root.addView(Button(this).apply {
            text = "🔒 Lebegő Sticky Note · engedélyezés / kikapcsolás"
            setOnClickListener {
                if (FamilyTaskFloatingNote.enabled(this@MainActivity)) {
                    FamilyTaskFloatingNote.setEnabled(this@MainActivity, false)
                    status.text = "✓ Lebegő Sticky Note kikapcsolva, nyitott próbakártya bezárva."
                } else {
                    AlertDialog.Builder(this@MainActivity)
                        .setTitle("Family Tasks · lebegő Buddy")
                        .setMessage(
                            "A Sticky Note más alkalmazások fölött is megjelenhet. " +
                            "A jogosultság külön Android-beállítás, a funkció alapból KI van kapcsolva. " +
                            "A jelen verzió csak kézi tesztet tud; automatikus háttér-push még nincs."
                        )
                        .setNegativeButton("Mégsem", null)
                        .setPositiveButton("Engedélyezem") { _, _ ->
                            FamilyTaskFloatingNote.setEnabled(this@MainActivity, true)
                            if (!FamilyTaskFloatingNote.permitted(this@MainActivity)) {
                                try { startActivity(FamilyTaskFloatingNote.permissionIntent(this@MainActivity)) }
                                catch (_: Exception) {
                                    status.text = "A megjelenítési engedély az Android Beállításokban állítható."
                                }
                            } else status.text = "✓ Lebegő Sticky Note engedélyezve."
                        }
                        .show()
                }
            }
        })
        root.addView(Button(this).apply {
            text = "🐿️ Sticky Note próbamegjelenítés · hanggal"
            setOnClickListener {
                if (!FamilyTaskFloatingNote.enabled(this@MainActivity)) {
                    status.text = "Előbb engedélyezd a Family Tasks Floating Sticky Note-ot."
                    return@setOnClickListener
                }
                if (!FamilyTaskFloatingNote.permitted(this@MainActivity)) {
                    status.text = "Android-engedély szükséges: Megjelenítés más alkalmazások felett."
                    try { startActivity(FamilyTaskFloatingNote.permissionIntent(this@MainActivity)) }
                    catch (_: Exception) { }
                    return@setOnClickListener
                }
                val owner = selectedProfile()
                val from = if (owner == "monika") "Zsolt" else "Mónika"
                val now = java.text.SimpleDateFormat("MMM d. HH:mm",
                    java.util.Locale("hu", "HU")).format(java.util.Date())
                val shown = FamilyTaskFloatingNote.show(
                    this@MainActivity,
                    "Family Tasks · tesztértesítés",
                    from,
                    "Premium Buddy Sticky Note • Android overlay teszt. " +
                        "Nincs valódi feladatmentés vagy Supabase-kérés.",
                    now,
                    playSound = true
                )
                status.text = if (shown) "✓ Lebegő Sticky Note megjelent. " +
                    "Lépj át másik alkalmazásba, majd az × gombbal zárd be."
                else "A Sticky Note nem jeleníthető meg. Ellenőrizd az Android-engedélyt."
            }
        })

        root.addView(TextView(this).apply {
            text = "📦 HH One · OTA Updates"
            textSize = 18f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(0xFF0B2D50.toInt())
            setPadding(0, 18, 0, 5)
        })
        otaSummary = TextView(this).apply {
            textSize = 14f
            setTextColor(0xFF315F98.toInt())
            setPadding(0, 3, 0, 8)
        }
        root.addView(otaSummary)
        otaCheckButton = Button(this).apply {
            text = "🔎 Új Connect-verzió ellenőrzése"
            setOnClickListener { checkOta(true) }
        }
        root.addView(otaCheckButton)
        otaCheckFeedback = TextView(this).apply {
            text = "Az ellenőrzés eredménye itt jelenik meg, közvetlenül a gomb alatt."
            textSize = 15f
            setTextColor(0xFF173F62.toInt())
            setPadding(4, 8, 4, 16)
            setTextIsSelectable(true)
        }
        root.addView(otaCheckFeedback)
        root.addView(Button(this).apply {
            text = "📥 Ellenőrzött frissítés telepítése"
            setOnClickListener { installOta() }
        })
        root.addView(Button(this).apply {
            text = "🔒 Privát HH One frissítés"
            setOnClickListener {
                startActivity(Intent(this@MainActivity,Sh9WebActivity::class.java)
                    .putExtra(PrivateOtaBridge.EXTRA_OPEN,true)
                    .addFlags(Intent.FLAG_ACTIVITY_CLEAR_TOP or Intent.FLAG_ACTIVITY_SINGLE_TOP))
            }
        })
        root.addView(Button(this).apply {
            text = "🔔 Frissítési értesítések engedélyezése"
            setOnClickListener {
                if (Build.VERSION.SDK_INT >= 33) {
                    otaNotificationPermission.launch(Manifest.permission.POST_NOTIFICATIONS)
                } else {
                    status.text = "✓ A frissítési értesítések használhatók."
                }
            }
        })
        root.addView(TextView(this).apply {
            text = "A frissítés csak ellenőrzött, aláírt csomaggal és telefonos jóváhagyással telepíthető."
            textSize = 12f
            setTextColor(0xFF6A7F91.toInt())
        })

        root.addView(Button(this).apply {
            text = "☀ Daily Cloud frissítés"
            setOnClickListener {
                DailyContentScheduler.runNow(this@MainActivity)
                status.text = "Daily Spark + Morning Briefing frissítés elindítva…"
            }
        })

        root.addView(Button(this).apply {
            text = "❤️ Health Connect megnyitása"
            setOnClickListener {
                openHealthConnectSettings()
            }
        })
        root.addView(Button(this).apply {
            text = "🔎 Health Connect adatellenőrzés"
            setOnClickListener {
                runHealthConnectDiagnostic()
            }
        })

        root.addView(Button(this).apply {
            text = "⛰️ Szintemelkedés + emeletek engedélyezése"
            setOnClickListener {
                scope.launch {
                    val hc = client ?: run {
                        status.text = "Health Connect nem elérhető."
                        return@launch
                    }
                    try {
                        val granted = hc.permissionController.getGrantedPermissions()
                        val missing = HealthConnectExporter.OPTIONAL_TERRAIN_PERMISSIONS - granted
                        if (missing.isEmpty()) {
                            status.text = "✓ Szintemelkedés és emelet engedélyek már megvannak. Indíts SYNC NOW-t."
                        } else {
                            terrainPermissionLauncher.launch(missing)
                        }
                    } catch (e: Exception) {
                        status.text = "Opcionális adatengedély hiba: ${e.message ?: e.javaClass.simpleName}"
                    }
                }
            }
        })


        root.addView(TextView(this).apply {
            text = "🛡️ Self-Healing Connect · automatikus újracsatlakozás"
            textSize = 18f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(0xFF0B2D50.toInt())
            setPadding(0, 20, 0, 6)
        })
        resilientSummary = TextView(this).apply {
            textSize = 14f
            setTextColor(0xFF315F98.toInt())
            setPadding(0, 2, 0, 8)
        }
        root.addView(resilientSummary)
        root.addView(Button(this).apply {
            text = "🔄 Kapcsolat ellenőrzése / Újrapróbálás"
            setOnClickListener {
                ResilientHealthSync.kick(this@MainActivity)
                updateResilientStatus()
                status.text = "Az újrapróbálás háttérben elindult. Az eredményt a státusz mutatja."
            }
        })
        root.addView(Button(this).apply {
            text = "⏯ Self-Healing BE/KI"
            setOnClickListener {
                ResilientHealthSync.setEnabled(this@MainActivity,!ResilientHealthSync.isEnabled(prefs))
                updateResilientStatus()
            }
        })

        root.addView(TextView(this).apply {
            text = "Automatikus sync"
            textSize = 18f
            setTypeface(typeface, Typeface.BOLD)
            setTextColor(0xFF0B2D50.toInt())
            setPadding(0, 22, 0, 4)
        })
        scheduleSummary = TextView(this).apply {
            textSize = 14f
            setTextColor(0xFF315F98.toInt())
            setPadding(0, 2, 0, 8)
        }
        root.addView(scheduleSummary)

        scheduleToggleButton = Button(this).apply {
            setOnClickListener {
                val enabled = prefs.getBoolean(SyncScheduler.KEY_ENABLED, false)
                if (enabled) {
                    SyncScheduler.setEnabled(this@MainActivity, false)
                    status.text = "Automatikus sync kikapcsolva."
                    updateScheduleUi()
                } else {
                    enableScheduledSync()
                }
            }
        }
        root.addView(scheduleToggleButton)

        root.addView(Button(this).apply {
            text = "Időpont hozzáadása"
            setOnClickListener { pickScheduleTime() }
        })
        root.addView(Button(this).apply {
            text = "Ütemezett időpontok törlése"
            setOnClickListener {
                SyncScheduler.clear(this@MainActivity)
                status.text = "Ütemezett időpontok törölve."
                updateScheduleUi()
            }
        })
        root.addView(TextView(this).apply {
            text = "Az Android a megadott idő környékén futtatja a háttérszinkront; energiatakarékosság miatt lehet kisebb késés."
            textSize = 12f
            setTextColor(0xFF6A7F91.toInt())
            setPadding(0, 4, 0, 10)
        })

        root.addView(Button(this).apply {
            text = "Csak beolvasás"
            setOnClickListener { readHealthData() }
        })

        saveButton = Button(this).apply {
            text = "Plan B · JSON mentése"
            isEnabled = false
            setOnClickListener {
                val p = selectedProfile()
                saveLauncher.launch("healthhub-healthconnect-${p}-${System.currentTimeMillis()}.json")
            }
        }
        root.addView(saveButton)

        root.addView(Button(this).apply {
            text = "HealthHub megnyitása"
            setOnClickListener {
                startActivity(Intent(Intent.ACTION_VIEW, Uri.parse(HEALTHHUB_URL)))
            }
        })

        status = TextView(this).apply {
            text = "Indítás…"
            textSize = 16f
            setTextColor(0xFF173F62.toInt())
            setPadding(0, 28, 0, 0)
        }
        root.addView(status)
        updateOwnerUi()
        updateScheduleUi()
        return scroll
    }

    private fun scheduleDigitalAppDetailCatchUp() {
        val p = PilotState.prefs(this)
        val agreed = p.getBoolean(PilotState.ENABLED, false) &&
            p.getBoolean(PilotState.CLOUD_ENABLED, false) &&
            p.getBoolean(PilotState.APP_DETAIL_ENABLED, false) &&
            p.getBoolean(PilotState.CLOUD_DETAIL_ENABLED, false)
        if (!agreed || deviceOwnerProfile() == null || !UsageAccess.isGranted(this)) return
        val lastRun = p.getLong(PilotState.LAST_RUN, 0L)
        // Upgrade catch-up without waiting another six hours; never an alarm,
        // never send observations from before the two recorded consent times.
        if (System.currentTimeMillis() - lastRun > 60L * 60L * 1000L) {
            CollectionScheduler.collectNow(this)
        }
    }

    private fun updateDigitalStatus() {
        if (!::digitalSummary.isInitialized) return
        val p = PilotState.prefs(this)
        val owner = PilotState.owner(this)
        val on = p.getBoolean(PilotState.ENABLED, false)
        val cloud = p.getBoolean(PilotState.CLOUD_ENABLED, false)
        val pending = p.getBoolean(PilotState.CLOUD_ERASE_PENDING, false)
        val updated = p.getLong(PilotState.LAST_CLOUD_SUCCESS, 0L)
        val last = if (updated > 0) java.text.DateFormat.getDateTimeInstance().format(Date(updated))
            else "még nincs igazolt feltöltés"
        val detailedSharing = on && cloud &&
            p.getBoolean(PilotState.APP_DETAIL_ENABLED, false) &&
            p.getBoolean(PilotState.CLOUD_DETAIL_ENABLED, false)
        val localDetail = p.getInt(PilotState.LAST_LOCAL_DETAIL_ROWS, 0)
        val uploadedDetail = p.getInt(PilotState.LAST_CLOUD_DETAIL_ROWS, 0)
        val afterConsent = p.getInt(PilotState.LAST_CLOUD_DETAIL_AFTER_CONSENT, -1)
        val allowedFrom = p.getLong(PilotState.LAST_CLOUD_DETAIL_FIRST_ALLOWED_HOUR, 0L)
        val uploadedHours = p.getInt(PilotState.LAST_CLOUD_HOUR_ROWS, 0)
        val lastRun = p.getLong(PilotState.LAST_RUN, 0L)
        val lastCollection = if (lastRun > 0L) java.text.DateFormat.getDateTimeInstance().format(Date(lastRun))
            else "még nem volt"
        digitalSummary.text = "Telefon: " + (owner ?: "nincs rögzítve") +
            " · Android Usage Access: " + (if (UsageAccess.isGranted(this)) "OK" else "NINCS") +
            "\nHelyi gyűjtés: " + (if (on) "BE" else "KI") +
            " · családi Dropbox: " + (if (cloud) "BE" else "KI") +
            " · app-részletek a felhőben: " + (if (p.getBoolean(PilotState.CLOUD_DETAIL_ENABLED, false)) "BE" else "KI") +
            (if (pending) " · központi törlésre vár" else "") +
            "\nAutomatikus Digital Wellbeing mintavétel: " +
            (if (on) "kb. ${CollectionSchedule.effectiveIntervalHours(this)} óránként" else "KI") +
            "\nUtolsó mérés: " + lastCollection +
            " · helyi app-órák: " + localDetail +
            "\nUtolsó igazolt Dropbox: " + last +
            " · összesített órák: " + uploadedHours +
            " · részletes app-órák: " + uploadedDetail +
            (if (detailedSharing && afterConsent >= 0 && allowedFrom > 0)
                "\nRészletes feltöltési szűrő: " + afterConsent +
                " app-sor a hozzájárulás utáni teljes órákban; első engedélyezett órakezdet: " +
                java.text.DateFormat.getDateTimeInstance().format(Date(allowedFrom)) else "") +
            (if (detailedSharing && uploadedDetail == 0)
                "\nRészletes mérés: a helyi app-sorok és a teljes, engedélyezett órák feltöltési szűrője ellenőrzendő."
             else "") +
            (p.getString(PilotState.LAST_CLOUD_ERROR, null)?.let { "\nFelhőhiba: " + it } ?: "")
    }

    private fun deviceOwnerProfile(): String? {
        val p = prefs.getString("device_owner_profile", null)
        return if (p == "zsolt" || p == "monika") p else null
    }

    private fun profileName(profile: String) = if (profile == "monika") "Mónika" else "Zsolt"

    private fun updateOwnerUi() {
        if (!::profileSpinner.isInitialized || !::ownerLabel.isInitialized || !::ownerButton.isInitialized) return
        val owner = deviceOwnerProfile()
        if (owner == null) {
            ownerLabel.text = "Nincs még rögzítve"
            profileSpinner.isEnabled = true
            profileSpinner.visibility = View.VISIBLE
            ownerButton.visibility = View.GONE
        } else {
            ownerLabel.text = "✓ ${profileName(owner)} telefonja"
            if (owner == "monika") profileSpinner.setSelection(1) else profileSpinner.setSelection(0)
            profileSpinner.isEnabled = false
            profileSpinner.visibility = View.GONE
            ownerButton.visibility = View.VISIBLE
        }
    }

    private fun bindOwnerIfNeeded(requestedProfile: String? = null): String {
        val existing = deviceOwnerProfile()
        if (existing != null) return existing
        val chosen = requestedProfile ?: if (profileSpinner.selectedItemPosition == 1) "monika" else "zsolt"
        prefs.edit().putString("device_owner_profile", chosen).apply()
        updateOwnerUi()
        return chosen
    }

    private fun selectedProfile() =
        deviceOwnerProfile() ?: if (profileSpinner.selectedItemPosition == 1) "monika" else "zsolt"

    private fun enableScheduledSync() {
        val hc = client ?: run {
            status.text = "Health Connect nem elérhető."
            return
        }
        val feature = hc.features.getFeatureStatus(
            HealthConnectFeatures.FEATURE_READ_HEALTH_DATA_IN_BACKGROUND
        )
        if (feature != HealthConnectFeatures.FEATURE_STATUS_AVAILABLE) {
            status.text = "Ezen az eszközön a Health Connect háttérolvasás jelenleg nem elérhető."
            return
        }
        scope.launch {
            val granted = hc.permissionController.getGrantedPermissions()
            if (HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND in granted) {
                if (SyncScheduler.times(this@MainActivity).isEmpty()) SyncScheduler.addTime(this@MainActivity, "07:30")
                SyncScheduler.setEnabled(this@MainActivity, true)
                status.text = "✓ Automatikus sync engedélyezve."
                updateScheduleUi()
            } else {
                pendingScheduleEnable = true
                status.text = "Háttérben olvasás engedélyezése…"
                backgroundPermissionLauncher.launch(setOf(HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND))
            }
        }
    }

    private fun pickScheduleTime() {
        TimePickerDialog(this, { _, hour, minute ->
            val value = String.format(Locale.ROOT, "%02d:%02d", hour, minute)
            SyncScheduler.addTime(this, value)
            status.text = "✓ Ütemezett sync hozzáadva: $value"
            updateScheduleUi()
        }, 7, 30, true).show()
    }

    private fun updateSh9GpsUi() {
        if (!::gpsSummary.isInitialized || !::gpsToggleButton.isInitialized) return
        if (::gpsBackgroundSummary.isInitialized) {
            val fine = ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) ==
                PackageManager.PERMISSION_GRANTED
            val background = Build.VERSION.SDK_INT < Build.VERSION_CODES.Q ||
                ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_BACKGROUND_LOCATION) ==
                PackageManager.PERMISSION_GRANTED
            gpsBackgroundSummary.text = when {
                !fine -> "Helyjogosultság: pontos GPS még nincs engedélyezve."
                background -> "✓ Android helyjogosultság: Mindig engedélyezett."
                else -> "Android helyjogosultság: csak használat közben. " +
                    "A Mindig engedélyezett opciót külön, kézzel választhatod."
            }
        }
        val period = Sh9GpsService.interval(this)
        val running = Sh9GpsService.active
        val last = Sh9GpsService.lastFixAtMillis
        val lastText = if (running && last > 0L) {
            SimpleDateFormat("HH:mm:ss", Locale("hu", "HU")).format(Date(last))
        } else "nincs megerősített GPS-fix"
        val smart = getSharedPreferences(Sh9GpsService.PREFS, MODE_PRIVATE)
        val engine = smart.getString(Sh9GpsService.KEY_LOCATION_ENGINE, "még nem indult")
        val mode = smart.getString(Sh9GpsService.KEY_LOCATION_MODE, "ismeretlen")
        val engineLabel = when (engine) {
            "fused" -> "Fused Location · GPS + Wi-Fi + mobilhálózat"
            "android-fallback" -> "Android tartalék helymeghatározás"
            "provider-unavailable", "no-provider" -> "Helyszolgáltatás átmenetileg nem elérhető"
            else -> "Első GPS-indításra vár"
        }
        gpsSummary.text = (if (running) "🟢 Smart Location aktív" else "⚪ Helymeghatározás leállítva") +
            "\nMérési alap: $engineLabel · mód: $mode" +
            "\nCél-időköz: $period mp · utolsó valódi fix: $lastText"
        gpsToggleButton.text = if (running) "⏹ GPS leállítása" else "📍 GPS bekapcsolása"
        if (::gpsBootButton.isInitialized) {
            val approved = FamilyGuardContinuity.enabled(this)
            val last = getSharedPreferences(PREFS, MODE_PRIVATE)
                .getString(FamilyGuardContinuity.KEY_BOOT_RESULT, "nincs indulási teszt")
            gpsBootButton.text = if (approved)
                "🟢 Family Guard GPS · újraindítás után BE · kikapcsolás"
                else "⚪ Family Guard GPS · újraindítás után KI · engedélyezés"
            if (::familyShareButton.isInitialized) familyShareButton.text =
                if (FamilyGuardNativeRelay.enabled(this))
                    "🟢 Family Guard · helymegosztás BE · visszavonás"
                else "⚪ Family Guard · helymegosztás KI · jóváhagyás"
            if (::familyBatteryButton.isInitialized) {
                familyBatteryButton.text = if (FamilyGuardNativeRelay.batteryEnabled(this))
                    "🟢 Family Battery Safety · töltöttség megosztása BE"
                else "🔋 Family Battery Safety · töltöttség megosztása KI"
            }
            val info = gpsBackgroundSummary.text.toString().substringBefore("\nAutomatikus natív GPS:")
            val relayResult = prefs.getString(FamilyGuardNativeRelay.KEY_RESULT, "") ?: ""
            val relayText = when {
                relayResult == "uploaded" -> "✓ Utolsó pozíció feltöltve"
                relayResult == "revoked" -> "✓ Privát pozíció visszavonva"
                relayResult == "not-selected-in-device-registry" ->
                    "⚠ Nem ez a kijelölt fizikai telefon · Admin → Eszközregiszter"
                relayResult.startsWith("network-error:") ->
                    "⚠ Dropbox feltöltési hiba · " +
                        relayResult.substringAfter("network-error:").take(48)
                relayResult.startsWith("revoke-pending:") || relayResult == "stopping" ->
                    "⚠ Visszavonás folyamatban"
                else -> "Még nincs ellenőrzött feltöltés"
            }
            gpsBackgroundSummary.text = info + "\nAutomatikus natív GPS: " +
                (if (approved) "jóváhagyva" else "nincs bekapcsolva") +
                " · utolsó helyreállítás: " + last +
                "\nNatív Family Guard: " + relayText
        }
    }

    private fun toggleGpsBootConsent() {
        if (FamilyGuardContinuity.enabled(this)) {
            AlertDialog.Builder(this)
                .setTitle("Family Guard GPS · automatikus működés kikapcsolása")
                .setMessage("Az újraindítás utáni GPS-helyreállítás megszűnik, és az aktív natív GPS is leáll. A távoli leállítás/jóváhagyás beállításai szintén törlődnek.")
                .setNegativeButton("Mégse", null)
                .setPositiveButton("Kikapcsolás") { _, _ ->
                    FamilyGuardContinuity.disable(this)
                    FamilyGuardContinuity.setApproved(this, false)
                    updateSh9GpsUi()
                    status.text = "Family Guard natív GPS automatikus indítás KI."
                }.show()
            return
        }
        if (!FamilyGuardContinuity.hasOwner(this)) {
            status.text = "Előbb állítsd be a saját fizikai telefon profilját."
            return
        }
        if (!FamilyGuardContinuity.hasBackgroundLocation(this)) {
            status.text = "Előbb engedélyezd az Androidban a Mindig engedélyezett + pontos helyadatot."
            openBackgroundLocationSettings()
            return
        }
        if (!FamilyGuardContinuity.gpsAvailable(this)) {
            status.text = "Kapcsold be az Android helyszolgáltatását."
            startActivity(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS))
            return
        }
        AlertDialog.Builder(this)
            .setTitle("🛡️ Family Guard · automatikus natív GPS")
            .setMessage(
                "A saját telefonod újraindítása és alkalmazásfrissítés után a HH One " +
                "megpróbálja helyreállítani a natív GPS előtérszolgáltatást. " +
                "Folyamatos Android-értesítés látszik és bármikor leállíthatod. " +
                "A központi, kijelölt családi eszköz kérhet távoli LEÁLLÍTÁST; " +
                "távoli újraindításnál ezen a telefonon új jóváhagyás kell. " +
                "A központ SOS kapcsolatfelvételi értesítést is küldhet, " +
                "de kamerát és mikrofont nem kapcsolhat be.\n\n" +
                "Fontos: a natív szolgáltatás egyelőre csak a GPS-fix időpontját tartja meg, " +
                "nem tölt fel helykoordinátákat a Family Guardba. " +
                "Az Edge követését és a kamera/mikrofon használatát ez nem indítja el. " +
                "Akkumulátorfogyasztása növekedhet. Jóváhagyod a saját telefonodon?"
            )
            .setNegativeButton("Mégse", null)
            .setPositiveButton("Jóváhagyom") { _, _ ->
                FamilyGuardContinuity.setApproved(this, true)
                startSh9Gps()
                updateSh9GpsUi()
            }.show()
    }

    private fun toggleBatterySharing() {
        if (FamilyGuardNativeRelay.batteryEnabled(this)) {
            AlertDialog.Builder(this)
                .setTitle("Family Battery Safety · megosztás visszavonása")
                .setMessage("A következő privát GPS-státusz már nem tartalmaz akkumulátorszintet vagy töltési állapotot. Az előző érték legfeljebb a rövid frissességi idő lejártáig maradhat látható.")
                .setNegativeButton("Mégse", null)
                .setPositiveButton("Akkumulátormegosztás KI") { _, _ ->
                    FamilyGuardNativeRelay.setBatterySharing(this, false)
                    updateSh9GpsUi()
                }.show()
            return
        }
        if (!FamilyGuardNativeRelay.enabled(this)) {
            status.text = "Akkumulátormegosztás előtt a saját telefon natív Family Guard-helymegosztását engedélyezd."
            return
        }
        AlertDialog.Builder(this)
            .setTitle("Family Battery Safety · külön hozzájárulás")
            .setMessage("Engedélyezed, hogy EZ A TELEFON a saját akkumulátorszázalékát és töltési állapotát a meglévő, hitelesített Family Guard GPS-státusz mellé feltöltse a privát családi Dropboxba? Csak az aktuális értéket tároljuk, előzmény nélkül. A családtag a saját engedélyezett Family Guard-felületén látja. Külön bármikor kikapcsolható, és nem indít új GPS-megosztást.")
            .setNegativeButton("Mégse", null)
            .setPositiveButton("Kifejezetten engedélyezem") { _, _ ->
                if (FamilyGuardNativeRelay.setBatterySharing(this, true))
                    status.text = "Family Battery Safety: következő GPS-státusszal akkumulátoradat is megosztható."
                else status.text = "Nem engedélyezhető: saját telefonon aktivált natív Family Guard szükséges."
                updateSh9GpsUi()
            }.show()
    }

    private fun toggleNativeFamilyShare() {
        if (FamilyGuardNativeRelay.enabled(this)) {
            AlertDialog.Builder(this)
                .setTitle("Family Guard · helymegosztás visszavonása")
                .setMessage("Az új helyadatok küldése leáll. A privát családi felhőben a legutóbbi rekordot visszavonó jelzés váltja fel, amint van internet.")
                .setNegativeButton("Mégse", null)
                .setPositiveButton("Megosztás leállítása") { _, _ ->
                    FamilyGuardNativeRelay.disable(this)
                    updateSh9GpsUi()
                }.show()
            return
        }
        if (!FamilyGuardContinuity.enabled(this) ||
            !FamilyGuardContinuity.hasBackgroundLocation(this)) {
            status.text = "Előbb a saját telefonodon engedélyezd a natív GPS automatikus működését és a pontos háttérhelyet."
            return
        }
        if (!DropboxVaultClient.hasRefreshToken(prefs)) {
            status.text = "A privát családi Dropbox csatlakoztatása szükséges."
            return
        }
        AlertDialog.Builder(this)
            .setTitle("Family Guard · külön helymegosztási hozzájárulás")
            .setMessage("Engedélyezed, hogy EZ A TELEFON a saját profilod aktuális GPS-pozícióját " +
                "a meglévő privát családi Dropboxba küldje? Az előző helyadatot felülírjuk, " +
                "útvonalnaplót nem készítünk. Lezárt képernyőn is történhet feltöltés. " +
                "A megosztás látható Android-értesítésből, valamint itt bármikor leállítható. " +
                "A kérelmező családtag csak a hitelesített Family Guardon keresztül láthatja. " +
                "Nincs mikrofon vagy kamera használat.")
            .setNegativeButton("Mégse", null)
            .setPositiveButton("Kifejezetten jóváhagyom") { _, _ ->
                if (FamilyGuardNativeRelay.enable(this)) {
                    startSh9Gps()
                    status.text = "Family Guard: a saját aktuális GPS-pozíció feltöltése engedélyezve."
                } else status.text = "Nem indulhat a megosztás: ellenőrizd a tulajdonosi profilt és a Dropboxot."
                updateSh9GpsUi()
            }.show()
    }

    private fun showFamilyGuardRequest(request: Intent?) {
        when (request?.getStringExtra("guardianEmergencyRequest")) {
            GuardianEmergencyNotification.ACTION_GPS_RESUME -> {
                AlertDialog.Builder(this)
                    .setTitle("🛡️ Családi GPS helyreállítási kérés")
                    .setMessage("A regisztrált családi Admin Center a GPS újraindítását kérte. " +
                        "Csak te hagyhatod jóvá. Az Edge és a Family Guard webes helymegosztása ettől független.")
                    .setNegativeButton("Elutasítom", null)
                    .setPositiveButton("GPS indítása") { _, _ -> requestSh9Gps() }
                    .show()
            }
            GuardianEmergencyNotification.ACTION_SOS_CONTACT -> {
                AlertDialog.Builder(this)
                    .setTitle("🆘 Family Guard · vészhelyzeti kapcsolat")
                    .setMessage("A családod kapcsolatfelvételt kér. Ezen a képernyőn nem kapcsoltunk be mikrofont " +
                        "vagy kamerát. A Family Guard megnyitható, de élő audio/videohívás még nincs bevezetve. " +
                        "Sürgős veszély esetén hívd a 112-t.")
                    .setNegativeButton("Bezárás", null)
                    .setPositiveButton("Family Guard megnyitása") { _, _ ->
                        startActivity(Intent(this, Sh9WebActivity::class.java))
                    }.show()
            }
        }
        request?.removeExtra("guardianEmergencyRequest")
    }

    private fun showDropboxAccountReviewRequest(request: Intent?) {
        // Only the worker's one-time, unexpired request is accepted. No external
        // app may fabricate an OAuth prompt using this exported Activity.
        val targetSuffix = DropboxAccountReviewNotification.consume(this, request) ?: return
        request?.removeExtra(DropboxAccountReviewNotification.EXTRA_COMMAND_ID)
        request?.removeExtra(DropboxAccountReviewNotification.EXTRA_TARGET_SUFFIX)
        request?.removeExtra(DropboxAccountReviewNotification.EXTRA_EXPIRES_AT)
        val owner = deviceOwnerProfile()
        if (owner == null || !OneRemoteAdmin.consent(prefs)) {
            status.text = "A Dropbox-kérés már nem érvényes. A jelenlegi kapcsolat megmaradt."
            return
        }
        val alreadyConnected = DropboxVaultClient.hasRefreshToken(prefs) &&
            prefs.getString("dropbox_account_suffix_v1", null) == targetSuffix
        if (alreadyConnected) {
            AlertDialog.Builder(this)
                .setTitle("✅ Dropbox-kapcsolat rendben")
                .setMessage("Megkaptad a közös Dropbox ellenőrzésére küldött kérést. " +
                    "Ez a telefon már a megfelelő fiókot használja. Nincs más dolgod. " +
                    "A beállításaid változatlanok.")
                .setPositiveButton("Rendben", null)
                .show()
            return
        }
        AlertDialog.Builder(this)
            .setTitle("📦 Családi Dropbox csatlakoztatása")
            .setMessage("Ezzel a HealthHub a közös családi Dropboxot fogja használni.\n\n" +
                "1. Nyomd meg a „Folytatom” gombot.\n" +
                "2. A Dropbox oldalán válaszd a közös Outlook-fiókot.\n" +
                "3. Nyomd meg az „Engedélyezem” gombot.\n\n" +
                "Ha most nem szeretnéd, válaszd a „Most nem” gombot. " +
                "A régi kapcsolatod és az adataid megmaradnak.")
            .setNegativeButton("Most nem", null)
            .setPositiveButton("Folytatom") { _, _ ->
                if (deviceOwnerProfile() == owner && OneRemoteAdmin.consent(prefs)) {
                    // The user explicitly starts Dropbox PKCE on their OWN phone.
                    // Existing tokens are kept until the returned account ID matches.
                    startDropboxAuth(owner, targetSuffix)
                } else {
                    status.text = "Az ellenőrzés megszakadt. A korábbi Dropbox-kapcsolat megmaradt."
                }
            }
            .show()
    }

    private fun openBackgroundLocationSettings() {
        // Android 11+ does not allow granting "Allow all the time" from a normal
        // runtime popup. Only the actual device owner can enable it in Settings.
        // Merely opening Settings never starts sharing, GPS or a background job.
        AlertDialog.Builder(this)
            .setTitle("SH9 GPS · Mindig engedélyezett")
            .setMessage(
                "A beállítás engedélyezheti a HH One natív helyhozzáférését háttérben is. " +
                "Az Android helyengedély NEM engedélyezi automatikusan a családi megosztást. " +
                "Ahhoz külön, látható telefonos hozzájárulás és privát Dropbox-kapcsolat szükséges. " +
                "Az Edge GPS-korlátait ez az engedély nem oldja fel.\n\n" +
                "Az Androidban nyisd meg: Engedélyek → Hely → Mindig engedélyezett. " +
                "Az engedély bármikor visszavonható."
            )
            .setNegativeButton("Mégse", null)
            .setPositiveButton("Alkalmazás beállításai") { _, _ ->
                val intent = Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS,
                    Uri.parse("package:$packageName"))
                try { startActivity(intent) }
                catch (_: Exception) {
                    status.text = "Nem sikerült megnyitni az Android alkalmazásbeállításait."
                }
            }
            .show()
    }

    private fun requestSh9Gps() {
        val location = getSystemService(Context.LOCATION_SERVICE) as LocationManager
        if (!location.isProviderEnabled(LocationManager.GPS_PROVIDER)) {
            status.text = "Kapcsold be a telefon helyszolgáltatását; GPS jelenleg nem elérhető."
            startActivity(Intent(Settings.ACTION_LOCATION_SOURCE_SETTINGS))
            return
        }
        if (ContextCompat.checkSelfPermission(this, Manifest.permission.ACCESS_FINE_LOCATION) ==
            PackageManager.PERMISSION_GRANTED) {
            startSh9Gps()
        } else {
            sh9GpsPermission.launch(arrayOf(
                Manifest.permission.ACCESS_COARSE_LOCATION,
                Manifest.permission.ACCESS_FINE_LOCATION
            ))
        }
    }

    private fun startSh9Gps() {
        try {
            Sh9GpsService.start(this)
            status.text = "GPS indítása kérése elküldve · látható értesítést kapsz."
            gpsToggleButton.postDelayed({ updateSh9GpsUi() }, 800)
        } catch (e: Exception) {
            status.text = "GPS szolgáltatás nem indítható: " + e.javaClass.simpleName
            updateSh9GpsUi()
        }
    }

    private fun updateOtaStatus() {
        if (!::otaSummary.isInitialized) return
        val candidate = OtaUpdateManager.cached(this)
        val checked = OtaUpdateManager.lastChecked(this)
        val whenChecked = if (checked > 0L)
            SimpleDateFormat("yyyy.MM.dd. HH:mm", Locale("hu", "HU")).format(Date(checked))
        else "még nem ellenőrizve"
        val offer = if (candidate != null) "🟢 Új, aláírt kiadás: v${candidate.version} · telepítés kérhető"
            else "Nincs ehhez a telefonhoz jóváhagyott új kiadás."
        val problem = OtaUpdateManager.lastError(this)
        otaSummary.text = "Telepített: v${BuildConfig.VERSION_NAME} (#${BuildConfig.VERSION_CODE})\n" +
            "Utolsó ellenőrzés: $whenChecked\n" + offer +
            (if (problem.isNullOrBlank()) "" else "\n⚠️ $problem")
    }

    private fun checkOta(showResult: Boolean) {
        if (showResult && otaChecking) return
        if (showResult) {
            otaChecking = true
            otaCheckButton.isEnabled = false
            otaCheckFeedback.text = "⏳ Frissítési kiszolgáló ellenőrzése… Ez akár 12 másodpercig is eltarthat."
            status.text = "Connect OTA frissítések ellenőrzése…"
        }
        scope.launch {
            try {
                val found = OtaUpdateManager.check(this@MainActivity)
                updateOtaStatus()
                // The SH9 launcher normally hides this native screen. Notify the
                // owner when the signed update becomes available on app startup.
                // Android still requires explicit permission and install approval.
                if (!showResult && found != null) OtaUpdateManager.notifyAvailable(this@MainActivity, found)
                if (showResult) {
                    val result = if (found == null)
                        "✓ Nincs ehhez a készülékhez engedélyezett új OTA-kiadás."
                    else "✓ v${found.version} elérhető. A telepítéshez külön telefonos jóváhagyás szükséges."
                    otaCheckFeedback.text = result
                    status.text = result
                }
            } catch (e: Exception) {
                updateOtaStatus()
                if (showResult) {
                    // Do not claim "no new update" on network/manifest failure.
                    val result = "⚠️ OTA ellenőrzés sikertelen: ${e.javaClass.simpleName}. " +
                        "Hiba részletei az OTA Updates blokkban."
                    otaCheckFeedback.text = result
                    status.text = result
                }
            } finally {
                if (showResult) {
                    otaChecking = false
                    otaCheckButton.isEnabled = true
                }
            }
        }
    }

    private fun installOta() {
        scope.launch {
            try {
                // This is a sideloaded app. Android controls permission and
                // the final installer screen, not the HealthHub backend.
                if (!OtaUpdateManager.unknownSourcesAllowed(this@MainActivity)) {
                    status.text = "Engedélyezd ezen az eszközön a HealthHub Connect telepítéseit, majd nyomd meg ismét a telepítést."
                    startActivity(Intent(
                        Settings.ACTION_MANAGE_UNKNOWN_APP_SOURCES,
                        Uri.parse("package:$packageName")
                    ))
                    return@launch
                }
                status.text = "A legfrissebb jóváhagyott OTA-csomag ellenőrzése…"
                val candidate = OtaUpdateManager.check(this@MainActivity)
                updateOtaStatus()
                if (candidate == null) {
                    status.text = "Ehhez a telefonhoz nincs jóváhagyott új OTA-kiadás."
                    return@launch
                }
                status.text = "APK letöltése és SHA-256 ellenőrzése…"
                val content = OtaUpdateManager.downloadVerified(this@MainActivity, candidate)
                status.text = "v${candidate.version} ellenőrizve. A telepítést az Android rendszerében kell jóváhagyni."
                OtaUpdateManager.openSystemInstaller(this@MainActivity, content)
            } catch (e: Exception) {
                status.text = "OTA telepítés nem indult: ${e.message ?: e.javaClass.simpleName}"
            }
        }
    }

    private fun updateResilientStatus() {
        val last = prefs.getLong(ResilientHealthSync.KEY_LAST_SUCCESS, 0L)
        val error = prefs.getString(ResilientHealthSync.KEY_LAST_ERROR, null)
        val enabled = ResilientHealthSync.isEnabled(prefs)
        val stamp = if (last > 0L) SimpleDateFormat("yyyy.MM.dd HH:mm", Locale.getDefault()).format(Date(last)) else "még nincs"
        val t = if (enabled) "BE · 3 óránként + automatikus újrapróbálás" else "KI"
        val txt = "🔄 Automatikus kapcsolattartás: $t\nUtolsó sikeres Health Connect → Dropbox feltöltés: $stamp" +
            (if (!error.isNullOrBlank()) "\n⚠️ Utolsó probléma: $error" else "") +
            "\n" + prefs.getString(ResilientHealthSync.KEY_COUNTS, "Még nincs rekordösszesítő")
        resilientSummary?.text = txt
    }

    private fun updateScheduleUi() {
        if (!::scheduleSummary.isInitialized || !::scheduleToggleButton.isInitialized) return
        val enabled = prefs.getBoolean(SyncScheduler.KEY_ENABLED, false)
        val times = SyncScheduler.times(this)
        val last = prefs.getLong("last_auto_sync_ms", 0L)
        val err = prefs.getString("last_auto_sync_error", null)
        val fmt = SimpleDateFormat("MM.dd HH:mm", Locale.getDefault())
        val lastText = if (last > 0L) fmt.format(Date(last)) else "még nem futott"
        scheduleToggleButton.text = if (enabled) "Scheduled Sync: BE ✓" else "Scheduled Sync: KI"
        scheduleSummary.text =
            "Időpontok: " + (if (times.isEmpty()) "nincs" else times.joinToString(", ")) +
            "\nUtolsó automatikus sync: $lastText" +
            (if (!err.isNullOrBlank()) "\nUtolsó hiba: $err" else "")
    }

    private fun readHealthData() {
        val hc = client ?: run {
            status.text = "Health Connect nem elérhető."
            return
        }
        scope.launch {
            try {
                val granted = hc.permissionController.getGrantedPermissions()
                if (!granted.containsAll(requiredPermissions())) {
                    status.text = "Előbb add meg a Health Connect engedélyeket."
                    return@launch
                }
                status.text = "Health Connect adatok olvasása…"
                val json = HealthConnectExporter(hc).export(selectedProfile())
                pendingJson = json.toString(2)
                saveButton.isEnabled = true
                val c = json.getJSONObject("counts")
                status.text = "✓ Beolvasva. Pulzusrekord: ${c.getInt("heartRateRecords")}, aktivitásnap: ${c.getInt("activityDays")}, alvás: ${c.getInt("sleepSessions")}."
            } catch (e: Exception) {
                status.text = "Hiba: ${e.message ?: e.javaClass.simpleName}"
            }
        }
    }

    private fun nativeDropboxAccountText(): String {
        val active = DropboxVaultClient.hasRefreshToken(prefs)
        val suffix = prefs.getString("dropbox_account_suffix_v1", null)
        return when {
            !active -> "Natív Dropbox: nincs csatlakoztatva."
            suffix != null && DropboxAccountMatch.validExpected(suffix) ->
                "Natív Dropbox fiókazonosító vége: " + suffix
            else -> "Natív Dropbox: csatlakoztatva, azonosító nem elérhető (régi engedély)."
        }
    }

    private fun showDropboxRepairStatus(message: String) {
        // Diagnostic text only. Never store OAuth codes, passwords, or access tokens here.
        prefs.edit().putString("dropbox_last_repair_status_v1", message).apply()
        nativeDropboxRepairLabel?.text = message
    }

    private fun requestMatchedDropboxLogin() {
        val owner = deviceOwnerProfile()
        if (owner == null) {
            registryCheckResult?.text = "Előbb rögzítsd a fizikai telefon tulajdonosát."
            return
        }
        if (manualSyncInProgress || registryCheckInProgress) {
            registryCheckResult?.text = "Egy másik ellenőrzés még folyamatban van."
            return
        }
        val value = EditText(this).apply {
            hint = "Webes Dropbox fiókazonosító vége (8 karakter)"
            setSingleLine(true)
            inputType = InputType.TYPE_CLASS_TEXT
            filters = arrayOf(InputFilter.LengthFilter(8))
            setPadding(22, 14, 22, 14)
        }
        android.app.AlertDialog.Builder(this)
            .setTitle("Dropbox-fiók egyeztetése")
            .setMessage("A HealthHub webes forrásellenőrzésében látható 8 karakteres fiókazonosító-véget add meg. " +
                "A meglévő natív Dropbox-kapcsolat csak sikeres, azonos fiókos belépés után változik. " +
                "A telefonazonosító és a tulajdonosprofil megmarad.")
            .setView(value)
            .setPositiveButton("Dropbox-belépés") { _, _ ->
                val expected = value.text.toString().trim()
                if (!DropboxAccountMatch.validExpected(expected)) {
                    registryCheckResult?.text = "⚠ Pontosan 8 karakteres Dropbox-fiókazonosító-vég szükséges."
                } else {
                    registryCheckResult?.text = "A Dropbox-belépés megnyílik. Ellenőrizd a választott Dropbox-fiókot. " +
                        "Ha megszakítod, a korábbi kapcsolat megmarad."
                    startDropboxAuth(owner, expected)
                }
            }
            .setNegativeButton("Mégsem", null)
            .show()
    }

    private fun checkNativeDeviceRegistration() {
        if (registryCheckInProgress) return
        val owner = deviceOwnerProfile()
        if (owner == null) {
            registryCheckResult?.text = "⚠ Nincs rögzítve a telefon tulajdonosa. " +
                "Ellenőrizd, hogy ez Mónika vagy Zsolt fizikai telefonja."
            return
        }
        if (!DropboxVaultClient.hasRefreshToken(prefs)) {
            registryCheckResult?.text = "⚠ A natív HH ONE Dropbox-kapcsolata nincs engedélyezve. " +
                "A webes HealthHub bejelentkezése ettől különbözhet."
            return
        }
        registryCheckInProgress = true
        registryCheckButton?.isEnabled = false
        registryCheckResult?.text = "⏳ Android-eszközjelentés indítása. " +
            "A feltöltést és a Dropbox-visszaolvasást külön ellenőrzöm…"
        val startedAt = System.currentTimeMillis()
        val workId = try {
            OrchestratorScheduler.checkRegistration(this)
        } catch (e: Exception) {
            registryCheckResult?.text = "⚠ Nem indítható az Android Orchestrator: " +
                e.javaClass.simpleName
            registryCheckInProgress = false
            registryCheckButton?.isEnabled = true
            return
        }
        scope.launch {
            try {
                // WorkManager Flow avoids blocking Guava ListenableFuture .get()
                // and reports the exact, explicitly started one-time work.
                val work = withTimeoutOrNull(55_000L) {
                    WorkManager.getInstance(this@MainActivity)
                        .getWorkInfoByIdFlow(workId)
                        .first { info -> info?.state?.isFinished == true }
                }
                if (work?.state != WorkInfo.State.SUCCEEDED) {
                    val errorAt = prefs.getLong("last_orchestrator_error_ms", 0L)
                    val reason = if (errorAt >= startedAt)
                        prefs.getString("last_orchestrator_error", "ismeretlen") else null
                    registryCheckResult?.text = "⚠ Nincs visszaigazolt Android-eszközjelentés. " +
                        (if (work == null)
                            "A háttérfeladat nem fejeződött be az ellenőrzési ablakban."
                        else "Az Android Orchestrator nem fejezte be sikeresen.") +
                        (if (reason != null) " Hibatípus: " + reason + "." else "") +
                        " A már működő Health Connect-adatok változatlanok."
                    return@launch
                }
                // Read the existing persistent ID used by OrchestratorWorker.
                // Never generate or reset an ID in this diagnostic action.
                val deviceId = prefs.getString("orchestrator_device_id_v1", null)
                if (deviceId.isNullOrBlank() ||
                    !Regex("^android-[a-fA-F0-9-]{36}$").matches(deviceId)
                ) {
                    registryCheckResult?.text = "⚠ A natív Android-eszközazonosító " +
                        "nem olvasható. Nem hoztam létre új regisztrációt."
                    return@launch
                }
                val path = "/HealthHub/orchestrator/devices/" + deviceId + ".json"
                var verdict = DeviceRegistrationReceipt.Verdict(
                    false, "A Dropbox-visszaolvasás még nem sikerült."
                )
                for (attempt in 1..3) {
                    val receipt = withContext(Dispatchers.IO) {
                        DropboxVaultClient.downloadTextOrNull(prefs, path)
                    }
                    verdict = DeviceRegistrationReceipt.inspect(
                        receipt, deviceId, owner, startedAt, System.currentTimeMillis()
                    )
                    if (verdict.verified) break
                    if (attempt < 3) delay(950L)
                }
                if (verdict.verified) {
                    registryCheckResult?.text = "✅ " + profileName(owner) +
                        " · Android-jelentés igazolva. Eszköz-ID vége: …" +
                        deviceId.takeLast(10) + ". Frissítés: " +
                        verdict.lastSeenAt + ". A natív Dropboxból visszaolvasva. " +
                        "Most a HealthHub Admin → Családi eszközregiszterben nyomd meg az Állapot frissítése gombot. " +
                        "Ha ott továbbra sincs telefon, a webes és a natív Dropbox-fiókot kell összevetni."
                } else {
                    registryCheckResult?.text = "⚠ " + verdict.message +
                        " Nem változtattam meg a korábbi eszköz-hozzárendelést."
                }
            } catch (e: Exception) {
                if (e is kotlinx.coroutines.CancellationException) throw e
                registryCheckResult?.text = "⚠ Az eszközregisztráció Dropbox-ellenőrzése " +
                    "nem sikerült (" + e.javaClass.simpleName + "). " +
                    "A korábbi telefonazonosító és egészségügyi adatok változatlanok."
            } finally {
                registryCheckInProgress = false
                registryCheckButton?.isEnabled = true
            }
        }
    }

    private fun syncNow(requestedProfile: String? = null) {
        if (manualSyncInProgress) {
            status.text = "🔄 A Health Connect SYNC NOW már folyamatban van. Kérlek várd meg az eredményét."
            return
        }
        val hc = client ?: run {
            status.text = "Health Connect nem elérhető."
            return
        }
        val owner = bindOwnerIfNeeded(requestedProfile)
        if (requestedProfile != null && requestedProfile != owner) {
            status.text = "⛔ Ez ${profileName(owner)} telefonja. A ${profileName(requestedProfile)} profil szinkronja ezen az eszközön letiltva."
            return
        }
        manualSyncInProgress = true
        status.text = "🔄 SYNC MOST · Health Connect adatok ellenőrzése és biztonságos Dropbox mentés…"
        scope.launch {
            try {
                val granted = hc.permissionController.getGrantedPermissions()
                if (!granted.containsAll(requiredPermissions())) {
                    pendingAutoSync = true
                    status.text = "Health Connect engedély szükséges…"
                    permissionLauncher.launch(requiredPermissions())
                    return@launch
                }
                if (prefs.getString("dropbox_refresh_token", null).isNullOrBlank()) {
                    status.text = "Első alkalom: Dropbox engedélyezés…"
                    startDropboxAuth(owner)
                    return@launch
                }
                exportAndUpload(owner)
                DailyContentScheduler.runNow(this@MainActivity)
            } catch (e: Exception) {
                if (e is kotlinx.coroutines.CancellationException) throw e
                status.text = "SYNC hiba: ${e.message ?: e.javaClass.simpleName}" +
                    "\nA már mentett Dropbox-adatok megmaradnak. Indítható új SYNC NOW."
            } finally {
                manualSyncInProgress = false
            }
        }
    }

    private suspend fun exportAndUpload(profile: String) {
        val hc = client ?: error("Health Connect nem elérhető")
        status.text = "Health Connect friss adatok beolvasása…"
        val json: JSONObject = HealthConnectExporter(hc).export(profile)
        pendingJson = json.toString(2)
        saveButton.isEnabled = true
        val exporter = HealthConnectExporter(hc)
        val summary = exporter.countSummary(json)
        if (!exporter.hasUsefulData(json)) {
            status.text = "⚠️ ${profileName(profile)}: nincs kiolvasható mérés az utolsó 30 napban. " +
                "A Dropbox-fájlt NEM írtam felül.\n" + summary +
                "\nEllenőrizd: Samsung Health → Health Connect adatmegosztás és HealthHub Connect olvasási engedélyek."
            return
        }

        val recs = json.getJSONObject("records")
        val daily = recs.optJSONArray("dailyActivity")
        val latestDay = if (daily != null && daily.length() > 0) daily.optJSONObject(daily.length() - 1) else null
        val hcDate = latestDay?.optString("date").orEmpty()
        val hcSteps = latestDay?.optLong("steps", 0L) ?: 0L
        status.text = "Health Connect beolvasva · " +
            (if (hcDate.isBlank()) "nincs napi aktivitás" else hcDate + " · " + hcSteps + " lépés") +
            " · Dropbox feltöltés…"
        DropboxVaultClient.ensureFolder(prefs, DropboxVaultClient.ROOT)
        DropboxVaultClient.ensureFolder(prefs, DropboxVaultClient.PROFILES_DIR)
        DropboxVaultClient.uploadHealthConnectSnapshot(prefs, profile, json)
        prefs.edit()
            .putLong(ResilientHealthSync.KEY_LAST_SUCCESS, System.currentTimeMillis())
            .putString(ResilientHealthSync.KEY_COUNTS, summary)
            .remove(ResilientHealthSync.KEY_LAST_ERROR)
            .remove(ResilientHealthSync.KEY_NEEDS_ACTION)
            .apply()
        ResilientHealthSync.schedule(this)
        status.text = "✓ Dropbox feltöltés kész · ${profileName(profile)} · " + summary +
            "\nForrásértékek ellenőrizve; ez a feltöltést igazolja, nem a webes megjelenítést."
        updateScheduleUi()
        OrchestratorScheduler.runNow(this@MainActivity)

        val back = Uri.parse(HEALTHHUB_URL).buildUpon()
            .appendQueryParameter("bridgeSync", "1")
            .appendQueryParameter("profile", profile)
            .appendQueryParameter("ts", System.currentTimeMillis().toString())
            .build()
        startActivity(Intent(Intent.ACTION_VIEW, back))
    }

    private fun startDropboxAuth(profile: String, expectedSuffix: String? = null) {
        val verifier = randomUrlSafe(64)
        val challenge = sha256UrlSafe(verifier)
        val state = "hhbridge_" + randomUrlSafe(24)
        val editor = prefs.edit()
            .putString("dropbox_pkce_verifier", verifier)
            .putString("dropbox_oauth_state", state)
            .putString("dropbox_pending_profile", profile)
        if (expectedSuffix != null && DropboxAccountMatch.validExpected(expectedSuffix)) {
            editor.putString("dropbox_expected_account_suffix_v1", expectedSuffix)
        } else {
            editor.remove("dropbox_expected_account_suffix_v1")
        }
        editor.apply()
        showDropboxRepairStatus("⏳ Dropbox-fiók jóváhagyása elindult. Várt fiókvég: " +
            (expectedSuffix ?: "nincs megadva") + ". Ha nem érkezik visszaigazolás, a korábbi kapcsolat érintetlen.")

        val builder = Uri.parse("https://www.dropbox.com/oauth2/authorize").buildUpon()
            .appendQueryParameter("client_id", DROPBOX_APP_KEY)
            .appendQueryParameter("response_type", "code")
            .appendQueryParameter("redirect_uri", DROPBOX_REDIRECT)
            .appendQueryParameter("code_challenge", challenge)
            .appendQueryParameter("code_challenge_method", "S256")
            .appendQueryParameter("token_access_type", "offline")
            .appendQueryParameter("scope", "files.metadata.write files.content.read files.content.write")
            .appendQueryParameter("state", state)
        // Prevent Dropbox silently re-approving the previous web session.
        // The user must still select and explicitly approve the desired account.
        if (expectedSuffix != null) builder.appendQueryParameter("force_reapprove", "true")
        startActivity(Intent(Intent.ACTION_VIEW, builder.build()))
    }

    private fun handleDropboxCallback(uri: Uri) {
        val error = uri.getQueryParameter("error")
        if (error != null) {
            prefs.edit().remove("dropbox_expected_account_suffix_v1").apply()
            status.text = "Dropbox engedélyezés sikertelen: $error. A meglévő natív kapcsolat megmaradt."
            showDropboxRepairStatus("⛔ Dropbox jóváhagyás megszakadt: $error. Régi kapcsolat megmaradt.")
            return
        }
        val code = uri.getQueryParameter("code") ?: run {
            showDropboxRepairStatus("⛔ A Dropbox visszairányítás nem tartalmazott engedélyezési kódot. Régi kapcsolat megmaradt.")
            return
        }
        val state = uri.getQueryParameter("state")
        val expected = prefs.getString("dropbox_oauth_state", null)
        val verifier = prefs.getString("dropbox_pkce_verifier", null)
        val profile = prefs.getString("dropbox_pending_profile", null) ?: selectedProfile()
        if (state.isNullOrBlank() || state != expected || verifier.isNullOrBlank()) {
            status.text = "Dropbox OAuth állapotellenőrzés sikertelen."
            showDropboxRepairStatus("⛔ Dropbox visszairányítás sikertelen (állapotellenőrzés). A korábbi kapcsolat megmaradt.")
            return
        }

        scope.launch {
            try {
                status.text = "Dropbox kapcsolat befejezése…"
                showDropboxRepairStatus("🔄 Dropbox jóváhagyás visszaérkezett. Az új fiók azonosítójának ellenőrzése folyamatban…")
                val tokenJson = withContext(Dispatchers.IO) {
                    exchangeCode(code, verifier)
                }
                val refresh = tokenJson.optString("refresh_token")
                val access = tokenJson.optString("access_token")
                val expires = tokenJson.optLong("expires_in", 14400L)
                if (refresh.isBlank()) error("Dropbox refresh token hiányzik")
                val accountId = tokenJson.optString("account_id")
                val actualSuffix = DropboxAccountMatch.suffix(accountId)
                val expectedSuffix = prefs.getString("dropbox_expected_account_suffix_v1", null)
                if (expectedSuffix != null &&
                    !DropboxAccountMatch.matches(expectedSuffix, accountId)
                ) {
                    prefs.edit()
                        .remove("dropbox_pkce_verifier")
                        .remove("dropbox_oauth_state")
                        .remove("dropbox_pending_profile")
                        .remove("dropbox_expected_account_suffix_v1")
                        .apply()
                    status.text = "⛔ Másik Dropbox-fiók lett kiválasztva. Kapott fiókvég: " +
                        (actualSuffix ?: "nem ellenőrizhető") +
                        ", várt: " + expectedSuffix + ". A korábbi Dropbox-kapcsolat megmaradt."
                    showDropboxRepairStatus(status.text.toString())
                    return@launch
                }
                val owner = bindOwnerIfNeeded(profile)
                if (profile != owner) error("Ez ${profileName(owner)} telefonja; a másik profil szinkronja letiltva.")
                val tokenEditor = prefs.edit()
                    .putString("dropbox_refresh_token", refresh)
                    .putString("dropbox_access_token", access)
                    .putLong("dropbox_access_expires", System.currentTimeMillis() + (expires - 60L) * 1000L)
                    .remove("dropbox_pkce_verifier")
                    .remove("dropbox_oauth_state")
                    .remove("dropbox_pending_profile")
                    .remove("dropbox_expected_account_suffix_v1")
                if (actualSuffix != null) tokenEditor.putString("dropbox_account_suffix_v1", actualSuffix)
                else tokenEditor.remove("dropbox_account_suffix_v1")
                tokenEditor.apply()
                nativeDropboxAccountLabel?.text = nativeDropboxAccountText()
                status.text = "✅ Natív Dropbox-fiók csatlakoztatva: " +
                    (actualSuffix ?: "azonosító ismeretlen") + ". A telefon tulajdonosa változatlan."
                showDropboxRepairStatus(status.text.toString())
                DailyContentScheduler.runNow(this@MainActivity)
                OrchestratorScheduler.schedule(this@MainActivity)
                OrchestratorScheduler.runNow(this@MainActivity)
                exportAndUpload(owner)
                ResilientHealthSync.schedule(this@MainActivity)
            } catch (e: Exception) {
                status.text = "Dropbox kapcsolat hiba: ${e.message ?: e.javaClass.simpleName}"
                showDropboxRepairStatus("⛔ " + status.text.toString() + ". A korábbi kapcsolatot nem töröltük.")
            }
        }
    }

    private suspend fun getAccessToken(): String {
        val existing = prefs.getString("dropbox_access_token", null)
        val exp = prefs.getLong("dropbox_access_expires", 0L)
        if (!existing.isNullOrBlank() && exp > System.currentTimeMillis() + 60_000L) return existing

        val refresh = prefs.getString("dropbox_refresh_token", null)
            ?: error("Dropbox nincs csatlakoztatva")
        val j = withContext(Dispatchers.IO) { refreshAccessToken(refresh) }
        val access = j.optString("access_token")
        val expires = j.optLong("expires_in", 14400L)
        if (access.isBlank()) error("Dropbox access token hiányzik")
        prefs.edit()
            .putString("dropbox_access_token", access)
            .putLong("dropbox_access_expires", System.currentTimeMillis() + (expires - 60L) * 1000L)
            .apply()
        return access
    }

    private fun exchangeCode(code: String, verifier: String): JSONObject {
        val body = form(
            mapOf(
                "code" to code,
                "grant_type" to "authorization_code",
                "redirect_uri" to DROPBOX_REDIRECT,
                "code_verifier" to verifier,
                "client_id" to DROPBOX_APP_KEY
            )
        )
        return postForm("https://api.dropboxapi.com/oauth2/token", body)
    }

    private fun refreshAccessToken(refresh: String): JSONObject {
        val body = form(
            mapOf(
                "refresh_token" to refresh,
                "grant_type" to "refresh_token",
                "client_id" to DROPBOX_APP_KEY
            )
        )
        return postForm("https://api.dropboxapi.com/oauth2/token", body)
    }

    private fun postForm(url: String, body: String): JSONObject {
        val conn = (URL(url).openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 20_000
            readTimeout = 20_000
            setRequestProperty("Content-Type", "application/x-www-form-urlencoded")
        }
        conn.outputStream.use { it.write(body.toByteArray(Charsets.UTF_8)) }
        val stream = if (conn.responseCode in 200..299) conn.inputStream else conn.errorStream
        val text = stream.bufferedReader().use { it.readText() }
        if (conn.responseCode !in 200..299) error("Dropbox HTTP ${conn.responseCode}: $text")
        return JSONObject(text)
    }

    private fun uploadIncoming(profile: String, json: String, token: String) {
        val arg = JSONObject()
            .put("path", "/incoming-$profile.json")
            .put("mode", "overwrite")
            .put("autorename", false)
            .put("mute", true)
            .toString()

        val conn = (URL("https://content.dropboxapi.com/2/files/upload").openConnection() as HttpURLConnection).apply {
            requestMethod = "POST"
            doOutput = true
            connectTimeout = 30_000
            readTimeout = 30_000
            setRequestProperty("Authorization", "Bearer $token")
            setRequestProperty("Content-Type", "application/octet-stream")
            setRequestProperty("Dropbox-API-Arg", arg)
        }
        conn.outputStream.use { it.write(json.toByteArray(Charsets.UTF_8)) }
        val stream = if (conn.responseCode in 200..299) conn.inputStream else conn.errorStream
        val text = stream.bufferedReader().use { it.readText() }
        if (conn.responseCode !in 200..299) error("Dropbox upload HTTP ${conn.responseCode}: $text")
    }

    private fun form(values: Map<String, String>): String =
        values.entries.joinToString("&") {
            URLEncoder.encode(it.key, "UTF-8") + "=" + URLEncoder.encode(it.value, "UTF-8")
        }

    private fun randomUrlSafe(bytes: Int): String {
        val b = ByteArray(bytes)
        SecureRandom().nextBytes(b)
        return Base64.encodeToString(b, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    }

    private fun sha256UrlSafe(value: String): String {
        val digest = MessageDigest.getInstance("SHA-256").digest(value.toByteArray(Charsets.UTF_8))
        return Base64.encodeToString(digest, Base64.URL_SAFE or Base64.NO_WRAP or Base64.NO_PADDING)
    }

    override fun onResume() {
        super.onResume()
        if (::status.isInitialized) {
            ResilientHealthSync.schedule(this)
            updateResilientStatus()
        }
        CollectionScheduler.reconcile(this)
        updateDigitalStatus()
        if (::otaSummary.isInitialized) updateOtaStatus()
        if (::gpsSummary.isInitialized) updateSh9GpsUi()
    }

    override fun onDestroy() {
        scope.cancel()
        super.onDestroy()
    }
}
