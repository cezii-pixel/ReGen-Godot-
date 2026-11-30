extends RefCounted
class_name ReGenLocalRuntime

const MODEL_DIR := "user://regen_ai/models"
const RUNTIME_DIR := "user://regen_ai/runtime"
const SERVER_URL := "http://127.0.0.1:8080/v1/chat/completions"
var process_id := -1

static func default_runtime_path() -> String:
	var suffix := ".exe" if OS.get_name() == "Windows" else ""
	return ProjectSettings.globalize_path(RUNTIME_DIR.path_join("llama-server" + suffix))

static func default_model_path() -> String:
	return ProjectSettings.globalize_path(MODEL_DIR.path_join("regen-default.gguf"))

static func is_ready() -> bool:
	return FileAccess.file_exists(default_runtime_path()) and FileAccess.file_exists(default_model_path())

func start(context_size: int = 4096, port: int = 8080) -> Dictionary:
	if OS.get_name() == "Android":
		return {"ok": false, "error": "The bundled Android inference runtime is not available in this build yet."}
	var executable := default_runtime_path()
	var model := default_model_path()
	if not FileAccess.file_exists(executable):
		return {"ok": false, "error": "Local runtime missing: " + executable}
	if not FileAccess.file_exists(model):
		return {"ok": false, "error": "Local GGUF model missing: " + model}
	if process_id > 0 and OS.is_process_running(process_id):
		return {"ok": true, "message": "Local model runtime is already running.", "pid": process_id}
	var args := PackedStringArray(["--model", model, "--host", "127.0.0.1", "--port", str(port), "--ctx-size", str(clampi(context_size, 1024, 32768)), "--parallel", "1"])
	process_id = OS.create_process(executable, args, false)
	if process_id <= 0:
		return {"ok": false, "error": "Could not launch llama-server. Check executable permissions and platform compatibility."}
	return {"ok": true, "message": "Local inference process started. Waiting for model initialization.", "pid": process_id}

func stop() -> void:
	if process_id > 0 and OS.is_process_running(process_id):
		OS.kill(process_id)
	process_id = -1

func _notification(what: int) -> void:
	if what == NOTIFICATION_PREDELETE:
		stop()