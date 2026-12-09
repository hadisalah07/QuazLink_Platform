package com.quazcode.quazhome.tv.overlay

import android.accessibilityservice.AccessibilityService
import android.animation.ValueAnimator
import android.content.Context
import android.graphics.Color
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.text.Spannable
import android.text.SpannableStringBuilder
import android.text.style.ForegroundColorSpan
import android.util.Log
import android.view.Gravity
import android.view.LayoutInflater
import android.view.View
import android.view.WindowManager
import android.widget.FrameLayout
import android.widget.TextView
import androidx.interpolator.view.animation.FastOutSlowInInterpolator
import com.quazcode.quazhome.tv.R

object SubtitleOverlayManager {

    private const val TAG = "SubtitleOverlayManager"
    private const val DEFAULT_DURATION_MS = 4000L
    private const val DEFAULT_BOTTOM_MARGIN_DP = 0

    private var windowManager: WindowManager? = null

    class OverlaySlot(
        val slotId: String,
        var container: FrameLayout? = null,
        var cardView: View? = null,
        var isShowing: Boolean = false,
        var isDismissing: Boolean = false,
        var currentBottomMargin: Int = -1,
        var currentMarginRight: Int = -1,
        var currentPosition: String = "",
        var hideRunnable: Runnable? = null
    )

    private val slots = mutableMapOf<String, OverlaySlot>()
    private val mainHandler = Handler(Looper.getMainLooper())
    private val smoothInterpolator = FastOutSlowInInterpolator()

    // Unified Cinema Bottom Bar state (flush at very bottom beneath English subtitles)
    private var cinemaRoot: View? = null
    private var cinemaHideRunnable: Runnable? = null
    private var cinemaDismissing: Boolean = false
    private var lastCinemaCurrentAr: String = ""
    private var lastCinemaPrevAr: String = ""

    private fun formatInlineLine(tag: String?, text: String): CharSequence {
        val cleanText = text.trim()
        val cleanTag = tag?.trim().orEmpty()
        if (cleanTag.isEmpty()) return cleanText
        val prefix = "$cleanTag: "
        val sb = SpannableStringBuilder(prefix).append(cleanText)
        sb.setSpan(
            ForegroundColorSpan(Color.parseColor("#FBBF24")),
            0,
            prefix.length,
            Spannable.SPAN_EXCLUSIVE_EXCLUSIVE
        )
        return sb
    }

