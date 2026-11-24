package com.waylo.ui

import android.content.Intent
import android.net.Uri
import android.os.Bundle
import android.provider.Settings
import android.util.TypedValue
import android.widget.Button
import android.widget.LinearLayout
import android.widget.ScrollView
import android.widget.TextView
import androidx.appcompat.app.AppCompatActivity
import androidx.core.content.ContextCompat
import com.waylo.R
import com.waylo.permissions.PermissionManager

/**
 * Android 13+: a sideloaded app can't have its accessibility service turned on
 * until the user taps "Allow restricted settings" in the app's App info ⋮ menu.
 * This screen walks through it in 3 steps, in the user's language. Closes
 * itself once the service is on.
 */
class RestrictedSettingsActivity : AppCompatActivity() {

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        val pad = dp(24)
        val col = LinearLayout(this).apply {
            orientation = LinearLayout.VERTICAL
            setPadding(pad, pad, pad, pad)
        }
        col.addView(text(R.string.rs_title, 30f, bold = true))
        col.addView(text(R.string.rs_intro, 22f))
        col.addView(text(R.string.rs_step1, 24f))
        col.addView(button(R.string.rs_step1_button) {
            startActivity(Intent(Settings.ACTION_APPLICATION_DETAILS_SETTINGS, Uri.parse("package:$packageName")))
        })
        col.addView(text(R.string.rs_step2, 24f))
        col.addView(text(R.string.rs_step3, 24f))
        col.addView(button(R.string.rs_step3_button) {
            startActivity(Intent(Settings.ACTION_ACCESSIBILITY_SETTINGS))
        })
        setContentView(ScrollView(this).apply {
            setBackgroundColor(ContextCompat.getColor(context, R.color.navy))
            addView(col)
        })
    }

    override fun onResume() {
        super.onResume()
        if (PermissionManager.hasAccessibilityEnabled(this)) finish()
    }

    private fun text(res: Int, sp: Float, bold: Boolean = false) = TextView(this).apply {
        setText(res)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, sp)
        setTextColor(ContextCompat.getColor(context, R.color.white))
        if (bold) setTypeface(typeface, android.graphics.Typeface.BOLD)
        setPadding(0, dp(12), 0, dp(12))
    }

    private fun button(res: Int, onClick: () -> Unit) = Button(this).apply {
        setText(res)
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
        setTextColor(ContextCompat.getColor(context, R.color.guido_on_accent))
        backgroundTintList = ContextCompat.getColorStateList(context, R.color.coral)
        minHeight = dp(72)
        setOnClickListener { onClick() }
        layoutParams = LinearLayout.LayoutParams(LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT)
            .apply { bottomMargin = dp(16) }
    }

    private fun dp(v: Int) = (v * resources.displayMetrics.density).toInt()
}
