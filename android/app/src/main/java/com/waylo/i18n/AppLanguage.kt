package com.waylo.i18n

import android.content.Context
import java.util.Locale

/** The three languages Waylo Hybrid speaks. Saved in SharedPreferences. */
enum class AppLanguage(val tag: String, val englishName: String, val nativeName: String) {
    EN("en-IN", "English", "English"),
    HI("hi-IN", "Hindi", "हिंदी"),
    PA("pa-IN", "Punjabi", "ਪੰਜਾਬੀ");

    val locale: Locale get() = Locale.forLanguageTag(tag)

    companion object {
        private const val PREFS = "waylo_language"
        private const val KEY = "app_language"

        fun fromTag(tag: String?): AppLanguage = entries.firstOrNull { it.tag == tag || it.name == tag } ?: EN

        /** The saved language, or English if the user hasn't picked one yet. */
        fun current(context: Context): AppLanguage =
            fromTag(context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).getString(KEY, null))

        fun hasChosen(context: Context): Boolean =
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).contains(KEY)

        fun save(context: Context, language: AppLanguage) {
            context.getSharedPreferences(PREFS, Context.MODE_PRIVATE).edit().putString(KEY, language.tag).apply()
        }
    }
}
