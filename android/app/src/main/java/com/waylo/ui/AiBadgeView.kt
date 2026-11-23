package com.waylo.ui

import android.content.Context
import android.util.AttributeSet
import android.util.TypedValue
import android.view.View
import androidx.appcompat.widget.AppCompatTextView
import androidx.core.content.ContextCompat
import com.waylo.R
import com.waylo.ai.AiSource

/**
 * The one "where did this answer come from" badge, used on every Guido
 * screen: 🔒 On your phone / ☁️ Cloud help / ⚡ Remembered. Hidden for any
 * other source.
 */
class AiBadgeView @JvmOverloads constructor(
    context: Context,
    attrs: AttributeSet? = null
) : AppCompatTextView(context, attrs) {

    init {
        setBackgroundResource(R.drawable.badge_pill)
        setTextColor(ContextCompat.getColor(context, R.color.white))
        setTextSize(TypedValue.COMPLEX_UNIT_SP, 20f)
        val h = (16 * resources.displayMetrics.density).toInt()
        val v = (8 * resources.displayMetrics.density).toInt()
        setPadding(h, v, h, v)
        visibility = View.GONE
    }

    fun show(source: AiSource) {
        val label = labelFor(context, source)
        text = label
        visibility = if (label == null) View.GONE else View.VISIBLE
    }

    companion object {
        fun labelFor(context: Context, source: AiSource): String? = when (source) {
            AiSource.ON_DEVICE -> context.getString(R.string.help_badge_on_device)
            AiSource.CLOUD -> context.getString(R.string.help_badge_cloud)
            AiSource.CACHE -> context.getString(R.string.help_badge_remembered)
            else -> null
        }
    }
}
