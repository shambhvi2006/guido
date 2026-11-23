// Top-level build file where you can add configuration options common to all sub-projects/modules.
plugins {
    id("com.android.application") version "8.9.1" apply false
    id("org.jetbrains.kotlin.android") version "2.4.0" apply false
    // Applied by :app only when app/google-services.json exists.
    id("com.google.gms.google-services") version "4.4.2" apply false
}
