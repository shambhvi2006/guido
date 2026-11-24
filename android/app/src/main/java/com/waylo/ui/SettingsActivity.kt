package com.waylo.ui

import android.content.Context
import android.content.Intent
import android.os.Bundle
import android.util.TypedValue
import android.widget.FrameLayout
import android.widget.LinearLayout
import android.widget.ScrollView
import androidx.appcompat.app.AppCompatActivity
import androidx.appcompat.widget.SwitchCompat
import androidx.core.content.ContextCompat
import androidx.lifecycle.lifecycleScope
import kotlinx.coroutines.launch
import com.waylo.R
import com.waylo.guidance.Familiarity

/** Guido's settings: big switches and buttons, one per line. */
class SettingsActivity : AppCompatActivity() {

    companion object {
        fun open(context: Context) = context.startActivity(Intent(context, SettingsActivity::class.java))
    }

    lateinit var column: LinearLayout
        private set

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = GuidoUi.dp(this, 24)
        column = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
        }
        column.addView(GuidoUi.text(this, getString(R.string.settings_title), 30f, bold = true))

        // Learns to let go
        column.addView(switchRow(getString(R.string.settings_letgo), Familiarity.isEnabled(this)) {
            Familiarity.setEnabled(this, it)
        })
        column.addView(GuidoUi.text(this, getString(R.string.settings_letgo_desc), 20f))

        addMoreSettings()

        column.addView(GuidoUi.button(this, getString(R.string.close), R.color.navy_elevated) { finish() })
        setContentView(ScrollView(this).apply {
            setBackgroundColor(ContextCompat.getColor(context, R.color.navy))
            addView(column, FrameLayout.LayoutParams(FrameLayout.LayoutParams.MATCH_PARENT, FrameLayout.LayoutParams.WRAP_CONTENT))
        })
    }

    /** Further sections (speech speed, family) are added here. */
    private fun addMoreSettings() {
        column.addView(switchRow(getString(R.string.settings_sound), com.waylo.voice.Speaker.isSoundOn(this)) {
            com.waylo.voice.Speaker.setSoundOn(this, it)
        })
        column.addView(GuidoUi.text(this, getString(R.string.settings_sound_desc), 20f))
        column.addView(switchRow(getString(R.string.settings_slow_speech), com.waylo.voice.Speaker.isSlow(this)) {
            com.waylo.voice.Speaker.setSlow(this, it)
            com.waylo.service.WayloGuidanceService.instance?.speaker?.speak(getString(R.string.settings_slow_sample))
        })
        addFamilySection()
        column.addView(GuidoUi.button(this, "🩺 Diagnostics", R.color.navy_elevated) {
            startActivity(Intent(this, DiagnosticsActivity::class.java))
        }.apply { (layoutParams as LinearLayout.LayoutParams).topMargin = GuidoUi.dp(context, 24) })
    }

    /** "Connect a family member": a 6-digit code for the family dashboard. */
    private fun addFamilySection() {
        val info = GuidoUi.text(this, if (com.waylo.family.FamilyLink.isLinked(this)) getString(R.string.family_linked) else "", 22f)
        val connect = GuidoUi.button(this, getString(R.string.family_connect)) { btn ->
            btn.isEnabled = false
            info.text = getString(R.string.family_working)
            lifecycleScope.launch {
                val code = com.waylo.family.FamilyLink.createPairCode(this@SettingsActivity)
                btn.isEnabled = true
                info.text = if (code != null) {
                    getString(R.string.family_code, code.chunked(3).joinToString(" "))
                } else getString(R.string.family_failed)
                info.setTextSize(TypedValue.COMPLEX_UNIT_SP, if (code != null) 26f else 22f)
            }
        }
        val disconnect = GuidoUi.button(this, getString(R.string.family_disconnect), R.color.navy_elevated) {
            com.waylo.family.FamilyLink.unlink(this)
            info.text = ""
        }
        column.addView(connect.apply { (layoutParams as LinearLayout.LayoutParams).topMargin = GuidoUi.dp(context, 24) })
        column.addView(info)
        column.addView(disconnect)
    }

    fun switchRow(label: String, checked: Boolean, onChange: (Boolean) -> Unit) = SwitchCompat(this).apply {
        text = label
        isChecked = checked
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
        setTextColor(ContextCompat.getColor(context, R.color.white))
        minHeight = GuidoUi.dp(context, 72)
        setOnCheckedChangeListener { _, v -> onChange(v) }
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
            .apply { topMargin = GuidoUi.dp(context, 16) }
    }
}
