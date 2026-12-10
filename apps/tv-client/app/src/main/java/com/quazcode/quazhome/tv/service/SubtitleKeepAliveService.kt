package com.quazcode.quazhome.tv.service

import android.app.NotificationChannel
import android.app.NotificationManager
import android.app.Service
import android.content.Context
import android.content.Intent
import android.content.pm.ServiceInfo
import android.os.Build
import android.os.IBinder
import android.util.Log
import androidx.core.app.NotificationCompat
import androidx.core.app.ServiceCompat
import androidx.core.content.ContextCompat
import com.quazcode.quazhome.tv.R

class SubtitleKeepAliveService : Service() {

    companion object {
        private const val TAG = "SubtitleKeepAliveSvc"
        private const val CHANNEL_ID = "quazhome_subtitle_keepalive"
        private const val NOTIFICATION_ID = 8765

        fun start(context: Context) {
            val appCtx = context.applicationContext
            val intent = Intent(appCtx, SubtitleKeepAliveService::class.java)
            try {
                ContextCompat.startForegroundService(appCtx, intent)
            } catch (e: Exception) {
                Log.w(TAG, "Unable to start foreground keep-alive service from current state: ${e.message}")
            }
        }
    }

    override fun onCreate() {
        super.onCreate()
        startForegroundCompat()
        LocalSubtitleServer.start(applicationContext)
    }

    override fun onStartCommand(intent: Intent?, flags: Int, startId: Int): Int {
        startForegroundCompat()
        LocalSubtitleServer.start(applicationContext)
        return START_STICKY
    }

    override fun onBind(intent: Intent?): IBinder? = null

    private fun startForegroundCompat() {
        if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.O) {
            val nm = getSystemService(NotificationManager::class.java)
            if (nm != null && nm.getNotificationChannel(CHANNEL_ID) == null) {
                val channel = NotificationChannel(
                    CHANNEL_ID,
                    "QuazHome Live Subtitles",
                    NotificationManager.IMPORTANCE_MIN
                ).apply {
                    description = "Keeps local HTTP game subtitle server active during HDMI gameplay"
                    setShowBadge(false)
                    setSound(null, null)
                }
                nm.createNotificationChannel(channel)
            }
        }

        val notification = NotificationCompat.Builder(this, CHANNEL_ID)
            .setSmallIcon(R.mipmap.ic_launcher)
            .setContentTitle("QuazHome Live Subtitles")
            .setContentText("Active on port 8765")
            .setOngoing(true)
            .setSilent(true)
            .setPriority(NotificationCompat.PRIORITY_MIN)
            .build()

        val fgsType = if (Build.VERSION.SDK_INT >= Build.VERSION_CODES.UPSIDE_DOWN_CAKE) {
            ServiceInfo.FOREGROUND_SERVICE_TYPE_SPECIAL_USE
        } else {
            0
        }
        ServiceCompat.startForeground(this, NOTIFICATION_ID, notification, fgsType)
    }
}
