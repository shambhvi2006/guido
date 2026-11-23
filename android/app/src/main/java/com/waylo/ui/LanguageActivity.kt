package com.waylo.ui

import android.content.Intent
import android.os.Bundle
import android.util.TypedValue
import android.view.Gravity
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.app.AppCompatDelegate
import androidx.core.content.ContextCompat
import androidx.core.os.LocaleListCompat
import com.waylo.R
import com.waylo.i18n.AppLanguage

/**
 * First onboarding screen: three very large buttons — English / हिंदी / ਪੰਜਾਬੀ.
 * Saves the choice, switches the app's UI locale, then continues onboarding.
 */
class LanguageActivity : AppCompatActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = dp(24)
        val root = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            gravity = Gravity.CENTER
            setPadding(pad, pad, pad, pad)
            setBackgroundColor(ContextCompat.getColor(context, R.color.navy))
        }
        root.addView(TextView(this).apply {
            // Shown in all three languages: the user can't read the app's language yet.
            text = "Choose your language\nअपनी भाषा चुनें\nਆਪਣੀ ਭਾਸ਼ਾ ਚੁਣੋ"
            setTextColor(ContextCompat.getColor(context, R.color.white))
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 26f)
            gravity = Gravity.CENTER
            setPadding(0, 0, 0, dp(32))
        })
        for (lang in AppLanguage.entries) {
            root.addView(Button(this).apply {
                text = lang.nativeName
                setTextSize(TypedValue.COMPLEX_UNIT_SP, 32f)
                setTextColor(ContextCompat.getColor(context, R.color.white))
                backgroundTintList = ContextCompat.getColorStateList(context, R.color.coral)
                contentDescription = lang.englishName
                setOnClickListener { choose(lang) }
            }, LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, dp(96)).apply {
                bottomMargin = dp(20)
            })
        }
        setContentView(root)
    }

    private fun choose(lang: AppLanguage) {
        AppLanguage.save(this, lang)
        com.waylo.ocr.OcrAnalyzer.language = lang
        // App UI strings follow the choice (values-hi / values-pa).
        AppCompatDelegate.setApplicationLocales(LocaleListCompat.forLanguageTags(lang.tag))
        startActivity(Intent(this, OnboardingActivity::class.java))
        finish()
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
}
