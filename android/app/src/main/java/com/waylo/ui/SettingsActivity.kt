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
    private fun addMoreSettings() {}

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