    /**
     * Unified borderless Cinema Bottom Bar glued flush to the bottom edge (0dp),
     * designed to sit comfortably beneath the game's English subtitles.
     */
    fun showCinemaBar(
        context: Context,
        textAr: String,
        tag: String? = null,
        prevAr: String? = null,
        prevTag: String? = null,
        durationMs: Long = DEFAULT_DURATION_MS,
        fontSizeSp: Float = 19f,
        animDurationMs: Long = 680L
    ) {
        mainHandler.post {
            try {
                val isAccessibility = context is AccessibilityService
                if (!isAccessibility && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(context)) {
                    Log.w(TAG, "Cannot draw cinema subtitle bar: SYSTEM_ALERT_WINDOW permission missing")
                    return@post
                }
                if (windowManager == null) {
                    windowManager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
                }

                val density = context.resources.displayMetrics.density
                val isFresh = (cinemaRoot == null)

                if (cinemaRoot == null) {
                    val root = LayoutInflater.from(context).inflate(R.layout.layout_subtitle_cinema_bar, null)
                    val layoutType = if (isAccessibility) {
                        WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                    } else {
                        @Suppress("DEPRECATION")
                        WindowManager.LayoutParams.TYPE_PHONE
                    }

                    val params = WindowManager.LayoutParams(
                        WindowManager.LayoutParams.MATCH_PARENT,
                        WindowManager.LayoutParams.WRAP_CONTENT,
                        layoutType,
                        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                                WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                                WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
                        PixelFormat.TRANSLUCENT
                    ).apply {
                        gravity = Gravity.BOTTOM
                        x = 0
                        y = 0
                    }

                    root.alpha = 0f
                    windowManager?.addView(root, params)
                    cinemaRoot = root
                }

                val root = cinemaRoot ?: return@post
                cinemaDismissing = false
                root.animate().cancel()

                val tvPrev = root.findViewById<TextView>(R.id.tvCinemaPrev)
                val tvCurrent = root.findViewById<TextView>(R.id.tvCinemaCurrent)
                val dur = if (animDurationMs > 0L) animDurationMs else 680L

                if (fontSizeSp > 0f) {
                    tvCurrent.textSize = fontSizeSp
                }

                val cleanPrev = prevAr?.trim().orEmpty()
                if (cleanPrev.isNotEmpty()) {
                    tvPrev.visibility = View.VISIBLE
                    tvPrev.text = formatInlineLine(prevTag, cleanPrev)
                    if (cleanPrev != lastCinemaPrevAr) {
                        tvPrev.animate().cancel()
                        tvPrev.alpha = 0.25f
                        tvPrev.translationY = 14f * density
                        tvPrev.animate()
                            .alpha(0.82f)
                            .translationY(0f)
                            .setDuration(dur)
                            .setInterpolator(smoothInterpolator)
                            .start()
                    }
                } else {
                    tvPrev.animate().cancel()
                    tvPrev.visibility = View.GONE
                }
                lastCinemaPrevAr = cleanPrev

                val cleanCurrent = textAr.trim()
                val formattedCurrent = formatInlineLine(tag, cleanCurrent)
                tvCurrent.text = formattedCurrent
                if (isFresh || cleanCurrent != lastCinemaCurrentAr) {
                    tvCurrent.animate().cancel()
                    tvCurrent.alpha = 0.15f
                    tvCurrent.translationY = 10f * density
                    tvCurrent.animate()
                        .alpha(1f)
                        .translationY(0f)
                        .setDuration((dur * 0.8f).toLong().coerceAtLeast(320L))
                        .setInterpolator(smoothInterpolator)
                        .start()
                }
                lastCinemaCurrentAr = cleanCurrent

                if (isFresh || root.alpha < 0.99f) {
                    root.animate()
                        .alpha(1f)
                        .setDuration(420L)
                        .setInterpolator(smoothInterpolator)
                        .start()
                }

                cinemaHideRunnable?.let { mainHandler.removeCallbacks(it) }
                cinemaHideRunnable = Runnable { dismissCinemaBar() }
                mainHandler.postDelayed(cinemaHideRunnable!!, durationMs)

                Log.d(TAG, "🎬 Displaying cinema bottom bar: [AR: $cleanCurrent | Prev: $cleanPrev]")
            } catch (e: Throwable) {
                Log.e(TAG, "Error displaying cinema bar: ${e.message}", e)
            }
        }
    }

    fun dismissCinemaBar() {
        mainHandler.post {
            try {
                val root = cinemaRoot ?: return@post
                cinemaHideRunnable?.let {
                    mainHandler.removeCallbacks(it)
                    cinemaHideRunnable = null
                }
                cinemaDismissing = true
                root.animate().cancel()
                root.animate()
                    .alpha(0f)
                    .setDuration(420L)
                    .setInterpolator(smoothInterpolator)
                    .withEndAction {
                        if (!cinemaDismissing) return@withEndAction
                        try {
                            if (root.isAttachedToWindow) {
                                windowManager?.removeView(root)
                            }
                        } catch (e: Exception) {
                            Log.e(TAG, "Error removing cinema bar: ${e.message}")
                        }
                        cinemaRoot = null
                        cinemaDismissing = false
                        lastCinemaCurrentAr = ""
                        lastCinemaPrevAr = ""
                    }
                    .start()
            } catch (e: Exception) {
                Log.e(TAG, "Error dismissing cinema bar: ${e.message}")
            }
        }
    }

    fun isShowing(slotId: String = "dialogue"): Boolean = slots[slotId]?.isShowing ?: false

