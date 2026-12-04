extends RefCounted
class_name ReGenModelManager

signal install_progress(bytes_copied: int, total_bytes: int)
signal install_completed(result: Dictionary)

var _install_thread: Thread

const MODEL_DIR := "user://regen_ai/models"
const MODEL_PATH := "user://regen_ai/models/regen-default.gguf"
const MAX_MODEL_BYTES := 3 * 1024 * 1024 * 1024
const MIN_FREE_SPACE_RESERVE := 256 * 1024 * 1024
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

func install_from_file(source_path: String, expected_sha256: String = "") -> bool:
	if _install_thread != null and _install_thread.is_started():
		return false
	_install_thread = Thread.new()
	return _install_thread.start(Callable(self, "_install_worker").bind(source_path, expected_sha256)) == OK

func _install_worker(source_path: String, expected_sha256: String) -> void:
	var result := _install_file(source_path, expected_sha256)
	call_deferred("_complete_install", result)

func _complete_install(result: Dictionary) -> void:
	if _install_thread != null and _install_thread.is_started():
		_install_thread.wait_to_finish()
	install_completed.emit(result)

func _report_progress(copied: int, total: int) -> void:
	install_progress.emit(copied, total)

func _install_file(source_path: String, expected_sha256: String = "", destination_path: String = MODEL_PATH) -> Dictionary:
	if not source_path.to_lower().ends_with(".gguf"):
		return {"ok": false, "error": "Choose a GGUF model file."}
	var source := FileAccess.open(source_path, FileAccess.READ)
	if source == null:
		return {"ok": false, "error": "Cannot read the selected model file."}
	var header := source.get_buffer(4)
	if header != "GGUF".to_utf8_buffer():
		source.close()
		return {"ok": false, "error": "The selected file does not contain a valid GGUF header."}
	source.seek(0)
	var total := source.get_length()
	if total < 1024 * 1024 or total > MAX_MODEL_BYTES:
		source.close()
		return {"ok": false, "error": "Model size must be between 1 MiB and 3 GiB."}
		var destination_directory := destination_path.get_base_dir()
	var directory_error := DirAccess.make_dir_recursive_absolute(ProjectSettings.globalize_path(destination_directory))
	if directory_error != OK and directory_error != ERR_ALREADY_EXISTS:
		source.close()
		return {"ok": false, "error": "Could not create the local model directory."}
	var available_space := -1
	var destination_directory_access := DirAccess.open(ProjectSettings.globalize_path(destination_directory))
	if destination_directory_access != null:
		available_space = destination_directory_access.get_space_left()
		destination_directory_access = null
	if available_space >= 0 and available_space < total + MIN_FREE_SPACE_RESERVE:
		source.close()
		return {
			"ok": false,
			"error": "Not enough free storage to install this GGUF safely. Required: about " + str(int(ceil(float(total + MIN_FREE_SPACE_RESERVE) / (1024.0 * 1024.0)))) + " MiB including a safety reserve."
		}
var temporary_path := destination_path + ".installing"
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
		if destination.get_error() != OK:
			source.close()
			destination.close()
			DirAccess.remove_absolute(ProjectSettings.globalize_path(temporary_path))
			return {"ok": false, "error": "GGUF installation stopped because storage ran out or the destination could not be written. The incomplete file was discarded."}
		hasher.update(chunk)
		copied += chunk.size()
		if copied == total or copied % (16 * 1024 * 1024) < chunk.size():
			call_deferred("_report_progress", copied, total)
	source.close()
	destination.close()
	var installed_copy := FileAccess.open(temporary_path, FileAccess.READ)
	if installed_copy == null:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(temporary_path))
		return {"ok": false, "error": "Could not verify the copied GGUF model. The incomplete file was discarded."}
	var installed_size := installed_copy.get_length()
	installed_copy.close()
	if installed_size != total:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(temporary_path))
		return {"ok": false, "error": "GGUF copy size does not match the source. The incomplete file was discarded."}
	var digest := hasher.finish().hex_encode().to_lower()
	var installed_hasher := HashingContext.new()
	var installed_hash_error := installed_hasher.start(HashingContext.HASH_SHA256)
	if installed_hash_error != OK:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(temporary_path))
		return {"ok": false, "error": "Could not initialize copied-model checksum verification."}
	var verify_copy := FileAccess.open(temporary_path, FileAccess.READ)
	if verify_copy == null:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(temporary_path))
		return {"ok": false, "error": "Could not reopen the copied GGUF for integrity verification."}
	while verify_copy.get_position() < installed_size:
		var verify_chunk := verify_copy.get_buffer(mini(CHUNK_BYTES, installed_size - verify_copy.get_position()))
		if verify_chunk.is_empty():
			verify_copy.close()
			DirAccess.remove_absolute(ProjectSettings.globalize_path(temporary_path))
			return {"ok": false, "error": "Copied GGUF readback stopped before completion. The incomplete model was discarded."}
		installed_hasher.update(verify_chunk)
	verify_copy.close()
	var installed_digest := installed_hasher.finish().hex_encode().to_lower()
	if installed_digest != digest:
		DirAccess.remove_absolute(ProjectSettings.globalize_path(temporary_path))
		return {"ok": false, "error": "Copied GGUF checksum does not match the source. The incomplete model was discarded."}
	if not expected_sha256.is_empty() and digest != expected_sha256.to_lower():
		DirAccess.remove_absolute(ProjectSettings.globalize_path(temporary_path))
		return {"ok": false, "error": "Model checksum mismatch. The incomplete model was discarded."}
	var final_absolute := ProjectSettings.globalize_path(destination_path)
	var temporary_absolute := ProjectSettings.globalize_path(temporary_path)
	var previous_absolute := final_absolute + ".previous"
	var had_previous := FileAccess.file_exists(destination_path)
	if FileAccess.file_exists(previous_absolute):
		DirAccess.remove_absolute(previous_absolute)
	if had_previous:
		var backup_error := DirAccess.rename_absolute(final_absolute, previous_absolute)
		if backup_error != OK:
			DirAccess.remove_absolute(temporary_absolute)
			return {"ok": false, "error": "Could not preserve the previous model before replacement."}
	var rename_error := DirAccess.rename_absolute(temporary_absolute, final_absolute)
	if rename_error != OK:
		if had_previous:
			DirAccess.rename_absolute(previous_absolute, final_absolute)
		DirAccess.remove_absolute(temporary_absolute)
		return {"ok": false, "error": "Could not finalize the installed model. Previous model was restored."}
	if had_previous:
		DirAccess.remove_absolute(previous_absolute)
	return {"ok": true, "path": final_absolute, "sha256": digest, "bytes": total}
