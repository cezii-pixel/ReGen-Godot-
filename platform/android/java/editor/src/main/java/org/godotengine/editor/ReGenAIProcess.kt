package org.godotengine.editor

import android.app.ActivityManager
import android.content.Context
import java.io.File
import java.util.concurrent.TimeUnit

/** Starts and stops ReGen's bundled, loopback-only llama.cpp server. */
object ReGenAIProcess {
    @Volatile private var process: Process? = null

    @JvmStatic
    @Synchronized
    fun start(
        context: Context,
        nativeLibraryDir: String,
        modelPath: String,
        logPath: String,
        port: Int,
        requestedContextSize: Int
    ): String {
        val current = process
        if (current != null && current.isAlive) return "OK:running"

        val executable = File(nativeLibraryDir, "libregen_llama_server.so")
        val model = File(modelPath)
        if (!executable.isFile || !executable.canExecute()) {
            return "ERROR:Bundled Android local runtime is missing or not executable."
        }
        if (!model.isFile || model.length() < 1_048_576L) {
            return "ERROR:GGUF model is missing or invalid."
        }

        val activityManager = context.getSystemService(Context.ACTIVITY_SERVICE) as? ActivityManager
            ?: return "ERROR:Could not inspect available Android memory."
        val memoryInfo = ActivityManager.MemoryInfo()
        activityManager.getMemoryInfo(memoryInfo)

        val mebibyte = 1024L * 1024L
        val reservedMemory = 768L * mebibyte
        val availableModelBudget = (memoryInfo.availMem - reservedMemory).coerceAtLeast(0L)
        val totalMemoryBudget = memoryInfo.totalMem * 3L / 5L
        val safeModelBudget = minOf(availableModelBudget, totalMemoryBudget)
        if (model.length() > safeModelBudget) {
            val safeModelMiB = safeModelBudget / mebibyte
            return "ERROR:This model is larger than the safe memory budget for this device (about ${safeModelMiB} MiB). Choose a smaller GGUF quantization or close other apps."
        }

        val availableMiB = memoryInfo.availMem / mebibyte
        val maxContextSize = when {
            availableMiB < 2048L -> 1024
            availableMiB < 4096L -> 2048
            else -> 4096
        }
        val contextSize = requestedContextSize.coerceIn(1024, maxContextSize)
        val threads = Runtime.getRuntime().availableProcessors().coerceIn(1, 4)

        val log = File(logPath)
        log.parentFile?.mkdirs()
        return try {
            val args = listOf(
                executable.absolutePath,
                "--model", model.absolutePath,
                "--host", "127.0.0.1",
                "--port", port.toString(),
                "--ctx-size", contextSize.toString(),
                "--threads", threads.toString(),
                "--threads-batch", threads.toString(),
                "--parallel", "1",
                "--alias", "local-model",
                "--no-webui"
            )
            val started = ProcessBuilder(args)
                .redirectErrorStream(true)
                .redirectOutput(log)
                .start()
            process = started
            Thread.sleep(250)
            if (!started.isAlive) {
                process = null
                val logTail = if (log.isFile) log.readText().takeLast(1200) else ""
                return "ERROR:llama-server exited during startup. ${logTail.ifBlank { "Check the selected GGUF model and Android runtime." }}"
            }
            "OK:running"
        } catch (error: Exception) {
            process = null
            "ERROR:${error.javaClass.simpleName}: ${error.message ?: "could not start local inference"}"
        }
    }

    @JvmStatic
    @Synchronized
    fun stop(): Boolean {
        val current = process ?: return true
        current.destroy()
        if (!current.waitFor(2, TimeUnit.SECONDS)) current.destroyForcibly()
        process = null
        return true
    }

    @JvmStatic
    fun isRunning(): Boolean = process?.isAlive == true
}
