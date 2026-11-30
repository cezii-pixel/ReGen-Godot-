extends RefCounted
class_name ReGenModelManager

signal install_progress(bytes_copied: int, total_bytes: int)

const MODEL_DIR := "user://regen_ai/models"
const MODEL_PATH := "user://regen_ai/models/regen-default.gguf"
const MAX_MODEL_BYTES := 3 * 1024 * 1024 * 1024
const CHUNK_BYTES := 1024 * 1024

static func installed_model_path() -> String:
	return ProjectSettings.globalize_path(MODEL_PATH)

static func has_model() -> bool:
	var file := FileAccess.open(MODEL_PATH, FileAccess.READ)
	if file == null:
		return false
	var valid := file.get_length() >= 1024 * 1024 and file.get_length() <= MAX_MODEL_BYTES
	file.close()
	return valid

func install_from_file(source_path: String, expected_sha256: String = "") -> Dictionary:
	if not source_path.to_lower().ends_with(".gguf"):
		return {"ok": false, "error": "Choose a GGUF model file."}
	var source := FileAccess.open(source_path, FileAccess.READ)
	if source == null:
		return {"ok": false, "error": "Cannot read the selected model file."}
	var total := source.get_length()
	if total < 1024 * 1024 or total > MAX_MODEL_BYTES:
		source.close()
		return {"ok": false, "error": "Model size must be between 1 MiB and 3 GiB."}
	var directory_error := DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(MODEL_DIR))
	if directory_error != OK and directory_error != ERR_ALREADY_EXISTS:
		source.close()
		return {"ok": false, "error": "Could not create the local model directory."}
	var temporary_path := MODEL_PATH + ".installing"
	var destination := FileAccess.open(temporary_path, FileAccess.WRITE)
	if destination == null:
		source.close()
		return {"ok": false, "error": "Could not create the temporary model file."}
	var hasher := HashingContext.new()
	var hash_error := hasher.start(HashingContext.HASH_SHA256)
	if hash_error != OK:
		source.close()
		destination.close()
		DirAccess.remove_absolute(ProjectSettings.globalize_path(temporary_path))
		return {"ok": false, "error": "Could not initialize model checksum."}
	var copied := 0
	while source.get_position() < total:
		var chunk := source.get_buffer(mini(CHUNK_BYTES, total - source.get_position()))
		if chunk.is_empty():
			source.close()
			destination.close()
			DirAccess.remove_absolute(ProjectSettings.globalize_path(temporary_path))
			return {"ok": false, "error": "Model copy stopped before completion."}
		destination.store_buffer(chunk)
		hasher.update(chunk)
		copied += chunk.size()
		install_progress.emit(copied, total)
	source.close()
	destination.close()
	var digest := hasher.finish().hex_encode().to_lower()
	if not expected_sha256.is_empty() and digest != expected_sha256.to_lower():
		DirAccess.remove_absolute(ProjectSettings.globalize_path(temporary_path))
		return {"ok": false, "error": "Model checksum mismatch. The incomplete model was discarded."}
	var final_absolute := ProjectSettings.globalize_path(MODEL_PATH)
	var temporary_absolute := ProjectSettings.globalize_path(temporary_path)
	if FileAccess.file_exists(MODEL_PATH):
		DirAccess.remove_absolute(final_absolute)
	var rename_error := DirAccess.rename_absolute(temporary_absolute, final_absolute)
	if rename_error != OK:
		DirAccess.remove_absolute(temporary_absolute)
		return {"ok": false, "error": "Could not finalize the installed model."}
	return {"ok": true, "path": final_absolute, "sha256": digest, "bytes": total}