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
                serverSocket = ServerSocket(PORT)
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
                        val bottomMargin = json.optInt("bottom_margin", 85)
                        val fontSize = json.optDouble("font_size", 0.0).toFloat()

                        if (textAr.isNotEmpty()) {
                            SubtitleOverlayManager.show(
                                context,
                                textAr,
                                textEn.ifEmpty { null },
                                duration,
                                tag.ifEmpty { null },
                                bottomMargin,
                                fontSize
                            )
                        }

                        val response = "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n{\"status\":\"ok\"}"
                        out.write(response.toByteArray())
                    } catch (e: Exception) {
                        val errResponse = "HTTP/1.1 400 Bad Request\r\nConnection: close\r\n\r\n{\"error\":\"invalid json\"}"
                        out.write(errResponse.toByteArray())
                    }
                } else if (requestLine.startsWith("GET /ping")) {
                    val response = "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nConnection: close\r\n\r\n{\"status\":\"online\",\"service\":\"QuazHome Subtitles\"}"
                    out.write(response.toByteArray())
                } else {
                    val notFound = "HTTP/1.1 404 Not Found\r\nConnection: close\r\n\r\n"
                    out.write(notFound.toByteArray())
                }

                out.flush()
                socket.close()
            } catch (e: Exception) {
                Log.e(TAG, "Error handling client connection: ${e.message}")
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
