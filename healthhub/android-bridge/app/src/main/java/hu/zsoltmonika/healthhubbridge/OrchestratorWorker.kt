package hu.zsoltmonika.healthhubbridge

import android.content.Context
import android.os.Build
import androidx.health.connect.client.HealthConnectClient
import androidx.health.connect.client.permission.HealthPermission
import androidx.work.CoroutineWorker
import androidx.work.WorkerParameters
import org.json.JSONArray
import org.json.JSONObject
import java.util.UUID

class OrchestratorWorker(
    appContext: Context,
    params: WorkerParameters
) : CoroutineWorker(appContext, params) {

    companion object {
        private const val ROOT = "/HealthHub/orchestrator"
        private const val DEVICES = ROOT + "/devices"
        private const val COMMANDS = ROOT + "/commands"
        private const val STATUS = ROOT + "/status"
        private const val DEVICE_ID_KEY = "orchestrator_device_id_v1"
        private const val LAST_COMMAND_KEY = "orchestrator_last_command_v1"
    }

    private fun deviceId(prefs: android.content.SharedPreferences): String {
        val existing = prefs.getString(DEVICE_ID_KEY, null)
        if (!existing.isNullOrBlank()) return existing
        val id = "android-" + UUID.randomUUID().toString()
        prefs.edit().putString(DEVICE_ID_KEY, id).apply()
        return id
    }

    private fun ownerProfile(prefs: android.content.SharedPreferences): String? =
        prefs.getString("device_owner_profile", null)?.takeIf { it == "zsolt" || it == "monika" }

    private fun deviceName(): String {
        val maker = Build.MANUFACTURER.orEmpty().trim()
        val model = Build.MODEL.orEmpty().trim()
        return listOf(maker, model).filter { it.isNotBlank() }.joinToString(" ").ifBlank { "Android device" }
    }

    private suspend fun uploadHeartbeat(
        prefs: android.content.SharedPreferences,
        id: String,
        owner: String?
    ) {
        val profiles = JSONArray()
        if (owner != null) profiles.put(owner)
        val obj = JSONObject()
            .put("schema", "healthhub.orchestrator.device/1")
            .put("deviceId", id)
            .put("deviceType", "android")
            .put("name", deviceName())
            .put("platform", "Android " + Build.VERSION.RELEASE)
            .put("browser", JSONObject.NULL)
            .put("build", BuildConfig.VERSION_NAME)
            .put("buildCode", BuildConfig.VERSION_CODE)
            .put("otaUpdateAvailable", OtaUpdateManager.cached(applicationContext) != null)
            .put("otaCandidateVersion", OtaUpdateManager.cached(applicationContext)?.version ?: JSONObject.NULL)
            .put("otaLastCheckedAt",
                OtaUpdateManager.lastChecked(applicationContext).takeIf { it > 0L }?.let {
                    java.time.Instant.ofEpochMilli(it).toString()
                } ?: JSONObject.NULL)
            .put("otaLastError", OtaUpdateManager.lastError(applicationContext) ?: JSONObject.NULL)
            .put("profileCapability", profiles)
            .put("activeProfile", owner ?: JSONObject.NULL)
            .put("capabilities", JSONArray().put("health").put("daily").put("ota").also {
                if (owner != null && OneTechnicalDiagnostics.consent(prefs)) it.put("diagnostics")
                if (owner != null && OneRemoteAdmin.consent(prefs)) {
                    it.put("gps_repair")
                    it.put("remote_config")
                    it.put("agent_reconcile")
                    it.put("dropbox_account_review")
                }
                if (owner != null && FamilyGuardContinuity.remoteStopAllowed(applicationContext)) {
                    it.put("gps_stop")
                    it.put("gps_resume_request")
                    it.put("sos_contact_request")
                }
            })
            .put("familyGuardGpsAutoRestarts", FamilyGuardContinuity.enabled(applicationContext))
            .put("remoteAdminAllowed", OneRemoteAdmin.consent(prefs))
            .put("networkStatus", OneRemoteAdmin.network(applicationContext))
            .put("bluetoothEnabled", OneRemoteAdmin.bluetoothEnabled(applicationContext))
            .put("batteryPct", OneRemoteAdmin.battery(applicationContext))
            .put("familyGuardNativeGpsActive", Sh9GpsService.active)
            .put("smartLocationEngine", applicationContext.getSharedPreferences(
                Sh9GpsService.PREFS, Context.MODE_PRIVATE)
                .getString(Sh9GpsService.KEY_LOCATION_ENGINE, "not-started"))
            .put("smartLocationMode", applicationContext.getSharedPreferences(
                Sh9GpsService.PREFS, Context.MODE_PRIVATE)
                .getString(Sh9GpsService.KEY_LOCATION_MODE, "not-started"))
            .put("smartLocationLastFixAt", maxOf(Sh9GpsService.lastFixAtMillis, applicationContext.getSharedPreferences(
                    Sh9GpsService.PREFS, Context.MODE_PRIVATE).getLong(Sh9GpsService.KEY_LAST_FIX_AT, 0L)).takeIf { it > 0L }?.let {
                java.time.Instant.ofEpochMilli(it).toString()
            } ?: JSONObject.NULL)
            .put("gpsLastRecoveryAt", applicationContext.getSharedPreferences(
                Sh9GpsService.PREFS, Context.MODE_PRIVATE)
                .getLong(Sh9GpsService.KEY_LAST_REPAIR_AT, 0L).takeIf { it > 0L }?.let {
                    java.time.Instant.ofEpochMilli(it).toString()
                } ?: JSONObject.NULL)
            .put("familyGuardUploadStatus", prefs.getString(
                FamilyGuardNativeRelay.KEY_RESULT, "not-started"))
            .put("familyGuardLastUploadedAt", prefs.getLong(
                FamilyGuardNativeRelay.KEY_LAST_UPLOAD, 0L).takeIf { it > 0L }?.let {
                    java.time.Instant.ofEpochMilli(it).toString()
                } ?: JSONObject.NULL)
            .put("familyGuardBackgroundPermission", FamilyGuardContinuity.hasBackgroundLocation(applicationContext))
            .put("familyGuardBootResult", prefs.getString(FamilyGuardContinuity.KEY_BOOT_RESULT, "not-tested"))
            .put("lastSeenAt", java.time.Instant.now().toString())
            .put("lastHealthSyncAt",
                prefs.getLong(ResilientHealthSync.KEY_LAST_SUCCESS, 0L).takeIf { it > 0L }?.let {
                    java.time.Instant.ofEpochMilli(it).toString()
                } ?: JSONObject.NULL)
            .put("lastHealthSummary", prefs.getString(ResilientHealthSync.KEY_COUNTS, null) ?: JSONObject.NULL)
            .put("lastHealthError", prefs.getString(ResilientHealthSync.KEY_LAST_ERROR, null) ?: JSONObject.NULL)
            .put("lastCommandId", prefs.getString(LAST_COMMAND_KEY, null) ?: JSONObject.NULL)
            .put("visible", false)
        DropboxVaultClient.uploadTextWithFolderRecovery(
            prefs, DEVICES + "/" + id + ".json", obj.toString(2) + "\n",
            listOf(DropboxVaultClient.ROOT, ROOT, DEVICES)
        )
    }

    private suspend fun writeStatus(
        prefs: android.content.SharedPreferences,
        id: String,
        cmd: JSONObject,
        state: String,
        steps: JSONArray,
        message: String,
        startedAt: String?,
        technicalSnapshot: JSONObject? = null
    ) {
        val scopes = cmd.optJSONArray("scopes") ?: JSONArray()
        OneOpsLog.record(prefs, "orchestrator", state)
        if (technicalSnapshot != null) {
            technicalSnapshot.put("recentAgentEvents", OneOpsLog.recent(prefs))
        }
        val obj = JSONObject()
            .put("schema", "healthhub.orchestrator.status/1")
            .put("deviceId", id)
            .put("deviceType", "android")
            .put("commandId", cmd.optString("commandId"))
            .put("state", state)
            .put("updatedAt", java.time.Instant.now().toString())
            .put("startedAt", startedAt ?: JSONObject.NULL)
            .put("completedAt", if (state in setOf("done", "partial", "failed", "expired", "rejected")) java.time.Instant.now().toString() else JSONObject.NULL)
            .put("profileScope", cmd.optString("profileScope", "all"))
            .put("scopes", scopes)
            .put("steps", steps)
            .put("message", message)
        if (technicalSnapshot != null) obj.put("diagnostics", technicalSnapshot)
        DropboxVaultClient.uploadTextWithFolderRecovery(
            prefs, STATUS + "/" + id + ".json", obj.toString(2) + "\n",
            listOf(DropboxVaultClient.ROOT, ROOT, STATUS)
        )
    }

    private fun step(id: String, label: String, status: String, error: String? = null): JSONObject =
        JSONObject()
            .put("id", id)
            .put("label", label)
            .put("status", status)
            .put("updatedAt", java.time.Instant.now().toString())
            .also { if (!error.isNullOrBlank()) it.put("error", error.take(220)) }

    private fun scopes(cmd: JSONObject): Set<String> {
        val raw = mutableSetOf<String>()
        val arr = cmd.optJSONArray("scopes")
        if (arr != null) {
            for (i in 0 until arr.length()) raw += arr.optString(i)
        } else {
            raw += cmd.optString("scope", "full")
        }
        if ("full" in raw) return setOf("structured", "profile", "health", "devices", "daily", "lena")
        return raw
    }

    private suspend fun runHealthSync(
        prefs: android.content.SharedPreferences,
        owner: String
    ) {
        if (HealthConnectClient.getSdkStatus(applicationContext) != HealthConnectClient.SDK_AVAILABLE) {
            error("Health Connect nem elérhető")
        }
        val client = HealthConnectClient.getOrCreate(applicationContext)
        val granted = client.permissionController.getGrantedPermissions()
        if (!granted.containsAll(HealthConnectExporter.requiredPermissions(client))) {
            error("Hiányzó Health Connect adatengedély")
        }
        if (HealthPermission.PERMISSION_READ_HEALTH_DATA_IN_BACKGROUND !in granted) {
            error("Hiányzik a háttérben olvasás engedélye")
        }
        val exporter = HealthConnectExporter(client)
        val json = exporter.export(owner)
        if (!exporter.hasUsefulData(json)) {
            error("Nincs tényleges Health Connect-adat; az előző Dropbox-fájl érintetlen. " + exporter.countSummary(json))
        }
        DropboxVaultClient.ensureFolder(prefs, DropboxVaultClient.ROOT)
        DropboxVaultClient.ensureFolder(prefs, DropboxVaultClient.PROFILES_DIR)
        DropboxVaultClient.uploadHealthConnectSnapshot(prefs, owner, json)
        prefs.edit()
            .putLong(ResilientHealthSync.KEY_LAST_SUCCESS, System.currentTimeMillis())
            .putString(ResilientHealthSync.KEY_COUNTS, exporter.countSummary(json))
            .remove(ResilientHealthSync.KEY_LAST_ERROR)
            .remove(ResilientHealthSync.KEY_NEEDS_ACTION)
            .apply()
    }

    override suspend fun doWork(): Result {
        val prefs = applicationContext.getSharedPreferences(SyncScheduler.PREFS, Context.MODE_PRIVATE)
        // New central phone presence must not depend on Dropbox auth or its account ID.
        // It remains disabled until explicit pairing by the phone's owner.
        val id = deviceId(prefs)
        val owner = ownerProfile(prefs)
        if (FamilyDeviceCentral.prepared(prefs) && (owner == "zsolt" || owner == "monika")) {
            try {
                FamilyDeviceCentral.heartbeat(prefs, owner, id, BuildConfig.VERSION_NAME)
            } catch (_: Exception) {
                prefs.edit().putString(FamilyDeviceCentral.RESULT, "temporarily_unavailable").apply()
            }
        }
        // Repair an unexpectedly killed location foreground service using only
        // the owner's already-approved persistent GPS consent. A real STOP clears
        // that consent and therefore cannot be undone by this worker. This is
        // intentionally skipped by read-only registration diagnostics.
        if (!inputData.getBoolean("hh_registry_diagnostic_only", false) &&
            !Sh9GpsService.active && FamilyGuardContinuity.canRestart(applicationContext)) {
            val nowMs = System.currentTimeMillis()
            val lastMs = prefs.getLong("family_guard_periodic_recovery_at_v1", 0L)
            if (nowMs >= lastMs && nowMs - lastMs >= 15 * 60_000L) {
                prefs.edit().putLong("family_guard_periodic_recovery_at_v1", nowMs).apply()
                val recovery = FamilyGuardContinuity.restartApprovedGps(applicationContext)
                prefs.edit().putString("family_guard_periodic_recovery_result_v1", recovery).apply()
            }
        }
        DropboxVaultClient.ensureCredentialVersion(prefs)
        if (!DropboxVaultClient.hasRefreshToken(prefs)) return Result.success()

        return try {
            uploadHeartbeat(prefs, id, owner)
            // A diagnostic user tap must never consume queued remote commands.
            if (inputData.getBoolean("hh_registry_diagnostic_only", false)) {
                return Result.success()
            }

            val text = DropboxVaultClient.downloadTextOrNull(prefs, COMMANDS + "/" + id + ".json")
                ?: return Result.success()
            val cmd = JSONObject(text)
            if (cmd.optString("schema") != "healthhub.orchestrator.command/1") return Result.success()
            if (cmd.optString("targetDeviceId") != id) return Result.success()

            val commandId = cmd.optString("commandId")
            if (commandId.isBlank() || commandId == prefs.getString(LAST_COMMAND_KEY, null)) {
                return Result.success()
            }

            // Reject cross-profile, expired and unknown remote actions before execution.
            val requestedOwner = cmd.optString("profileScope")
            val actionScopes = scopes(cmd)
            val allowed = setOf("health", "daily", "ota", "diagnostics",
                "structured", "profile", "devices", "lena",
                "gps_stop", "gps_resume_request", "sos_contact_request",
                "gps_repair", "remote_config", "agent_reconcile",
                "dropbox_account_review")
            val issued = runCatching { java.time.Instant.parse(cmd.getString("issuedAt")) }.getOrNull()
            val deadline = runCatching { java.time.Instant.parse(cmd.getString("expiresAt")) }.getOrNull()
            val now = java.time.Instant.now()
            if (owner == null || requestedOwner != owner || actionScopes.isEmpty() ||
                actionScopes.any { it !in allowed } ||
                issued == null || deadline == null ||
                issued.isAfter(now.plusSeconds(300)) ||
                issued.isBefore(now.minusSeconds(24 * 3600)) ||
                !deadline.isAfter(now) || deadline.isAfter(issued.plusSeconds(24 * 3600 + 5)) ||
                ("dropbox_account_review" in actionScopes &&
                    (actionScopes.size != 1 || deadline.isAfter(issued.plusSeconds(3600))))) {
                prefs.edit().putString(LAST_COMMAND_KEY, commandId).apply()
                writeStatus(prefs, id, cmd, "rejected", JSONArray(),
                    "Parancs elutasítva: tulajdonos, művelet vagy érvényesség hibás.", null)
                return Result.success()
            }

            val expiresAt = cmd.optString("expiresAt")
            if (expiresAt.isNotBlank()) {
                val expired = try { java.time.Instant.parse(expiresAt).isBefore(java.time.Instant.now()) } catch (_: Exception) { false }
                if (expired) {
                    prefs.edit().putString(LAST_COMMAND_KEY, commandId).apply()
                    writeStatus(prefs, id, cmd, "expired", JSONArray(), "Parancs lejárt.", null)
                    uploadHeartbeat(prefs, id, owner)
                    return Result.success()
                }
            }

            val startedAt = java.time.Instant.now().toString()
            val steps = JSONArray()
            writeStatus(prefs, id, cmd, "running", steps, "Parancs végrehajtása", startedAt)

            var failed = 0
            var skipped = 0
            var technicalSnapshot: JSONObject? = null
            val requestedProfile = cmd.optString("profileScope", "all")
            val requestedScopes = actionScopes

            if ("health" in requestedScopes) {
                if (owner == null || (requestedProfile != "all" && requestedProfile != owner)) {
                    skipped++
                    steps.put(step("health", "Health + Activity", "skipped"))
                } else {
                    try {
                        runHealthSync(prefs, owner)
                        steps.put(step("health", "Health + Activity", "done"))
                    } catch (e: Exception) {
                        failed++
                        steps.put(step("health", "Health + Activity", "failed", e.message ?: e.javaClass.simpleName))
                    }
                }
            }

            if ("diagnostics" in requestedScopes) {
                if (!OneTechnicalDiagnostics.consent(prefs)) {
                    failed++
                    steps.put(step("diagnostics", "Műszaki diagnosztika", "failed",
                        "A telefon tulajdonosa nem engedélyezte a távoli műszaki diagnosztikát."))
                } else {
                    try {
                        technicalSnapshot = OneTechnicalDiagnostics.snapshot(applicationContext, prefs)
                        steps.put(step("diagnostics", "Műszaki diagnosztika", "done"))
                    } catch (e: Exception) {
                        failed++
                        steps.put(step("diagnostics", "Műszaki diagnosztika", "failed",
                            e.javaClass.simpleName))
                    }
                }
            }

            if ("ota" in requestedScopes) {
                try {
                    val candidate = OtaUpdateManager.check(applicationContext)
                    if (candidate != null) OtaUpdateManager.notifyAvailable(applicationContext, candidate)
                    steps.put(step("ota", "Software Update", "done",
                        if (candidate == null) "Nincs engedélyezett új kiadás."
                        else "v${candidate.version} értesítés elküldve; telepítéshez telefonos jóváhagyás szükséges."))
                } catch (e: Exception) {
                    failed++
                    steps.put(step("ota", "Software Update", "failed", e.message ?: e.javaClass.simpleName))
                }
            }

            if (requestedScopes.any { it in setOf("gps_repair", "remote_config", "agent_reconcile") }) {
                for (scope in listOf("remote_config", "agent_reconcile", "gps_repair")) {
                    if (scope !in requestedScopes) continue
                    if (!OneRemoteAdmin.consent(prefs)) {
                        failed++
                        steps.put(step(scope, "SH9 Remote Admin", "rejected", "Tulajdonosi Remote Admin engedély hiányzik."))
                        continue
                    }
                    try {
                        val outcome = when (scope) {
                            "remote_config" -> OneRemoteAdmin.configure(applicationContext, prefs, cmd.optJSONObject("config"))
                            "agent_reconcile" -> OneRemoteAdmin.reconcileJobs(applicationContext, prefs)
                            else -> OneRemoteAdmin.repairGps(applicationContext, prefs)
                        }
                        if (scope == "gps_repair" || scope == "agent_reconcile") {
                            // Scheduling or requesting a repair is never proof of a fresh GPS fix.
                            skipped++
                            steps.put(step(scope, "SH9 Remote Admin", "queued", outcome))
                        } else {
                            steps.put(step(scope, "SH9 Remote Config", "done", outcome))
                        }
                    } catch (e: Exception) {
                        failed++
                        steps.put(step(scope, "SH9 Remote Admin", "failed", e.javaClass.simpleName))
                    }
                }
            }

            // A Dropbox-váltás távolról NEM hajtható végre: itt kizárólag
            // egy tulajdonos által megnyitható, lejáró értesítés jön létre.
            if ("dropbox_account_review" in requestedScopes) {
                val review = cmd.optJSONObject("accountReview")
                val suffix = review?.optString("targetSuffix").orEmpty()
                if (!OneRemoteAdmin.consent(prefs)) {
                    failed++
                    steps.put(step("dropbox_account_review", "Dropbox ellenőrzés", "rejected",
                        "A telefon tulajdonosa nem engedélyezte a Remote Admin funkciót."))
                } else if (review == null || review.length() != 1 ||
                    !DropboxAccountMatch.validExpected(suffix)) {
                    failed++
                    steps.put(step("dropbox_account_review", "Dropbox ellenőrzés", "rejected",
                        "Hiányzó vagy hibás célfiók-azonosító."))
                } else {
                    try {
                        if (DropboxAccountReviewNotification.request(
                                applicationContext, commandId, suffix, expiresAt)) {
                            skipped++
                            steps.put(step("dropbox_account_review", "Dropbox ellenőrzés", "queued",
                                "Magyar nyelvű értesítés elküldve. A döntés a telefon tulajdonosáé."))
                        } else {
                            failed++
                            steps.put(step("dropbox_account_review", "Dropbox ellenőrzés", "failed",
                                "Az értesítés nem küldhető el; ellenőrizd az Android értesítési engedélyét."))
                        }
                    } catch (e: Exception) {
                        failed++
                        steps.put(step("dropbox_account_review", "Dropbox ellenőrzés", "failed",
                            e.javaClass.simpleName))
                    }
                }
            }

            if ("gps_stop" in requestedScopes) {
                if (!FamilyGuardContinuity.remoteStopAllowed(applicationContext)) {
                    failed++
                    steps.put(step("gps_stop", "GPS távoli leállítása", "rejected",
                        "A telefon tulajdonosa nem engedélyezte a távoli leállítást."))
                } else {
                    try {
                        FamilyGuardContinuity.disable(applicationContext)
                        // stopService succeeded in dispatching a stop: live GPS cessation must
                        // be independently verified by a later fresh heartbeat.
                        steps.put(step("gps_stop", "GPS leállítás", "queued",
                            "Android stopService kérve; következő heartbeat szükséges."))
                        skipped++
                    } catch (e: Exception) {
                        failed++
                        steps.put(step("gps_stop", "GPS leállítás", "failed", e.javaClass.simpleName))
                    }
                }
            }
            for ((scope,requestKind,label) in listOf(
                Triple("gps_resume_request", GuardianEmergencyNotification.ACTION_GPS_RESUME,
                    "GPS újraindítási jóváhagyáskérés"),
                Triple("sos_contact_request", GuardianEmergencyNotification.ACTION_SOS_CONTACT,
                    "SOS kapcsolatfelvételi kérés")
            )) {
                if (scope !in requestedScopes) continue
                if (!FamilyGuardContinuity.remoteStopAllowed(applicationContext)) {
                    failed++
                    steps.put(step(scope, label, "rejected", "Telefonos, előzetes hozzájárulás szükséges."))
                } else {
                    try {
                        if (GuardianEmergencyNotification.request(applicationContext, requestKind, commandId)) {
                            // Notification delivery is NOT user approval, GPS activation or a call.
                            skipped++
                            steps.put(step(scope, label, "queued",
                                "Android-értesítés közzétéve, tulajdonosi döntésre vár."))
                        } else {
                            failed++
                            steps.put(step(scope, label, "failed",
                                "Android értesítési engedély hiányzik vagy nem támogatott."))
                        }
                    } catch (e: Exception) {
                        failed++
                        steps.put(step(scope, label, "failed", e.javaClass.simpleName))
                    }
                }
            }

            if ("daily" in requestedScopes) {
                try {
                    DailyContentScheduler.runNow(applicationContext)
                    skipped++ // Enqueued is not proof that the upload finished.
                    steps.put(step("daily", "Daily Cloud", "queued"))
                } catch (e: Exception) {
                    failed++
                    steps.put(step("daily", "Daily Cloud", "failed", e.message ?: e.javaClass.simpleName))
                }
            }

            listOf(
                "structured" to "Structured Vault",
                "profile" to "Profile Vault",
                "devices" to "Devices Cloud",
                "lena" to "Léna Context"
            ).forEach { pair ->
                if (pair.first in requestedScopes) {
                    skipped++
                    steps.put(step(pair.first, pair.second, "skipped"))
                }
            }

            prefs.edit().putString(LAST_COMMAND_KEY, commandId).apply()
            // A queued recovery is NOT a failure and NOT verified success. Keep
            // the backward-compatible "partial" protocol state, but tell the
            // family member what actually happened rather than showing an error.
            val pendingSteps = (0 until steps.length()).count {
                steps.optJSONObject(it)?.optString("status") == "queued"
            }
            val omittedSteps = (0 until steps.length()).count {
                steps.optJSONObject(it)?.optString("status") == "skipped"
            }
            val finalState = if (failed == 0 && skipped == 0) "done" else "partial"
            val finalMessage = when {
                failed > 0 ->
                    "$failed művelet sikertelen vagy elutasított. A részletes lépésállapot és a friss telefonjelentés ellenőrizendő."
                pendingSteps > 0 && omittedSteps > 0 ->
                    "$pendingSteps művelet elindítva vagy jóváhagyásra vár, $omittedSteps művelet kihagyva. Ez még nem igazolt siker."
                pendingSteps > 0 ->
                    "$pendingSteps művelet elindítva vagy jóváhagyásra vár. A végrehajtást friss telefonjelentéssel kell igazolni."
                omittedSteps > 0 ->
                    "$omittedSteps művelet kihagyva vagy nem támogatott; a többi befejeződött."
                else -> "A kért műveletek ténylegesen befejeződtek."
            }
            writeStatus(
                prefs, id, cmd, finalState, steps, finalMessage,
                startedAt, technicalSnapshot
            )
            uploadHeartbeat(prefs, id, owner)
            Result.success()
        } catch (e: Exception) {
            val diagnostic = DropboxVaultClient.safeDiagnosticCode(e)
            OneOpsLog.record(prefs, "orchestrator", "retry", diagnostic)
            prefs.edit()
                .putLong("last_orchestrator_error_ms", System.currentTimeMillis())
                .putString("last_orchestrator_error", diagnostic)
                .apply()
            Result.retry()
        }
    }
}
