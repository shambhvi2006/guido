package com.waylo.ui

import android.content.Context
import android.graphics.Typeface
import android.util.TypedValue
import android.view.View
import android.widget.Button
import android.widget.LinearLayout
import android.widget.TextView
import androidx.core.content.ContextCompat
import com.waylo.R

/**
 * Shared building blocks for Guido's own screens, so every screen keeps the
 * same accessibility floor: text >= 20sp, touch targets >= 64dp.
 */
object GuidoUi {
    const val MIN_TEXT_SP = 20f
    const val MIN_TOUCH_DP = 64

    fun dp(context: Context, v: Int): Int = (v * context.resources.displayMetrics.density).toInt()

    fun text(context: Context, value: CharSequence, sp: Float = 22f, bold: Boolean = false): TextView =
        TextView(context).apply {
            text = value
            setTextSize(TypedValue.COMPLEX_UNIT_SP, maxOf(sp, MIN_TEXT_SP))
            setTextColor(ContextCompat.getColor(context, R.color.white))
            if (bold) setTypeface(typeface, Typeface.BOLD)
            setPadding(0, dp(context, 8), 0, dp(context, 8))
        }

    fun button(context: Context, value: CharSequence, colorRes: Int = R.color.coral, onClick: (View) -> Unit): Button =
        Button(context).apply {
            text = value
            isAllCaps = false
            setTextSize(TypedValue.COMPLEX_UNIT_SP, 22f)
            setTextColor(ContextCompat.getColor(context, if (colorRes == R.color.coral || colorRes == R.color.guido_accent) R.color.guido_on_accent else R.color.white))
            backgroundTintList = ContextCompat.getColorStateList(context, colorRes)
            minHeight = dp(context, 72)
            minimumHeight = dp(context, 72)
            setOnClickListener(onClick)
            layoutParams = LinearLayout.LayoutParams(
                LinearLayout.LayoutParams.MATCH_PARENT, LinearLayout.LayoutParams.WRAP_CONTENT
            ).apply { bottomMargin = dp(context, 12) }
        }
}
