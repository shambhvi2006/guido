import java.util.Properties
import org.jetbrains.kotlin.gradle.dsl.JvmTarget

plugins {
    id("com.android.application")
    id("org.jetbrains.kotlin.android")
}

// Firebase is optional at build time: the google-services plugin is applied
// ONLY when app/google-services.json exists. Without it the app still builds
// and AiRouter reports NOT_CONFIGURED ("AI help isn't set up yet").
val hasGoogleServicesJson = file("google-services.json").exists()
if (hasGoogleServicesJson) {
    apply(plugin = "com.google.gms.google-services")
}

// Release signing credentials live outside the repo (../waylo-keys/) and are
// referenced via a gitignored keystore.properties — never hardcode secrets here.
val keystorePropertiesFile = rootProject.file("keystore.properties")
val keystoreProperties = Properties()
val hasKeystoreProperties = keystorePropertiesFile.exists()
if (hasKeystoreProperties) {
    keystoreProperties.load(keystorePropertiesFile.inputStream())
}

android {
    // shared/scam-rules.json (also used by the Chrome extension) ships as an asset.
    sourceSets {
        getByName("main") { assets.srcDirs("src/main/assets", "../../shared") }
    }
    namespace = "com.waylo"
    compileSdk = 36

    defaultConfig {
        applicationId = "com.guido.app"
        minSdk = 26
        targetSdk = 35
        versionCode = 1
        versionName = "1.0"

        testInstrumentationRunner = "androidx.test.runner.AndroidJUnitRunner"

        // Waylo Hybrid is free to use (hackathon rule): the ₹99 paywall is off.
        buildConfigField("boolean", "PAYWALL_ENABLED", "false")
        // True when app/google-services.json was present at build time.
        buildConfigField("boolean", "FIREBASE_CONFIGURED", hasGoogleServicesJson.toString())
        // Cloud model used by Firebase AI Logic hybrid inference (on-device = Gemini Nano via AICore).
        buildConfigField("String", "CLOUD_MODEL", "\"gemini-3.5-flash-lite\"")
    }

    signingConfigs {
        if (hasKeystoreProperties) {
            create("release") {
                storeFile = rootProject.file(keystoreProperties.getProperty("storeFile"))
                storePassword = keystoreProperties.getProperty("storePassword")
                keyAlias = keystoreProperties.getProperty("keyAlias")
                keyPassword = keystoreProperties.getProperty("keyPassword")
            }
        }
    }

    buildTypes {
        release {
            isMinifyEnabled = true
            isShrinkResources = true
            isDebuggable = false
            proguardFiles(
                getDefaultProguardFile("proguard-android-optimize.txt"),
                "proguard-rules.pro"
            )
            if (hasKeystoreProperties) {
                signingConfig = signingConfigs.getByName("release")
            }
        }
    }

    compileOptions {
        sourceCompatibility = JavaVersion.VERSION_17
        targetCompatibility = JavaVersion.VERSION_17
    }


    buildFeatures {
        viewBinding = true
        buildConfig = true
    }

    testOptions {
        unitTests.isReturnDefaultValues = true
    }

    lint {
        // Pre-existing UI lint debt (unrelated to release signing) — baseline it
        // rather than fix it here so `./gradlew build` isn't blocked by it, while
        // still failing on any *new* lint errors this or future work introduces.
        baseline = file("lint-baseline.xml")
    }
}

kotlin {
    compilerOptions {
        jvmTarget.set(JvmTarget.JVM_17)
    }
}

dependencies {
    // Firebase AI Logic (hybrid: on-device Gemini Nano first, cloud fallback) + App Check.
    // Versions checked against firebase.google.com docs on 2026-11-23.
    implementation(platform("com.google.firebase:firebase-bom:35.2.0"))
    implementation("com.google.firebase:firebase-ai")
    // On-device SDK is not in the BoM yet (beta).
    implementation("com.google.firebase:firebase-ai-ondevice:16.0.0-beta08")
    implementation("com.google.firebase:firebase-appcheck-debug")
    // Caregiver feed: anonymous auth + Firestore (BoM-managed)
    implementation("com.google.firebase:firebase-auth")
    implementation("com.google.firebase:firebase-firestore")

    // AndroidX core
    // CameraX for "Read this to me" (photo kept in memory only)
    implementation("androidx.camera:camera-camera2:1.4.2")
    implementation("androidx.camera:camera-lifecycle:1.4.2")
    implementation("androidx.camera:camera-view:1.4.2")
    implementation("com.google.guava:guava:33.3.1-android") // ListenableFuture for ProcessCameraProvider

    implementation("androidx.core:core-ktx:1.12.0")
    implementation("androidx.appcompat:appcompat:1.6.1")
    implementation("com.google.android.material:material:1.11.0")
    implementation("androidx.constraintlayout:constraintlayout:2.1.4")
    implementation("androidx.cardview:cardview:1.0.0")
    implementation("androidx.lifecycle:lifecycle-runtime-ktx:2.7.0")
    implementation("androidx.viewpager2:viewpager2:1.0.0")
    implementation("androidx.recyclerview:recyclerview:1.3.2")
    implementation("androidx.fragment:fragment-ktx:1.6.2")

    // ML Kit on-device text recognition (OCR fallback - Layer 2)
    implementation("com.google.android.gms:play-services-mlkit-text-recognition:19.0.0")
    // Hindi (Devanagari) OCR. There is no ML Kit recognizer for Gurmukhi (Punjabi).
    implementation("com.google.android.gms:play-services-mlkit-text-recognition-devanagari:16.0.1")

    // Kotlin Coroutines
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-android:1.7.3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-core:1.7.3")
    implementation("org.jetbrains.kotlinx:kotlinx-coroutines-play-services:1.7.3")

    // Unit + instrumentation testing
    testImplementation("junit:junit:4.13.2")
    // Real org.json impl for JVM unit tests — the Android stub jar's JSONObject
    // throws on construction ("not mocked"), which PlanParser's catch-all would
    // otherwise silently swallow into a false-passing null result.
    testImplementation("org.json:json:20231013")
    // For mocking AccessibilityNodeInfo in the ElementFinder lookahead/partial-
    // match JVM tests (mirrors ElementFinderTest's existing androidTest usage;
    // Mockito 5's inline mock maker handles final Android framework classes
    // fine without needing the instrumented runtime).
    testImplementation("org.mockito:mockito-core:5.5.0")
    androidTestImplementation("androidx.test.ext:junit:1.1.5")
    androidTestImplementation("androidx.test:runner:1.5.2")
    androidTestImplementation("androidx.test:core:1.5.0")
    androidTestImplementation("org.mockito:mockito-core:5.5.0")
    androidTestImplementation("org.mockito:mockito-android:5.5.0")
}
