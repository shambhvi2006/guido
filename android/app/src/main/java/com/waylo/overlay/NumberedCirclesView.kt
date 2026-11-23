package com.waylo.overlay

import android.content.Context
import android.graphics.Bitmap
import android.graphics.Canvas
import android.graphics.Color
import android.graphics.Paint
import android.view.View

/**
 * Full-screen, non-touchable overlay that draws numbered red circles (1, 2,
 * 3…) on look-alike candidates for "Which one?". Taps pass straight through
 * to the app underneath; the accessibility service sees which one was tapped.
 */
class NumberedCirclesView(context: Context, private val points: List<Pair<Int, Int>>) : View(context) {

    private val density = context.resources.displayMetrics.density

    override fun onDraw(canvas: Canvas) {
        super.onDraw(canvas)
        drawCircles(canvas, points, density)
    }

    companion object {
        private val fill = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.parseColor("#E53935"); style = Paint.Style.FILL }
        private val ring = Paint(Paint.ANTI_ALIAS_FLAG).apply { color = Color.WHITE; style = Paint.Style.STROKE }
        private val text = Paint(Paint.ANTI_ALIAS_FLAG).apply {
            color = Color.WHITE; textAlign = Paint.Align.CENTER; isFakeBoldText = true
        }

        /** Shared by the overlay and [stamp] so the AI sees exactly what the user sees. */
        fun drawCircles(canvas: Canvas, points: List<Pair<Int, Int>>, density: Float) {
            val r = 22 * density
            ring.strokeWidth = 4 * density
            text.textSize = 26 * density
            points.forEachIndexed { i, (x, y) ->
                canvas.drawCircle(x.toFloat(), y.toFloat(), r, fill)
                canvas.drawCircle(x.toFloat(), y.toFloat(), r, ring)
                canvas.drawText("${i + 1}", x.toFloat(), y - (text.descent() + text.ascent()) / 2, text)
            }
        }

        /**
         * Copy of [screenshot] with the numbered circles drawn on it, for
         * AiRouter.pickNumber. [screenW] is the real screen width the points
         * are in; the screenshot may be scaled.
         */
        fun stamp(screenshot: Bitmap, points: List<Pair<Int, Int>>, screenW: Int, density: Float): Bitmap {
            val out = screenshot.copy(Bitmap.Config.ARGB_8888, true)
            val scale = out.width.toFloat() / screenW.coerceAtLeast(1)
            val scaled = points.map { (x, y) -> Pair((x * scale).toInt(), (y * scale).toInt()) }
            drawCircles(Canvas(out), scaled, density * scale)
            return out
        }
    }
}