    /**
     * Show or update live game subtitle overlay on TV.
     * Supports multiple independent slots:
     * - "dialogue": Spoken dialogue at bottom center (margin 20dp under English subtitles)
     * - "phone": Mobile SMS / notifications at bottom right (margin 130dp up, 35dp right)
     */
    fun show(
        context: Context,
        textAr: String,
        textEn: String? = null,
        durationMs: Long = DEFAULT_DURATION_MS,
        tag: String? = null,
        bottomMarginDp: Int = DEFAULT_BOTTOM_MARGIN_DP,
        marginRightDp: Int = 30,
        position: String = "bottom_center",
        slotId: String = if (position == "bottom_right") "phone" else "dialogue",
        fontSizeSp: Float = 0f,
        animDurationMs: Long = 0L
    ) {
        mainHandler.post {
            try {
                val isAccessibility = context is AccessibilityService
                if (!isAccessibility && Build.VERSION.SDK_INT >= Build.VERSION_CODES.M && !Settings.canDrawOverlays(context)) {
                    Log.w(TAG, "Cannot draw subtitle overlay: SYSTEM_ALERT_WINDOW permission missing")
                    return@post
                }

                if (windowManager == null) {
                    windowManager = context.getSystemService(Context.WINDOW_SERVICE) as WindowManager
                }

                val density = context.resources.displayMetrics.density
                val targetY = (bottomMarginDp * density).toInt()
                val targetX = (marginRightDp * density).toInt()

                val slot = slots.getOrPut(slotId) { OverlaySlot(slotId) }
                val isNewCard = (slot.container == null || slot.cardView == null)
                val prevBottomMargin = slot.currentBottomMargin

                if (isNewCard) {
                    val inflater = LayoutInflater.from(context)
                    val card = inflater.inflate(R.layout.layout_subtitle_overlay, null)
                    val container = FrameLayout(context).apply {
                        clipChildren = false
                        clipToPadding = false
                        minimumHeight = ((if (position == "bottom_right") 380 else 260) * density).toInt()
                    }
                    val cardGravity = if (position == "bottom_right") {
                        Gravity.BOTTOM or Gravity.END
                    } else {
                        Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
                    }
                    container.addView(
                        card,
                        FrameLayout.LayoutParams(
                            FrameLayout.LayoutParams.WRAP_CONTENT,
                            FrameLayout.LayoutParams.WRAP_CONTENT,
                            cardGravity
                        )
                    )

                    val layoutType = if (isAccessibility) {
                        WindowManager.LayoutParams.TYPE_ACCESSIBILITY_OVERLAY
                    } else if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
                        WindowManager.LayoutParams.TYPE_APPLICATION_OVERLAY
                    } else {
                        @Suppress("DEPRECATION")
                        WindowManager.LayoutParams.TYPE_PHONE
                    }

                    val params = WindowManager.LayoutParams(
                        WindowManager.LayoutParams.WRAP_CONTENT,
                        WindowManager.LayoutParams.WRAP_CONTENT,
                        layoutType,
                        // NEVER steal focus or touches from the game/HDMI input!
                        WindowManager.LayoutParams.FLAG_NOT_FOCUSABLE or
                                WindowManager.LayoutParams.FLAG_NOT_TOUCHABLE or
                                WindowManager.LayoutParams.FLAG_LAYOUT_IN_SCREEN or
                                WindowManager.LayoutParams.FLAG_KEEP_SCREEN_ON,
                        PixelFormat.TRANSLUCENT
                    ).apply {
                        if (position == "bottom_right") {
                            gravity = Gravity.BOTTOM or Gravity.END
                            x = targetX
                        } else {
                            gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
                            x = 0
                        }
                        y = 0
                    }

                    slot.currentBottomMargin = bottomMarginDp
                    slot.currentMarginRight = marginRightDp
                    slot.currentPosition = position
                    slot.container = container
                    slot.cardView = card
                    slot.isDismissing = false

                    card.alpha = 0f
                    card.translationY = -targetY.toFloat() + (14f * density)
                    windowManager?.addView(container, params)
                    slot.isShowing = true
                } else {
                    slot.isDismissing = false
                    if (slot.currentMarginRight != marginRightDp || slot.currentPosition != position) {
                        val existingContainer = slot.container
                        val params = existingContainer?.layoutParams as? WindowManager.LayoutParams
                        if (params != null && existingContainer != null) {
                            if (position == "bottom_right") {
                                params.gravity = Gravity.BOTTOM or Gravity.END
                                params.x = targetX
                            } else {
                                params.gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
                                params.x = 0
                            }
                            windowManager?.updateViewLayout(existingContainer, params)
                            slot.currentMarginRight = marginRightDp
                            slot.currentPosition = position
                        }
                    }
                    slot.currentBottomMargin = bottomMarginDp
                }

                // Update text content
                val card = slot.cardView ?: return@post
                card.animate().cancel()

                val tvAr = card.findViewById<TextView>(R.id.tvSubtitleAr)
                val tvEn = card.findViewById<TextView>(R.id.tvSubtitleEn)
                val tvTag = card.findViewById<TextView>(R.id.tvSubtitleTag)
                val layoutHeader = card.findViewById<View>(R.id.layoutSubHeader)

                if (tvAr.text?.toString() != textAr) {
                    tvAr.text = textAr
                }
                if (fontSizeSp > 0f) {
                    tvAr.textSize = fontSizeSp
                }

                if (!textEn.isNullOrEmpty()) {
                    tvEn.visibility = View.VISIBLE
                    tvEn.text = textEn
                } else {
                    tvEn.visibility = View.GONE
                }

                if (!tag.isNullOrEmpty()) {
                    layoutHeader?.visibility = View.VISIBLE
                    tvTag?.text = tag
                } else {
                    layoutHeader?.visibility = View.GONE
                }

                // Keep cards opaque enough (0.95f) so underlying English subtitles never bleed through
                val targetAlpha = if ((slotId.startsWith("dlg") && bottomMarginDp > 20) ||
                    (slotId.startsWith("phone") && bottomMarginDp > 140)) 0.95f else 1.0f

                // Slow smooth glide-up when older subtitle pushes up for an incoming sentence
                val isMovingUp = !isNewCard && prevBottomMargin >= 0 && bottomMarginDp > prevBottomMargin
                val moveDurationMs = when {
                    animDurationMs > 0L -> animDurationMs
                    isMovingUp -> 720L
                    isNewCard -> 380L
                    else -> 480L
                }

                // GPU-only RenderThread animation (zero WindowManager.updateViewLayout jitter!)
                card.animate()
                    .alpha(targetAlpha)
                    .translationY(-targetY.toFloat())
                    .setDuration(moveDurationMs)
                    .setInterpolator(smoothInterpolator)
                    .start()

                // Reset auto-hide timer for this specific slot
                if (slot.hideRunnable != null) {
                    mainHandler.removeCallbacks(slot.hideRunnable!!)
                }
                slot.hideRunnable = Runnable {
                    dismiss(slotId)
                }
                mainHandler.postDelayed(slot.hideRunnable!!, durationMs)

                Log.d(TAG, "📺 Displaying overlay [$slotId]: [AR: $textAr, Pos: $position, Tag: $tag]")
            } catch (e: Throwable) {
                Log.e(TAG, "Error displaying subtitle overlay for slot $slotId: ${e.message}", e)
            }
        }
    }

    fun dismiss(slotId: String = "dialogue") {
        mainHandler.post {
            try {
                if (slotId == "cinema_bar") {
                    dismissCinemaBar()
                    return@post
                }
                if (slotId == "all") {
                    dismissCinemaBar()
                    slots.keys.toList().forEach { dismiss(it) }
                    return@post
                }
                val slot = slots[slotId] ?: return@post
                val container = slot.container ?: return@post
                val card = slot.cardView ?: return@post

                if (slot.hideRunnable != null) {
                    mainHandler.removeCallbacks(slot.hideRunnable!!)
                    slot.hideRunnable = null
                }
                slot.isDismissing = true
                card.animate().cancel()

                val density = container.resources.displayMetrics.density
                card.animate()
                    .alpha(0f)
                    .translationY(card.translationY + (10f * density))
                    .setDuration(280L)
                    .setInterpolator(smoothInterpolator)
                    .withEndAction {
                        if (!slot.isDismissing) return@withEndAction
                        try {
                            if (container.isAttachedToWindow) {
                                windowManager?.removeView(container)
                            }
                        } catch (e: Exception) {
                            Log.e(TAG, "Error removing slot $slotId view: ${e.message}")
                        }
                        slot.container = null
                        slot.cardView = null
                        slot.isShowing = false
                        slot.isDismissing = false
                    }
                    .start()
            } catch (e: Exception) {
                Log.e(TAG, "Error dismissing overlay slot $slotId: ${e.message}")
            }
        }
    }
}
