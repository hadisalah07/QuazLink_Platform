package com.quazcode.quazhome.tv.service

import android.content.Context
import android.util.Log
import com.quazcode.quazhome.tv.overlay.SubtitleOverlayManager
import kotlinx.coroutines.CoroutineScope
import kotlinx.coroutines.Dispatchers
import kotlinx.coroutines.Job
import kotlinx.coroutines.launch
import org.json.JSONObject
import java.io.BufferedReader
import java.io.InputStreamReader
import java.io.OutputStream
import java.net.InetSocketAddress
import java.net.ServerSocket
import java.net.Socket

object LocalSubtitleServer {

    private const val TAG = "LocalSubtitleServer"
    const val PORT = 8765

    private var serverSocket: ServerSocket? = null
    private var isRunning = false
    private val scope = CoroutineScope(Dispatchers.IO + Job())

    fun start(context: Context) {
        if (isRunning) return
        isRunning = true

        scope.launch {
            try {
                serverSocket = ServerSocket().apply {
                    reuseAddress = true
                    bind(InetSocketAddress(PORT))
                }
                Log.i(TAG, "🚀 Local Subtitle Server started on port $PORT")

                while (isRunning) {
                    try {
                        val clientSocket = serverSocket?.accept() ?: break
                        handleClient(context, clientSocket)
                    } catch (e: Exception) {
                        if (isRunning) {
                            Log.e(TAG, "Socket accept error: ${e.message}")
                        }
                    }
                }
            } catch (e: Exception) {
                Log.e(TAG, "Failed to start Local Subtitle Server on port $PORT: ${e.message}")
            }
        }
    }

    private fun handleClient(context: Context, socket: Socket) {
        scope.launch {
            try {
                socket.soTimeout = 4000
                val reader = BufferedReader(InputStreamReader(socket.getInputStream()))
                val out: OutputStream = socket.getOutputStream()

                // Read HTTP request line
                val requestLine = reader.readLine() ?: return@launch
                var contentLength = 0

                // Read headers
                var line: String? = reader.readLine()
                while (!line.isNullOrEmpty()) {
                    if (line.lowercase().startsWith("content-length:")) {
                        contentLength = line.substring(15).trim().toIntOrNull() ?: 0
                    }
                    line = reader.readLine()
                }

                // Read JSON body
                val bodyChars = CharArray(contentLength)
                var readTotal = 0
                while (readTotal < contentLength) {
                    val count = reader.read(bodyChars, readTotal, contentLength - readTotal)
                    if (count == -1) break
                    readTotal += count
                }
                val body = String(bodyChars)

                if (requestLine.startsWith("POST /subtitle")) {
                    try {
                        val json = JSONObject(body)
                        val textAr = json.optString("ar", "")
                        val textEn = json.optString("en", "")
                        val duration = json.optLong("duration", 4000L)
                        val tag = json.optString("tag", "")
                        val position = json.optString("position", "bottom_center")
                        val slot = json.optString("slot", if (position == "bottom_right") "phone" else "dialogue")
                        val bottomMargin = json.optInt("bottom_margin", if (position == "bottom_right") 130 else 0)
                        val marginRight = json.optInt("margin_right", 35)
                        val fontSize = json.optDouble("font_size", 0.0).toFloat()
                        val animMs = json.optLong("anim_ms", 0L)
                        val mode = json.optString("mode", "")
                        val prevAr = json.optString("prev_ar", "")
                        val prevTag = json.optString("prev_tag", "")

                        if (mode == "cinema_bar" || slot == "cinema_bar") {
                            if (textAr.trim().isNotEmpty()) {
                                SubtitleOverlayManager.showCinemaBar(
                                    context = context,
                                    textAr = textAr,
                                    tag = tag.ifEmpty { null },
                                    prevAr = prevAr.ifEmpty { null },
                                    prevTag = prevTag.ifEmpty { null },
                                    durationMs = duration,
                                    fontSizeSp = if (fontSize > 0f) fontSize else 19f,
                                    animDurationMs = if (animMs > 0L) animMs else 680L
                                )
                            } else {
                                SubtitleOverlayManager.dismiss("cinema_bar")
                            }
                        } else if (textAr.trim().isNotEmpty()) {
                            SubtitleOverlayManager.show(
                                context = context,
                                textAr = textAr,
                                textEn = textEn.ifEmpty { null },
                                durationMs = duration,
                                tag = tag.ifEmpty { null },
                                bottomMarginDp = bottomMargin,
                                marginRightDp = marginRight,
                                position = position,
                                slotId = slot,
                                fontSizeSp = fontSize,
                                animDurationMs = animMs
                            )
                        } else {
                            // Blank or empty text -> immediately dismiss slot
                            SubtitleOverlayManager.dismiss(slot)
                        }

                        val response = "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n{\"status\":\"ok\"}"
                        out.write(response.toByteArray())
                    } catch (e: Exception) {
                        val errResponse = "HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n{\"error\":\"invalid json\"}"
                        out.write(errResponse.toByteArray())
                    }
                } else if (requestLine.startsWith("POST /dismiss")) {
                    try {
                        val slot = if (body.isNotEmpty()) {
                            try { JSONObject(body).optString("slot", "dialogue") } catch (e: Exception) { "dialogue" }
                        } else "dialogue"
                        SubtitleOverlayManager.dismiss(slot)
                        val response = "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n{\"status\":\"ok\",\"dismissed\":true}"
                        out.write(response.toByteArray())
                    } catch (e: Exception) {
                        val errResponse = "HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n{\"error\":\"invalid json\"}"
                        out.write(errResponse.toByteArray())
                    }
                } else if (requestLine.startsWith("POST /speak")) {
                    try {
                        val json = JSONObject(body)
                        val audioB64 = json.optString("audio_b64", "")
                        val interrupt = json.optBoolean("interrupt", true)
                        if (audioB64.isNotEmpty()) {
                            TvAudioPlayer.playBase64Mp3(context, audioB64, interrupt)
                        }
                        val response = "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n{\"status\":\"ok\",\"spoke\":true}"
                        out.write(response.toByteArray())
                    } catch (e: Exception) {
                        val errResponse = "HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n{\"error\":\"invalid audio payload\"}"
                        out.write(errResponse.toByteArray())
                    }
                } else if (requestLine.startsWith("GET /ping")) {
                    val response = "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n{\"status\":\"online\",\"service\":\"QuazHome Subtitles\",\"speak\":true}"
                    out.write(response.toByteArray())
                } else {
                    val notFound = "HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n"
                    out.write(notFound.toByteArray())
                }

                out.flush()
            } catch (e: Exception) {
                Log.e(TAG, "Error handling client connection: ${e.message}")
            } finally {
                try {
                    socket.close()
                } catch (_: Exception) {
                }
            }
        }
    }

    fun stop() {
        isRunning = false
        try {
            serverSocket?.close()
        } catch (e: Exception) {
            // Ignore
        }
        serverSocket = null
    }
}
