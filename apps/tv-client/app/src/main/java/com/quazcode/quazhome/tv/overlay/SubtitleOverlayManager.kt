package com.quazcode.quazhome.tv.overlay

import android.accessibilityservice.AccessibilityService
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
import android.widget.TextView
import com.quazcode.quazhome.tv.R

object SubtitleOverlayManager {

    private const val TAG = "SubtitleOverlayManager"
    private const val DEFAULT_DURATION_MS = 4000L
    private const val DEFAULT_BOTTOM_MARGIN_DP = 85

    private var windowManager: WindowManager? = null
    private var subtitleView: View? = null
    private var isShowing = false
    private var currentBottomMarginDp = DEFAULT_BOTTOM_MARGIN_DP

    private val mainHandler = Handler(Looper.getMainLooper())
    private val hideRunnable = Runnable {
        dismiss()
    }

    fun isShowing(): Boolean = isShowing

    /**
     * Show or update live game subtitle overlay on TV.
     * Floats directly above the game's native subtitle (default 85dp above bottom edge).
     */
    fun show(
        context: Context,
        textAr: String,
        textEn: String? = null,
        durationMs: Long = DEFAULT_DURATION_MS,
        tag: String? = null,
        bottomMarginDp: Int = DEFAULT_BOTTOM_MARGIN_DP,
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

                if (subtitleView == null) {
                    val inflater = LayoutInflater.from(context)
                    subtitleView = inflater.inflate(R.layout.layout_subtitle_overlay, null)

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
                        gravity = Gravity.BOTTOM or Gravity.CENTER_HORIZONTAL
                        y = targetY
                    }

                    currentBottomMarginDp = bottomMarginDp
                    subtitleView?.alpha = 0f
                    windowManager?.addView(subtitleView, params)
                    isShowing = true
                } else if (currentBottomMarginDp != bottomMarginDp) {
                    // Update position if bottom margin changed
                    val params = subtitleView?.layoutParams as? WindowManager.LayoutParams
                    if (params != null) {
                        params.y = targetY
                        windowManager?.updateViewLayout(subtitleView, params)
                        currentBottomMarginDp = bottomMarginDp
                    }
                }

                // Update text content
                val view = subtitleView ?: return@post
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

                // Animate smoothly in
                view.animate()
                    .alpha(1f)
                    .translationY(0f)
                    .setDuration(120)
                    .start()

                // Reset auto-hide timer
                mainHandler.removeCallbacks(hideRunnable)
                mainHandler.postDelayed(hideRunnable, durationMs)

                Log.d(TAG, "📺 Displaying game subtitle: [AR: $textAr]")
            } catch (e: Throwable) {
                Log.e(TAG, "Error displaying subtitle overlay: ${e.message}", e)
            }
        }
    }

    fun dismiss() {
        mainHandler.post {
            try {
                mainHandler.removeCallbacks(hideRunnable)
                val view = subtitleView ?: return@post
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
                            Log.e(TAG, "Error removing subtitle view: ${e.message}")
                        }
                        subtitleView = null
                        isShowing = false
                    }
                    .start()
            } catch (e: Exception) {
                Log.e(TAG, "Error dismissing subtitle overlay: ${e.message}")
            }
        }
    }
}
