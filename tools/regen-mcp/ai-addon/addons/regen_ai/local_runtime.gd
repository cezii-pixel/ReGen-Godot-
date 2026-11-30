extends RefCounted
class_name ReGenLocalRuntime

const ModelManager = preload("res://addons/regen_ai/model_manager.gd")

const MODEL_DIR := "user://regen_ai/models"
const RUNTIME_DIR := "user://regen_ai/runtime"
const SERVER_URL := "http://127.0.0.1:8080/v1/chat/completions"
var process_id := -1

static func default_runtime_path() -> String:
	var suffix := ".exe" if OS.get_name() == "Windows" else ""
	return ProjectSettings.globalize_path(RUNTIME_DIR.path_join("llama-server" + suffix))

static func default_model_path() -> String:
	return ModelManager.installed_model_path()

static func is_ready() -> bool:
	return FileAccess.file_exists(default_runtime_path()) and FileAccess.file_exists(default_model_path())

func start(context_size: int = 4096, port: int = 8080) -> Dictionary:
	var model := default_model_path()
	if not FileAccess.file_exists(model):
		return {"ok": false, "error": "Install a local GGUF model before starting ReGen AI."}
	if OS.get_name() == "Android":
		return _start_android(model, context_size, port)
	var runtime_directory := ProjectSettings.globalize_path(RUNTIME_DIR)
	var directory_error := DirAccess.make_dir_recursive_absolute(runtime_directory)
	if directory_error != OK and directory_error != ERR_ALREADY_EXISTS:
		return {"ok": false, "error": "Could not create the local runtime directory."}
	var executable := default_runtime_path()
	if not FileAccess.file_exists(executable):
		return {"ok": false, "error": "Local runtime missing: " + executable}
	if not FileAccess.file_exists(model):
		return {"ok": false, "error": "Local GGUF model missing: " + model}
	if process_id > 0 and OS.is_process_running(process_id):
		return {"ok": true, "message": "Local model runtime is already running.", "pid": process_id}
	var args := PackedStringArray(["--model", model, "--host", "127.0.0.1", "--port", str(port), "--ctx-size", str(clampi(context_size, 1024, 32768)), "--parallel", "1", "--alias", "local-model", "--no-webui"])
	process_id = OS.create_process(executable, args, false)
	if process_id <= 0:
		return {"ok": false, "error": "Could not launch llama-server. Check executable permissions and platform compatibility."}
	return {"ok": true, "message": "Local inference process started. Waiting for model initialization.", "pid": process_id}

func _start_android(model_path: String, context_size: int, port: int) -> Dictionary:
	var android_runtime = Engine.get_singleton("AndroidRuntime")
	if android_runtime == null:
		return {"ok": false, "error": "Android runtime bridge is unavailable in this ReGen build."}
	var context = android_runtime.getApplicationContext()
	if context == null:
		return {"ok": false, "error": "Could not access the Android application context."}
	var application_info = context.getApplicationInfo()
	var native_library_dir := str(application_info.nativeLibraryDir)
	var log_path := ProjectSettings.globalize_path(RUNTIME_DIR.path_join("llama-server.log"))
	var directory_error := DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(RUNTIME_DIR))
	if directory_error != OK and directory_error != ERR_ALREADY_EXISTS:
		return {"ok": false, "error": "Could not create the Android runtime log directory."}
	var runtime_class = JavaClassWrapper.wrap("org.godotengine.editor.ReGenAIProcess")
	var result := str(runtime_class.start(native_library_dir, model_path, log_path, port, context_size))
	var java_error = JavaClassWrapper.get_exception()
	if java_error != null:
		return {"ok": false, "error": "Android local runtime failed: " + str(java_error)}
	if not result.begins_with("OK:"):
		return {"ok": false, "error": result.trim_prefix("ERROR:")}
	return {"ok": true, "message": "Android local model process started. Waiting for readiness.", "pid": result.trim_prefix("OK:").to_int()}

func is_running() -> bool:
	if OS.get_name() == "Android":
		var runtime_class = JavaClassWrapper.wrap("org.godotengine.editor.ReGenAIProcess")
		var running := bool(runtime_class.isRunning())
		JavaClassWrapper.get_exception()
		return running
	return process_id > 0 and OS.is_process_running(process_id)

func stop() -> void:
	if OS.get_name() == "Android":
		var runtime_class = JavaClassWrapper.wrap("org.godotengine.editor.ReGenAIProcess")
		runtime_class.stop()
		JavaClassWrapper.get_exception()
	elif process_id > 0 and OS.is_process_running(process_id):
		OS.kill(process_id)
	process_id = -1
