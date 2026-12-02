package com.quazcode.quazhome.tv.overlay

import android.accessibilityservice.AccessibilityService
import android.animation.ValueAnimator
import android.content.Context
import android.graphics.PixelFormat
import android.os.Build
import android.os.Handler
import android.os.Looper
import android.provider.Settings
import android.util.Log
import android.view.Gravity
import android.view.LayoutInflater
import android.view.View
import android.view.WindowManager
import android.view.animation.DecelerateInterpolator
import android.widget.TextView
import com.quazcode.quazhome.tv.R

object SubtitleOverlayManager {

    private const val TAG = "SubtitleOverlayManager"
    private const val DEFAULT_DURATION_MS = 4000L
    private const val DEFAULT_BOTTOM_MARGIN_DP = 0

    private var windowManager: WindowManager? = null

    class OverlaySlot(
        val slotId: String,
        var view: View? = null,
        var isShowing: Boolean = false,
        var currentBottomMargin: Int = -1,
        var currentMarginRight: Int = -1,
        var currentPosition: String = "",
        var hideRunnable: Runnable? = null,
        var yAnimator: ValueAnimator? = null
    )

    private val slots = mutableMapOf<String, OverlaySlot>()
    private val mainHandler = Handler(Looper.getMainLooper())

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
        fontSizeSp: Float = 0f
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

                if (slot.view == null) {
                    val inflater = LayoutInflater.from(context)
                    val inflatedView = inflater.inflate(R.layout.layout_subtitle_overlay, null)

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
                        y = targetY
                    }

                    slot.currentBottomMargin = bottomMarginDp
                    slot.currentMarginRight = marginRightDp
                    slot.currentPosition = position
                    slot.view = inflatedView
                    inflatedView.alpha = 0f
                    inflatedView.translationY = 18f * density
                    windowManager?.addView(inflatedView, params)
                    slot.isShowing = true
                } else if (slot.currentBottomMargin != bottomMarginDp || slot.currentMarginRight != marginRightDp || slot.currentPosition != position) {
                    // Smoothly animate position glide when pushed up/repositioned
                    val existingView = slot.view
                    val params = existingView?.layoutParams as? WindowManager.LayoutParams
                    if (params != null && existingView != null) {
                        if (position == "bottom_right") {
                            params.gravity = Gravity.BOTTOM or Gravity.END
                            params.x = targetX
                        } else {
                            params.gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
                            params.x = 0
                        }
                        val startY = params.y
                        slot.yAnimator?.cancel()
                        if (startY != targetY) {
                            slot.yAnimator = ValueAnimator.ofInt(startY, targetY).apply {
                                duration = 280L
                                interpolator = DecelerateInterpolator()
                                addUpdateListener { anim ->
                                    if (existingView.isAttachedToWindow) {
                                        params.y = anim.animatedValue as Int
                                        try {
                                            windowManager?.updateViewLayout(existingView, params)
                                        } catch (_: Exception) {}
                                    }
                                }
                                start()
                            }
                        } else {
                            windowManager?.updateViewLayout(existingView, params)
                        }
                        slot.currentBottomMargin = bottomMarginDp
                        slot.currentMarginRight = marginRightDp
                        slot.currentPosition = position
                    }
                }

                // Update text content
                val view = slot.view ?: return@post
                val tvAr = view.findViewById<TextView>(R.id.tvSubtitleAr)
                val tvEn = view.findViewById<TextView>(R.id.tvSubtitleEn)
                val tvTag = view.findViewById<TextView>(R.id.tvSubtitleTag)
                val layoutHeader = view.findViewById<View>(R.id.layoutSubHeader)

                tvAr.text = textAr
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

                // Subtle visual hierarchy: pushed-up older card is slightly softer so eyes track the new line effortlessly
                val targetAlpha = if ((slotId.startsWith("dlg") && bottomMarginDp > 0) ||
                    (slotId.startsWith("phone") && bottomMarginDp > 140)) 0.80f else 1.0f

                // Animate smoothly in
                view.animate()
                    .alpha(targetAlpha)
                    .translationY(0f)
                    .setDuration(240L)
                    .setInterpolator(DecelerateInterpolator())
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
                if (slotId == "all") {
                    slots.keys.toList().forEach { dismiss(it) }
                    return@post
                }
                val slot = slots[slotId] ?: return@post
                val view = slot.view ?: return@post

                if (slot.hideRunnable != null) {
                    mainHandler.removeCallbacks(slot.hideRunnable!!)
                    slot.hideRunnable = null
                }
                slot.yAnimator?.cancel()
                slot.yAnimator = null

                view.animate()
                    .alpha(0f)
                    .translationY(15f)
                    .setDuration(150)
                    .withEndAction {
                        try {
                            if (view.isAttachedToWindow) {
                                windowManager?.removeView(view)
                            }
                        } catch (e: Exception) {
                            Log.e(TAG, "Error removing slot $slotId view: ${e.message}")
                        }
                        slot.view = null
                        slot.isShowing = false
                    }
                    .start()
            } catch (e: Exception) {
                Log.e(TAG, "Error dismissing overlay slot $slotId: ${e.message}")
            }
        }
    }
}
