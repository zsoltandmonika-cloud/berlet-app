plugins { id("com.android.application") version "8.11.1" }
android {
    namespace = "hu.zsoltmonika.shosmarthome"
    compileSdk = 36
    defaultConfig {
        applicationId = "hu.zsoltmonika.shosmarthome"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "0.1.0"
    }
    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }
    buildTypes { release { isMinifyEnabled = false } }
}
