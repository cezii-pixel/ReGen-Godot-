package org.godotengine.editor

import java.io.File

/** Starts and stops ReGen's bundled, loopback-only llama.cpp server. */
object ReGenAIProcess {
    @Volatile private var process: Process? = null

    @JvmStatic
    @Synchronized
    fun start(nativeLibraryDir: String, modelPath: String, logPath: String, port: Int, contextSize: Int): String {
        val current = process
        if (current != null && current.isAlive) return "OK:${current.pid()}"
        val executable = File(nativeLibraryDir, "libregen_llama_server.so")
        val model = File(modelPath)
        if (!executable.isFile || !executable.canExecute()) return "ERROR:Bundled Android local runtime is missing or not executable."
        if (!model.isFile || model.length() < 1_048_576L) return "ERROR:GGUF model is missing or invalid."
        val log = File(logPath)
        log.parentFile?.mkdirs()
        return try {
            val args = listOf(
                executable.absolutePath,
                "--model", model.absolutePath,
                "--host", "127.0.0.1",
                "--port", port.toString(),
                "--ctx-size", contextSize.coerceIn(1024, 8192).toString(),
                "--parallel", "1",
                "--alias", "local-model",
                "--no-webui"
            )
            process = ProcessBuilder(args).redirectErrorStream(true).redirectOutput(log).start()
            "OK:${process!!.pid()}"
        } catch (error: Exception) {
            "ERROR:${error.javaClass.simpleName}: ${error.message ?: "could not start local inference"}"
        }
    }

    @JvmStatic
    @Synchronized
    fun stop(): Boolean {
        val current = process ?: return true
        current.destroy()
        if (!current.waitFor(2, java.util.concurrent.TimeUnit.SECONDS)) current.destroyForcibly()
        process = null
        return true
    }

    @JvmStatic
    fun isRunning(): Boolean = process?.isAlive == true
}
