plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
    id("kotlin-parcelize")
}

// Proprietary Samsung Health Data SDK is never published in this repository.
// Production APKs remain Health Connect-only unless an owner explicitly builds
// a private, opted-in Samsung Direct pilot using Samsung's local AAR.
val hhSamsungPilotAar = file("private-samsung-sdk/samsung-health-data-api.aar")
val hhSamsungPilotRequested = providers.gradleProperty("hhSamsungDirectPilot").orNull == "true"
// Separate opt-in integrated release *candidate*. Not enabled in normal OTA.
// Must be built locally with the proprietary AAR and the original OTA signing key.
// Never publish/install without Samsung partner registration for exact package+signer.
val hhSamsungIntegratedCandidateRequested =
    providers.gradleProperty("hhSamsungIntegratedCandidate").orNull == "true"
if (hhSamsungPilotRequested && hhSamsungIntegratedCandidateRequested) {
    error("Choose either private Samsung debug Pilot or integrated signed candidate, never both.")
}
if (hhSamsungIntegratedCandidateRequested &&
    gradle.startParameter.taskNames.none {
        it.contains("assembleRelease", ignoreCase = true)
    }) {
    error("Integrated Samsung candidate is RELEASE-only; use :app:assembleRelease -PhhSamsungIntegratedCandidate=true.")
}
// Samsung Direct is only for an isolated DEBUG test APK. Never compile it into
// a signed production release, OTA or a broad task which may build a release.
if (hhSamsungPilotRequested && gradle.startParameter.taskNames.any {
    it.contains("release", ignoreCase = true) ||
    it.contains("bundle", ignoreCase = true) ||
    it.contains("publish", ignoreCase = true) ||
    it.equals("build", ignoreCase = true) ||
    it.equals("assemble", ignoreCase = true)
}) {
    error("Samsung Direct pilot is DEBUG-ONLY. Use :app:assembleDebug -PhhSamsungDirectPilot=true.")
}
if ((hhSamsungPilotRequested || hhSamsungIntegratedCandidateRequested) && !hhSamsungPilotAar.isFile) {
    error("Samsung pilot needs app/private-samsung-sdk/samsung-health-data-api.aar downloaded from Samsung Developer.")
}
// Budy is an internal HH One component, never a second installable application.
val shoBudyIntegratedCandidate = providers.gradleProperty("shoBudyIntegratedCandidate").orNull == "true"
val shoPrivateOtaBatch = providers.gradleProperty("shoPrivateOtaBatch").orNull == "true"
val shoBudyAutoConnectCandidate = providers.gradleProperty("shoBudyAutoConnectCandidate").orNull == "true"
if(shoBudyIntegratedCandidate && (!shoBudyAutoConnectCandidate || shoPrivateOtaBatch)) error("AutoConnect requires a new separately approved signed candidate; never rebuild 76/77.")
if(shoBudyAutoConnectCandidate && !shoBudyIntegratedCandidate) error("AutoConnect signing flag requires the integrated Budy release path.")
if (shoPrivateOtaBatch && !hhSamsungIntegratedCandidateRequested) error("Private OTA batch is signed integrated release only.")
val shoBudyInternalCompileOnly = providers.gradleProperty("shoBudyInternalCompileOnly").orNull == "true"
if (providers.gradleProperty("shoBudyFirebasePilot").orNull == "true") {
    error("Separate Budy pilot retired: use the original signed HH One OTA identity.")
}
if (shoBudyIntegratedCandidate && (!hhSamsungIntegratedCandidateRequested || shoBudyInternalCompileOnly ||
    gradle.startParameter.taskNames.any { !it.contains("assembleRelease", true) })) {
    error("Budy OTA requires the existing signed Samsung-integrated release path only.")
}
if (shoBudyInternalCompileOnly && (hhSamsungPilotRequested || hhSamsungIntegratedCandidateRequested ||
    gradle.startParameter.taskNames.any { !it.contains("Debug", true) })) {
    error("Internal compile-only QA must not publish or sign an APK.")
}
check(!file("src/main/res/drawable-nodpi/budy_postman.webp").exists() &&
    !file("src/main/res/raw/budy_mail_chime_loud.wav").exists()) {
    "Keep private Budy media in src/budyFirebasePrivate/res only."
}
if (shoBudyIntegratedCandidate) {
    check(file("src/budyFirebasePrivate/res/values/budy_firebase.xml").isFile) {
        "Production Firebase registration and private resources are required."
    }
    check(file("src/budyFirebasePrivate/res/drawable-nodpi/budy_postman.webp").isFile &&
        file("src/budyFirebasePrivate/res/raw/budy_mail_chime_loud.wav").isFile) {
        "Approved private Budy media required."
    }
}
val shoBudyEnabled = shoBudyIntegratedCandidate || shoBudyInternalCompileOnly
val shoBudyVariant = if (shoBudyIntegratedCandidate) "release" else "debug"
val hhSamsungPilotEnabled = hhSamsungPilotRequested && hhSamsungPilotAar.isFile
val hhSamsungIntegratedCandidateEnabled =
    hhSamsungIntegratedCandidateRequested && hhSamsungPilotAar.isFile
