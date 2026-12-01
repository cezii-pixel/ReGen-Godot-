extends SceneTree

const ModelManager = preload("res://addons/regen_ai/model_manager.gd")
const TEST_DIR := "user://regen_ai_model_manager_test"
const MODEL_BYTES := 1024 * 1024

func _initialize() -> void:
	var absolute_dir := ProjectSettings.globalize_path(TEST_DIR)
	DirAccess.make_dir_recursive_absolute(absolute_dir)
	var manager := ModelManager.new()

	var valid_source := TEST_DIR.path_join("valid.gguf")
	var valid_destination := TEST_DIR.path_join("installed.gguf")
	if not _write_model(valid_source, "GGUF"):
		_fail("Could not create the valid GGUF fixture.")
		return
	var installed: Dictionary = manager._install_file(valid_source, "", valid_destination)
	if not installed.get("ok", false):
		_fail("Valid GGUF installation failed: " + str(installed.get("error", "unknown error")))
		return
	if int(installed.get("bytes", 0)) != MODEL_BYTES or str(installed.get("sha256", "")).length() != 64:
		_fail("Installed GGUF size or SHA-256 result is invalid.")
		return
	var installed_file := FileAccess.open(valid_destination, FileAccess.READ)
	if installed_file == null or installed_file.get_length() != MODEL_BYTES:
		_fail("Installed GGUF destination has an unexpected size.")
		return
	var installed_hasher := HashingContext.new()
	if installed_hasher.start(HashingContext.HASH_SHA256) != OK:
		installed_file.close()
		_fail("Could not initialize test readback checksum.")
		return
	while installed_file.get_position() < installed_file.get_length():
		var installed_chunk := installed_file.get_buffer(64 * 1024)
		if installed_chunk.is_empty():
			installed_file.close()
			_fail("Installed model readback stopped early.")
			return
		installed_hasher.update(installed_chunk)
	installed_file.close()
	if installed_hasher.finish().hex_encode().to_lower() != str(installed.get("sha256", "")):
		_fail("Installed model checksum does not match the source checksum.")
		return

	var preserved_destination := TEST_DIR.path_join("preserved.gguf")
	var old_file := FileAccess.open(preserved_destination, FileAccess.WRITE)
	old_file.store_string("previous-model")
	old_file.close()
	var rejected: Dictionary = manager._install_file(valid_source, "0000000000000000000000000000000000000000000000000000000000000000", preserved_destination)
	if rejected.get("ok", true):
		_fail("A mismatched SHA-256 checksum was accepted.")
		return
	var preserved_file := FileAccess.open(preserved_destination, FileAccess.READ)
	if preserved_file == null or preserved_file.get_as_text() != "previous-model":
		_fail("A failed replacement did not preserve the previous model.")
		return
	preserved_file.close()
	if FileAccess.file_exists(preserved_destination + ".installing"):
		_fail("An incomplete temporary model was left behind after checksum rejection.")
		return

	var invalid_source := TEST_DIR.path_join("invalid.gguf")
	if not _write_model(invalid_source, "NOPE"):
		_fail("Could not create the invalid GGUF fixture.")
		return
	var invalid: Dictionary = manager._install_file(invalid_source, "", TEST_DIR.path_join("invalid-installed.gguf"))
	if invalid.get("ok", true):
		_fail("A file without the GGUF header was accepted.")
		return

	_cleanup()
	print("Ziyu GGUF installer integrity tests passed.")
	quit(0)

func _write_model(path: String, header: String) -> bool:
	var file := FileAccess.open(path, FileAccess.WRITE)
	if file == null:
		return false
	file.store_buffer(header.to_utf8_buffer())
	var payload := PackedByteArray()
	payload.resize(MODEL_BYTES - 4)
	file.store_buffer(payload)
	var error := file.get_error()
	file.close()
	return error == OK

func _cleanup() -> void:
	for name in ["valid.gguf", "installed.gguf", "preserved.gguf", "invalid.gguf", "invalid-installed.gguf", "preserved.gguf.installing", "installed.gguf.installing"]:
		var path := TEST_DIR.path_join(name)
		if FileAccess.file_exists(path):
			DirAccess.remove_absolute(ProjectSettings.globalize_path(path))
	DirAccess.remove_absolute(ProjectSettings.globalize_path(TEST_DIR))

func _fail(message: String) -> void:
	push_error(message)
	_cleanup()
	quit(1)
