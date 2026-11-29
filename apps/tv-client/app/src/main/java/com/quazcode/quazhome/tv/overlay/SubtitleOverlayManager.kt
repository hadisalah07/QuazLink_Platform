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

    private var windowManager: WindowManager? = null
    private var subtitleView: View? = null
    private var isShowing = false

    private val mainHandler = Handler(Looper.getMainLooper())
    private val hideRunnable = Runnable {
        dismiss()
    }

    fun isShowing(): Boolean = isShowing

    /**
     * Show or update live game subtitle overlay on TV.
     * Can be invoked from AccessibilityService, Background Service, or Activity.
     */
    fun show(
        context: Context,
        textAr: String,
        textEn: String? = null,
        durationMs: Long = DEFAULT_DURATION_MS,
        tag: String? = "🎮 GTA VI • ترجمة فورية"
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

                    val density = context.resources.displayMetrics.density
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
                        y = (36 * density).toInt() // Margin from bottom edge
                    }

                    subtitleView?.alpha = 0f
                    windowManager?.addView(subtitleView, params)
                    isShowing = true
                }

                // Update text content
                val view = subtitleView ?: return@post
                val tvAr = view.findViewById<TextView>(R.id.tvSubtitleAr)
                val tvEn = view.findViewById<TextView>(R.id.tvSubtitleEn)
                val tvTag = view.findViewById<TextView>(R.id.tvSubtitleTag)

                tvAr.text = textAr

                if (!textEn.isNullOrEmpty()) {
                    tvEn.visibility = View.VISIBLE
                    tvEn.text = textEn
                } else {
                    tvEn.visibility = View.GONE
                }

                if (!tag.isNullOrEmpty()) {
                    tvTag.visibility = View.VISIBLE
                    tvTag.text = tag
                } else {
                    tvTag.visibility = View.GONE
                }

                // Animate smoothly in
                view.animate()
                    .alpha(1f)
                    .translationY(0f)
                    .setDuration(150)
                    .start()

                // Reset auto-hide timer
                mainHandler.removeCallbacks(hideRunnable)
                mainHandler.postDelayed(hideRunnable, durationMs)

                Log.d(TAG, "📺 Displaying subtitle: [AR: $textAr] | [EN: $textEn]")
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
                    .translationY(20f)
                    .setDuration(200)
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
