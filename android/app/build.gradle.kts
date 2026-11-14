plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.plugin.compose")
    id("org.jetbrains.kotlin.plugin.serialization")
}

// The signing key lives outside the repo (see android/README.md). Updates only install
// over an APK signed with the same key.
val toolchain = File(System.getProperty("user.home"), "android-toolchain")
val keystore = File(toolchain, "liquid-bookshelf.keystore")

android {
    namespace = "com.liquidbookshelf.app"
    compileSdk = 37
    defaultConfig {
        applicationId = "com.liquidbookshelf.app"
        minSdk = 26
        targetSdk = 36
        versionCode = 2
        versionName = "4.0.3"
    }
    signingConfigs {
        if (keystore.exists()) create("release") {
            storeFile = keystore
            storePassword = File(toolchain, "liquid-bookshelf.keystore.pass").readText().trim()
            keyAlias = "liquidbookshelf"
            keyPassword = storePassword
        }
    }
    buildTypes {
        release {
            // shortcut: no code shrinking, so nothing reflective can break untested; turn on R8 with a device test.
            isMinifyEnabled = false
            signingConfig = signingConfigs.findByName("release")
        }
    }
    buildFeatures { compose = true; buildConfig = true }
}

dependencies {
    implementation(platform("androidx.compose:compose-bom:2026.09.00"))
    implementation("androidx.compose.material3:material3")
    implementation("androidx.compose.ui:ui-tooling-preview")
    implementation("androidx.compose.material:material-icons-extended:1.7.8")
    implementation("androidx.activity:activity-compose:1.13.0")
    implementation("androidx.lifecycle:lifecycle-viewmodel-compose:2.11.0")
    implementation("androidx.lifecycle:lifecycle-runtime-compose:2.11.0")
    implementation("androidx.core:core-ktx:1.19.1")

    implementation(platform("io.github.jan-tennert.supabase:bom:3.9.0"))
    implementation("io.github.jan-tennert.supabase:auth-kt")
    implementation("io.github.jan-tennert.supabase:postgrest-kt")
    implementation("io.github.jan-tennert.supabase:storage-kt")
    implementation("io.ktor:ktor-client-okhttp:3.6.1")
    implementation("org.jetbrains.kotlinx:kotlinx-serialization-json:1.13.0")

    implementation("io.coil-kt.coil3:coil-compose:3.6.3")
    implementation("io.coil-kt.coil3:coil-network-okhttp:3.6.3")
    implementation("com.google.android.gms:play-services-code-scanner:16.1.0")
    implementation("com.google.zxing:core:3.5.4")
}
