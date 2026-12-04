package com.quazcode.quazhome.tv.service

import android.content.Context
import android.media.AudioAttributes
import android.media.MediaPlayer
import android.util.Base64
import android.util.Log
import java.io.File
import java.io.FileOutputStream

object TvAudioPlayer {

    private const val TAG = "TvAudioPlayer"
    private var mediaPlayer: MediaPlayer? = null
    private val lock = Any()

    /**
     * Plays Base64-encoded MP3 audio directly on Xiaomi TV speakers,
     * mixing cleanly over HDMI / game audio.
     */
    fun playBase64Mp3(context: Context, audioB64: String, interrupt: Boolean = true) {
        synchronized(lock) {
            try {
                val bytes = Base64.decode(audioB64, Base64.DEFAULT)
                if (bytes.isEmpty()) return

                if (interrupt) {
                    stopLocked()
                } else if (mediaPlayer?.isPlaying == true) {
                    return
                }

                val tempFile = File(context.cacheDir, "qh_tts_${System.currentTimeMillis()}.mp3")
                FileOutputStream(tempFile).use { it.write(bytes) }

                val player = MediaPlayer().apply {
                    setAudioAttributes(
                        AudioAttributes.Builder()
                            .setUsage(AudioAttributes.USAGE_ASSISTANCE_SONIFICATION)
                            .setContentType(AudioAttributes.CONTENT_TYPE_SPEECH)
                            .build()
                    )
                    setDataSource(tempFile.absolutePath)
                    setVolume(1.0f, 1.0f)
                    setOnCompletionListener { mp ->
                        synchronized(lock) {
                            try {
                                mp.release()
                            } catch (_: Exception) {}
                            if (mediaPlayer === mp) {
                                mediaPlayer = null
                            }
                            try {
                                tempFile.delete()
                            } catch (_: Exception) {}
                        }
                    }
                    setOnErrorListener { mp, what, extra ->
                        Log.e(TAG, "MediaPlayer error: what=$what extra=$extra")
                        synchronized(lock) {
                            try {
                                mp.release()
                            } catch (_: Exception) {}
                            if (mediaPlayer === mp) {
                                mediaPlayer = null
                            }
                            try {
                                tempFile.delete()
                            } catch (_: Exception) {}
                        }
                        true
                    }
                    prepare()
                    start()
                }
                mediaPlayer = player
                Log.d(TAG, "🔊 Playing TV dubbing audio (${bytes.size} bytes)")
            } catch (e: Exception) {
                Log.e(TAG, "Failed to play Base64 MP3 on TV: ${e.message}", e)
            }
        }
    }

    private fun stopLocked() {
        try {
            mediaPlayer?.let { mp ->
                if (mp.isPlaying) {
                    mp.stop()
                }
                mp.release()
            }
        } catch (_: Exception) {}
        mediaPlayer = null
    }

    fun stop() {
        synchronized(lock) {
            stopLocked()
        }
    }
}
