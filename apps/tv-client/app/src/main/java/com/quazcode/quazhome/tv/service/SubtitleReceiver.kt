package com.quazcode.quazhome.tv.service

import android.content.BroadcastReceiver
import android.content.Context
import android.content.Intent
import android.util.Log
import com.quazcode.quazhome.tv.overlay.SubtitleOverlayManager

class SubtitleReceiver : BroadcastReceiver() {

    companion object {
        const val ACTION_SHOW_SUBTITLE = "com.quazcode.quazhome.tv.ACTION_SHOW_SUBTITLE"
        const val EXTRA_TEXT_AR = "text_ar"
        const val EXTRA_TEXT_EN = "text_en"
        const val EXTRA_DURATION_MS = "duration_ms"
        const val EXTRA_TAG = "tag"
    }

    override fun onReceive(context: Context?, intent: Intent?) {
        if (context == null || intent == null) return
        if (intent.action == ACTION_SHOW_SUBTITLE) {
            val textAr = intent.getStringExtra(EXTRA_TEXT_AR) ?: return
            val textEn = intent.getStringExtra(EXTRA_TEXT_EN)
            val duration = intent.getLongExtra(EXTRA_DURATION_MS, 4000L)
            val tag = intent.getStringExtra(EXTRA_TAG) ?: "🎮 GTA VI • ترجمة فورية"

            Log.i("SubtitleReceiver", "Received subtitle broadcast: $textAr")
            SubtitleKeepAliveService.start(context)
            SubtitleOverlayManager.show(context, textAr, textEn, duration, tag)
        }
    }
}