val hhSamsungDirectEnabled = hhSamsungPilotEnabled || hhSamsungIntegratedCandidateEnabled
// A candidate bearing the actual HH One package must never be produced unsigned.
// This does NOT establish Samsung partner approval, and it does NOT publish OTA.
if (hhSamsungIntegratedCandidateEnabled &&
    listOf("HH_OTA_KEYSTORE_PATH", "HH_OTA_KEYSTORE_PASSWORD",
           "HH_OTA_KEY_ALIAS", "HH_OTA_KEY_PASSWORD")
        .any { System.getenv(it).isNullOrBlank() }) {
    error("Samsung integrated candidate requires the existing HH One OTA signing credentials.")
}

android {
    namespace = "hu.zsoltmonika.healthhubbridge"
    compileSdk = 36

    defaultConfig {
        applicationId = "hu.zsoltmonika.healthhubbridge"
        minSdk = 26
        // Samsung Health Data SDK 1.1.0 requires API 29. Keep standard HH One
        // minSdk 26; raise it ONLY for the private Samsung Direct debug pilot.
        if (hhSamsungDirectEnabled) {
            minSdk = 29
        }
        targetSdk = 35
        versionCode = 51
        versionName = "0.15.24"
        // v0.15.24/build51: candidate with guarded native GPS and Dropbox uploader repairs.
        // Signed OTA promotion is separately approved and certificate-gated.
        // Build 71 / 0.15.44 is a signed candidate only; OTA promotion is handled by the separate release workflow.
        if (hhSamsungIntegratedCandidateEnabled) {
            versionCode = 75
            versionName = "0.15.48"
            if (shoBudyIntegratedCandidate) {
                versionCode = 78
                versionName = "0.15.51"
            } else if (shoPrivateOtaBatch) {
                versionCode = 76
                versionName = "0.15.49"
            }
        }
        // Actual signed publication remains separately approved and certificate-gated.
        // No signed OTA is published by merging: release requires manual approval.
    }

    buildFeatures {
        buildConfig = true
    }
    defaultConfig {
        buildConfigField("boolean", "SHO_BUDY_ENABLED", shoBudyEnabled.toString())
        // Do not replace ordinary web push until physical-device UAT and token recovery pass.
        buildConfigField("boolean", "SHO_BUDY_LIVE_ENABLED", "false")
        buildConfigField("boolean", "HH_SAMSUNG_DIRECT_PILOT", hhSamsungPilotEnabled.toString())
        buildConfigField("boolean", "HH_SAMSUNG_DIRECT_AVAILABLE", hhSamsungDirectEnabled.toString())
        buildConfigField("boolean", "HH_SAMSUNG_DIRECT_CANDIDATE", hhSamsungIntegratedCandidateEnabled.toString())
    }
    if (hhSamsungDirectEnabled) {
        sourceSets.getByName("main").java.srcDir("src/samsungDirectPilot/kotlin")
    }
    if (shoBudyEnabled) {
        sourceSets.getByName(shoBudyVariant).java.srcDir("src/budyFirebase/kotlin")
        sourceSets.getByName(shoBudyVariant).manifest.srcFile("src/budyFirebase/AndroidManifest.xml")
        if (shoBudyIntegratedCandidate) {
            sourceSets.getByName("release").res.srcDir("src/budyFirebasePrivate/res")
        }
    }

    // OTA key is created once, stored only in GitHub Actions encrypted secrets.
    // Unsigned release builds are deliberately never published as OTA updates.
    signingConfigs {
        if (listOf(
                System.getenv("HH_OTA_KEYSTORE_PATH"),
                System.getenv("HH_OTA_KEYSTORE_PASSWORD"),
                System.getenv("HH_OTA_KEY_ALIAS"),
                System.getenv("HH_OTA_KEY_PASSWORD")
            ).all { !it.isNullOrBlank() }) {
            create("ota") {
                storeFile = file(System.getenv("HH_OTA_KEYSTORE_PATH"))
                storePassword = System.getenv("HH_OTA_KEYSTORE_PASSWORD")
                keyAlias = System.getenv("HH_OTA_KEY_ALIAS")
                keyPassword = System.getenv("HH_OTA_KEY_PASSWORD")
            }
        }
    }
    buildTypes {
        debug {
            // Private SDK pilot installs beside HH One rather than replacing its
            // signed package or wiping the owner's Health Connect credentials.
            if (hhSamsungPilotEnabled) {
                applicationIdSuffix = ".samsungpilot"
                versionNameSuffix = "-samsungpilot"
            }
        }
        release {
            isMinifyEnabled = false
            if (signingConfigs.findByName("ota") != null) {
                signingConfig = signingConfigs.getByName("ota")
            }
        }
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    kotlinOptions { jvmTarget = "17" }
}

dependencies {
    if (shoBudyEnabled) {
        add(shoBudyVariant + "Implementation", "com.google.firebase:firebase-messaging:26.0.3")
    }
    if (hhSamsungDirectEnabled) {
        implementation(files(hhSamsungPilotAar))
        implementation("com.google.code.gson:gson:2.13.1")
    }
    implementation("androidx.activity:activity-ktx:1.10.1")
    implementation("androidx.health.connect:connect-client:1.1.0")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.10.1")
    implementation("androidx.work:work-runtime-ktx:2.11.2")
    implementation("com.google.android.gms:play-services-location:21.3.0")
    // Keep Activity Result lifecycle compatible with transitive Play services fragments.
    implementation("androidx.fragment:fragment:1.7.1")
    testImplementation("junit:junit:4.13.2")
    testImplementation("org.json:json:20240303")
}
