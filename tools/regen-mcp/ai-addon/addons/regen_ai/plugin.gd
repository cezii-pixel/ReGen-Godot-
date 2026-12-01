@tool
extends EditorPlugin

const LocalRuntime = preload("res://addons/regen_ai/local_runtime.gd")
const ModelManager = preload("res://addons/regen_ai/model_manager.gd")

const CONFIG_PATH := "user://regen_ai.cfg"
const STORE_SEARCH_URL := "https://store.regen-engine.workers.dev/api/v1/search/query"
const PRODUCTION_STAGES := [
    "Playable 3D vertical slice",
    "Core gameplay, powers and Echo systems",
    "Open-world regions, quests and NPC behavior",
    "Characters, progression and alter-ego evolution",
    "Animation, visual effects and audio",
    "UI, save/load and fair free-to-play economy",
    "Mobile optimization and performance profiling",
    "QA, regression fixes and Android APK/AAB export readiness"
]
const STORE_CATEGORIES := ["3D", "2D", "Animation", "Audio", "Characters", "Environments", "Materials", "Shaders", "VFX", "UI", "AI", "Tools", "Gameplay", "Physics", "Networking", "Terrain", "Vegetation", "Fonts", "Editor Tools", "Importers", "Navigation", "Multiplayer", "Procedural Generation", "Particles", "Lighting", "World Building"]
const PRODUCTION_MANIFEST_PATH := "docs/REGEN_PRODUCTION_MANIFEST.md"
const MAX_AUTOPILOT_BATCHES := 48
const MAX_CONTEXT_FILES := 18
const MAX_CONTEXT_BYTES := 90000
const MAX_PATCH_FILES := 16
const MAX_PATCH_BYTES := 900000
const ALLOWED_EXTENSIONS := [".gd", ".tscn", ".tres", ".gdshader", ".gdshaderinc", ".cs", ".json", ".cfg", ".md", ".txt"]

var local_runtime: LocalRuntime
var model_manager: ModelManager
var model_dialog: FileDialog
var runtime_dialog: FileDialog
var http: HTTPRequest
var store_http: HTTPRequest
var store_query_edit: LineEdit
var store_kind_option: OptionButton
var store_category_option: OptionButton
var store_results_label: RichTextLabel
var store_request_queue: Array[Dictionary] = []
var current_store_request: Dictionary = {}
var store_context := ""
var store_search_auto := false
var panel_root: Control
var endpoint_edit: LineEdit
var model_edit: LineEdit
var prompt_edit: TextEdit
var transcript: RichTextLabel
var preview_edit: TextEdit
var status_label: Label
var apply_button: Button
var continue_production_button: Button
var production_autopilot_checkbox: CheckBox
var production_batches_this_session := 0
var production_store_pending := false
var production_continue_queued := false
var production_validation_context := ""
var pending_mode_after_local_ready := ""
var pending_files: Array[Dictionary] = []
var pending_summary := ""
var production_goal := ""
var production_stage := ""
var production_stage_index := 0
var production_active := false
var production_complete := false
var pending_production_stage := ""
var pending_production_next_stage := ""
var pending_production_stage_complete := false
var pending_production_complete := false
var active_mode := "build"
var busy := false
var health_http: HTTPRequest
var health_timer: Timer
var health_request_busy := false
var local_ready := false

func _enter_tree() -> void:
    local_runtime = LocalRuntime.new()
    model_manager = ModelManager.new()
    model_manager.install_completed.connect(_on_model_install_completed)
    model_manager.install_progress.connect(_on_model_install_progress)
    panel_root = _build_panel()
    add_control_to_bottom_panel(panel_root, "ReGen AI")
    http = HTTPRequest.new()
    http.timeout = 180.0
    add_child(http)
    http.request_completed.connect(_on_request_completed)
    store_http = HTTPRequest.new()
    store_http.timeout = 20.0
    add_child(store_http)
    store_http.request_completed.connect(_on_store_search_completed)
    health_http = HTTPRequest.new()
    health_http.timeout = 4.0
    add_child(health_http)
    health_http.request_completed.connect(_on_health_completed)
    health_timer = Timer.new()
    health_timer.wait_time = 2.0
    health_timer.timeout.connect(_check_local_health)
    add_child(health_timer)
    _load_config()

func _exit_tree() -> void:
    if local_runtime != null:
        local_runtime.stop()
    if is_instance_valid(model_dialog):
        model_dialog.queue_free()
    if is_instance_valid(health_timer):
        health_timer.stop()
    if is_instance_valid(health_http):
        health_http.cancel_request()
    if is_instance_valid(http):
        http.cancel_request()
    if is_instance_valid(store_http):
        store_http.cancel_request()
    if is_instance_valid(panel_root):
        remove_control_from_bottom_panel(panel_root)
        panel_root.queue_free()


func _build_panel() -> Control:
    var root := VBoxContainer.new()
    root.name = "ReGenAI"
    root.size_flags_vertical = Control.SIZE_EXPAND_FILL
    root.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    root.add_theme_constant_override("separation", 8)

    var heading := Label.new()
    heading.text = "ReGen AI  /  Project Agent"
    heading.add_theme_font_size_override("font_size", 18)
    root.add_child(heading)

    var endpoint_row := HBoxContainer.new()
    endpoint_edit = LineEdit.new()
    endpoint_edit.placeholder_text = "Local inference endpoint"
    endpoint_edit.text = LocalRuntime.SERVER_URL
    endpoint_edit.editable = false
    endpoint_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    endpoint_row.add_child(endpoint_edit)
    root.add_child(endpoint_row)

    var credentials := HBoxContainer.new()
    model_edit = LineEdit.new()
    model_edit.placeholder_text = "Model ID"
    model_edit.text = "local-model"
    model_edit.editable = false
    model_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    credentials.add_child(model_edit)
    root.add_child(credentials)

    var model_row := HBoxContainer.new()
    var install_model_button := Button.new()
    install_model_button.text = "Install GGUF model"
    install_model_button.pressed.connect(_open_model_picker)
    model_row.add_child(install_model_button)
    if OS.get_name() != "Android":
        var runtime_button := Button.new()
        runtime_button.text = "Install llama-server"
        runtime_button.pressed.connect(_open_runtime_picker)
        model_row.add_child(runtime_button)
    var save_button := Button.new()
    save_button.text = "Start local AI"
    save_button.pressed.connect(_start_local_ai)
    model_row.add_child(save_button)
    root.add_child(model_row)

    var store_heading := Label.new()
    store_heading.text = "ReGen Store  /  Assets + Plugins"
    root.add_child(store_heading)

    var store_row := HBoxContainer.new()
    store_query_edit = LineEdit.new()
    store_query_edit.placeholder_text = "Search plugins, textures, audio, animation..."
    store_query_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    store_row.add_child(store_query_edit)
    store_kind_option = OptionButton.new()
    store_kind_option.add_item("All")
    store_kind_option.add_item("Plugins")
    store_kind_option.add_item("Assets")
    store_kind_option.add_item("Templates")
    store_row.add_child(store_kind_option)
    store_category_option = OptionButton.new()
    store_category_option.add_item("All categories")
    for category in STORE_CATEGORIES:
        store_category_option.add_item(category)
    store_row.add_child(store_category_option)
    var store_search_button := Button.new()
    store_search_button.text = "Search Store"
    store_search_button.pressed.connect(_search_store_manual)
    store_row.add_child(store_search_button)
    root.add_child(store_row)

    store_results_label = RichTextLabel.new()
    store_results_label.bbcode_enabled = false
    store_results_label.fit_content = true
    store_results_label.custom_minimum_size.y = 56
    store_results_label.text = "Search the catalog here. ReGen AI also looks up packages requested during game production."
    root.add_child(store_results_label)

    model_dialog = FileDialog.new()
    model_dialog.file_mode = FileDialog.FILE_MODE_OPEN_FILE
    model_dialog.access = FileDialog.ACCESS_FILESYSTEM
    model_dialog.add_filter("*.gguf", "GGUF model")
    model_dialog.file_selected.connect(_on_model_selected)
    root.add_child(model_dialog)
    runtime_dialog = FileDialog.new()
    runtime_dialog.file_mode = FileDialog.FILE_MODE_OPEN_FILE
    runtime_dialog.access = FileDialog.ACCESS_FILESYSTEM
    runtime_dialog.add_filter("*", "llama-server executable")
    runtime_dialog.file_selected.connect(_on_runtime_selected)
    root.add_child(runtime_dialog)

    var save_row := HBoxContainer.new()
    status_label = Label.new()
    status_label.text = "Not connected"
    status_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL
    status_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT
    save_row.add_child(status_label)
    root.add_child(save_row)

    var separator := HSeparator.new()
    root.add_child(separator)

    transcript = RichTextLabel.new()
    transcript.bbcode_enabled = true
    transcript.fit_content = true
    transcript.scroll_following = true
    transcript.size_flags_vertical = Control.SIZE_EXPAND_FILL
    transcript.custom_minimum_size.y = 110
    transcript.text = "[b]ReGen AI[/b]\nDescribe a feature, system, level, character, animation or bug. The agent reads relevant project files and proposes a reviewed patch."
    root.add_child(transcript)

    prompt_edit = TextEdit.new()
    prompt_edit.custom_minimum_size.y = 90
    prompt_edit.placeholder_text = "Example: Build a playable 3D anime open-world RPG with Echo powers, alter-ego evolution, boss combat, quests, animations and Android touch controls..."
    root.add_child(prompt_edit)

    var actions := HBoxContainer.new()
    var plan_button := Button.new()
    plan_button.text = "Plan"
    plan_button.pressed.connect(_submit.bind("plan"))
    actions.add_child(plan_button)
    var build_button := Button.new()
    build_button.text = "Build / Iterate"
    build_button.pressed.connect(_submit.bind("build"))
    actions.add_child(build_button)
    root.add_child(actions)

    var production_actions := HBoxContainer.new()
    var start_production_button := Button.new()
    start_production_button.text = "Build a complete game"
    start_production_button.pressed.connect(_submit.bind("production_start"))
    production_actions.add_child(start_production_button)
    continue_production_button = Button.new()
    continue_production_button.text = "Continue production"
    continue_production_button.disabled = true
    continue_production_button.pressed.connect(_continue_production)
    production_actions.add_child(continue_production_button)
    root.add_child(production_actions)
    production_autopilot_checkbox = CheckBox.new()
    production_autopilot_checkbox.text = "Autopilot: apply code batches with backups and continue (48-batch session limit)"
    production_autopilot_checkbox.button_pressed = true
    root.add_child(production_autopilot_checkbox)

    preview_edit = TextEdit.new()
    preview_edit.custom_minimum_size.y = 130
    preview_edit.editable = false
    preview_edit.placeholder_text = "The agent's proposed changes will appear here for review."
    root.add_child(preview_edit)

    apply_button = Button.new()
    apply_button.text = "Review and apply file changes"
    apply_button.disabled = true
    apply_button.pressed.connect(_confirm_apply)
    root.add_child(apply_button)

    var note := Label.new()
    note.text = "AI inference stays local. Store lookup sends search terms only; prompts and project files remain on this device."
    note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART
    note.add_theme_color_override("font_color", Color(0.68, 0.72, 0.78))
    root.add_child(note)
    return root

func _open_model_picker() -> void:
    if model_dialog != null:
        model_dialog.popup_centered_ratio(0.82)


func _open_runtime_picker() -> void:
    if runtime_dialog != null and OS.get_name() != "Android":
        runtime_dialog.popup_centered_ratio(0.82)


func _on_runtime_selected(source_path: String) -> void:
    if local_runtime.is_running():
        local_runtime.stop()
        local_ready = false
    var source := FileAccess.open(source_path, FileAccess.READ)
    if source == null:
        _set_status("Cannot read the selected llama-server executable.")
        return
    var total := source.get_length()
    if total < 1024 or total > 256 * 1024 * 1024:
        source.close()
        _set_status("llama-server executable must be between 1 KiB and 256 MiB.")
        return
    var header := source.get_buffer(4)
    var is_elf := header == PackedByteArray([0x7f, 0x45, 0x4c, 0x46])
    var is_windows := header.size() >= 2 and header[0] == 0x4d and header[1] == 0x5a
    var is_macho := header == PackedByteArray([0xcf, 0xfa, 0xed, 0xfe]) or header == PackedByteArray([0xfe, 0xed, 0xfa, 0xcf]) or header == PackedByteArray([0xca, 0xfe, 0xba, 0xbe])
    source.close()
    if OS.get_name() == "Windows" and not is_windows:
        _set_status("Selected file is not a Windows executable.")
        return
    if OS.get_name() == "Linux" and not is_elf:
        _set_status("Selected file is not a Linux ELF executable.")
        return
    if OS.get_name() == "macOS" and not is_macho:
        _set_status("Selected file is not a macOS Mach-O executable.")
        return
    var directory := ProjectSettings.globalize_path("user://regen_ai/runtime")
    var directory_error := DirAccess.make_dir_recursive_absolute(directory)
    if directory_error != OK and directory_error != ERR_ALREADY_EXISTS:
        _set_status("Could not create the local runtime directory.")
        return
    var destination_path := LocalRuntime.default_runtime_path()
    var input := FileAccess.open(source_path, FileAccess.READ)
    var output := FileAccess.open(destination_path + ".installing", FileAccess.WRITE)
    if input == null or output == null:
        if is_instance_valid(input):
            input.close()
        if is_instance_valid(output):
            output.close()
        _set_status("Could not open the runtime installer files.")
        return
    var copied := 0
    while input.get_position() < total:
        var chunk := input.get_buffer(mini(1024 * 1024, total - input.get_position()))
        if chunk.is_empty():
            break
        output.store_buffer(chunk)
        copied += chunk.size()
    var copy_error := output.get_error()
    input.close()
    output.close()
    if copied != total or copy_error != OK:
        DirAccess.remove_absolute(destination_path + ".installing")
        _set_status("Runtime copy failed. The incomplete executable was discarded.")
        return
    var rename_error := DirAccess.rename_absolute(destination_path + ".installing", destination_path)
    if rename_error != OK:
        DirAccess.remove_absolute(destination_path + ".installing")
        _set_status("Could not install llama-server in the runtime directory.")
        return
    if OS.get_name() != "Windows":
        var permissions_error := FileAccess.set_unix_permissions(destination_path, 493)
        if permissions_error != OK:
            DirAccess.remove_absolute(destination_path)
            _set_status("Could not set executable permissions on llama-server.")
            return
    _set_status("llama-server installed. Select a GGUF model, then start local AI.")


func _on_model_selected(path: String) -> void:
    if local_runtime.is_running():
        local_runtime.stop()
        local_ready = false
    if not model_manager.install_from_file(path):
        _set_status("A model installation is already running.")
        return
    _set_status("Installing GGUF model in background. ReGen remains responsive.")


func _on_model_install_progress(bytes_copied: int, total_bytes: int) -> void:
    var copied_mb := float(bytes_copied) / 1048576.0
    var total_mb := float(total_bytes) / 1048576.0
    _set_status("Installing model: %.0f / %.0f MiB" % [copied_mb, total_mb])


func _on_model_install_completed(result: Dictionary) -> void:
    if result.get("ok", false):
        _set_status("Model installed. SHA-256: " + str(result.get("sha256", "")).substr(0, 16))
    else:
        _set_status(str(result.get("error", "Model installation failed.")))


func _load_config() -> void:
    var config := ConfigFile.new()
    if config.load(CONFIG_PATH) != OK:
        return
    endpoint_edit.text = LocalRuntime.SERVER_URL
    model_edit.text = str(config.get_value("provider", "model", model_edit.text))
    production_goal = str(config.get_value("production", "goal", ""))
    production_active = bool(config.get_value("production", "active", false))
    production_complete = bool(config.get_value("production", "complete", false))
    var saved_stage_index := int(config.get_value("production", "stage_index", -1))
    if saved_stage_index >= 0:
        production_stage_index = clampi(saved_stage_index, 0, PRODUCTION_STAGES.size() - 1)
    else:
        var saved_stage := str(config.get_value("production", "stage", ""))
        var matching_index := PRODUCTION_STAGES.find(saved_stage)
        production_stage_index = matching_index if matching_index >= 0 else 0
    if production_active and not production_complete:
        production_stage = PRODUCTION_STAGES[production_stage_index]
    else:
        production_stage = str(config.get_value("production", "stage", ""))
    _update_production_controls()

func _start_local_ai() -> void:
    if not _save_config():
        return
    local_ready = false
    var result: Dictionary = local_runtime.start()
    if not result.get("ok", false):
        pending_mode_after_local_ready = ""
        _set_status(str(result.get("error", "Local runtime unavailable.")))
        return
    _set_status("Starting local model. Waiting for readiness...")
    _check_local_health()
    health_timer.start()


func _save_config() -> bool:
    var endpoint := endpoint_edit.text.strip_edges()
    if endpoint != LocalRuntime.SERVER_URL:
        _set_status("ReGen AI only accepts its local loopback runtime.")
        return false
    var config := ConfigFile.new()
    config.load(CONFIG_PATH)
    config.set_value("provider", "endpoint", endpoint)
    config.set_value("provider", "model", model_edit.text.strip_edges())
    var error := config.save(CONFIG_PATH)
    _set_status("Connection settings saved locally." if error == OK else "Could not save settings.")
    return error == OK

func _check_local_health() -> void:
    if local_ready or health_request_busy or not is_instance_valid(health_http):
        return
    health_request_busy = true
    var error := health_http.request("http://127.0.0.1:8080/health")
    if error != OK:
        health_request_busy = false


func _on_health_completed(result: int, response_code: int, _headers: PackedStringArray, _body: PackedByteArray) -> void:
    health_request_busy = false
    if result == HTTPRequest.RESULT_SUCCESS and response_code >= 200 and response_code < 300:
        local_ready = true
        if is_instance_valid(health_timer):
            health_timer.stop()
        _set_status("Local model ready. Offline inference enabled.")
        if not pending_mode_after_local_ready.is_empty():
            var queued_mode := pending_mode_after_local_ready
            pending_mode_after_local_ready = ""
            call_deferred("_submit", queued_mode)
    else:
        if local_runtime != null and not local_runtime.is_running():
            local_ready = false
            if is_instance_valid(health_timer):
                health_timer.stop()
            pending_mode_after_local_ready = ""
            _set_status("Local model process exited. Try a smaller GGUF quantization and inspect user://regen_ai/runtime/llama-server.log.")
        else:
            _set_status("Loading local model...")


func _search_store_manual() -> void:
    var query := store_query_edit.text.strip_edges()
    if query.is_empty():
        _set_status("Enter a Store search term.")
        return
    var kind := ""
    var category := ""
    if store_category_option.selected > 0:
        category = STORE_CATEGORIES[store_category_option.selected - 1]
    match store_kind_option.selected:
        1:
            kind = "plugin"
        2:
            kind = "asset"
        3:
            kind = "template"
    store_request_queue.clear()
    store_context = ""
    store_request_queue.append({"query": query, "kind": kind, "category": category})
    store_search_auto = false
    production_store_pending = false
    store_results_label.text = "Searching ReGen Store..."
    _fetch_next_store_request()


func _queue_store_asset_requests(requests: Array) -> void:
    store_request_queue.clear()
    store_context = ""
    for request in requests.slice(0, 6):
        if not request is Dictionary:
            continue
        var query := str(request.get("query", "")).strip_edges()
        if query.is_empty():
            continue
        var kind := str(request.get("kind", "asset")).to_lower()
        if kind not in ["asset", "plugin", "template"]:
            kind = ""
        store_request_queue.append({
            "query": query,
            "kind": kind,
            "category": str(request.get("category", "")).strip_edges()
        })
    if store_request_queue.is_empty():
        production_store_pending = false
        return
    production_store_pending = true
    store_search_auto = true
    store_results_label.text = "ReGen AI is checking requested Store packages..."
    _fetch_next_store_request()


func _fetch_next_store_request() -> void:
    if store_request_queue.is_empty():
        if store_search_auto:
            if not store_context.is_empty():
                preview_edit.text += "\n\nSTORE LOOKUP RESULTS\n" + store_context
            store_results_label.text = "Store search complete. Results are metadata only; package installation is unavailable until R2 storage is enabled."
            _set_status("Store metadata added to the next AI context.")
            production_store_pending = false
            _maybe_continue_production()
        else:
            store_results_label.text = store_context if not store_context.is_empty() else "No published listings matched this search."
        return
    current_store_request = store_request_queue.pop_front()
    var parameters := "query=" + str(current_store_request.get("query", "")).uri_encode()
    var kind := str(current_store_request.get("kind", ""))
    var category := str(current_store_request.get("category", ""))
    if not kind.is_empty():
        parameters += "&kind=" + kind.uri_encode()
    if not category.is_empty():
        parameters += "&category=" + category.uri_encode()
    var error := store_http.request(STORE_SEARCH_URL + "?" + parameters, PackedStringArray(), HTTPClient.METHOD_GET)
    if error != OK:
        store_context += "\n- Store request failed for: " + str(current_store_request.get("query", ""))
        _fetch_next_store_request()


func _on_store_search_completed(result: int, response_code: int, _headers: PackedStringArray, body: PackedByteArray) -> void:
    var query := str(current_store_request.get("query", ""))
    if result != HTTPRequest.RESULT_SUCCESS or response_code < 200 or response_code >= 300:
        store_context += "\n- Store lookup unavailable for: " + query
        _fetch_next_store_request()
        return
    var data: Variant = JSON.parse_string(body.get_string_from_utf8())
    if not data is Dictionary:
        store_context += "\n- Store returned an invalid response for: " + query
        _fetch_next_store_request()
        return
    var hits: Array = data.get("hits", [])
    var delivery_enabled := bool(data.get("package_delivery_enabled", false))
    store_context += "\nPackage delivery: " + ("enabled" if delivery_enabled else "disabled (R2 is not configured)") + ". Search results are metadata only; no package is installed yet."
    if hits.is_empty():
        store_context += "\n- No published Store listing for: " + query
    else:
        store_context += "\nSearch: " + query
        for hit in hits.slice(0, 5):
            if not hit is Dictionary:
                continue
            var asset: Dictionary = hit.get("asset", hit)
            store_context += "\n- " + str(asset.get("name", "Unnamed package"))
            store_context += " | " + str(asset.get("kind", "asset")) + " | " + str(asset.get("category", "General"))
            store_context += " | " + str(asset.get("publisher", {}).get("name", "Unknown publisher"))
            store_context += " | " + str(asset.get("license_type", "License not supplied"))
            store_context += " | " + str(asset.get("store_url", ""))
    _fetch_next_store_request()


func _submit(mode: String) -> void:
    if busy:
        return
    if mode.begins_with("production_") and production_store_pending:
        _set_status("ReGen AI is waiting for Store search results before the next production batch.")
        return
    var task := prompt_edit.text.strip_edges()
    if mode == "production_continue":
        if not production_active or production_complete or production_goal.is_empty():
            _set_status("There is no unfinished game production to continue.")
            return
        task = "Continue this game production request:\n" + production_goal + "\n\nCurrent milestone: " + production_stage
    elif task.is_empty():
        _set_status("Describe the game or feature you want to build.")
        return
    if model_edit.text.strip_edges().is_empty():
        _set_status("Local model profile is missing.")
        return
    if not local_ready:
        pending_mode_after_local_ready = mode
        _start_local_ai()
        _set_status("Local model is starting. The queued request will start automatically when it is ready.")
        return
    if not _save_config():
        return
    if mode == "production_start":
        store_context = ""
        production_validation_context = ""
        production_batches_this_session = 0
        production_store_pending = false
        production_continue_queued = false
        production_goal = task
        production_stage_index = 0
        production_stage = PRODUCTION_STAGES[production_stage_index]
        production_active = true
        production_complete = false
        _persist_production_state()
    if mode.begins_with("production_"):
        if production_batches_this_session >= MAX_AUTOPILOT_BATCHES:
            _pause_production_autopilot("Autopilot paused after 48 generation batches. Review the project, then start a new production session to continue.")
            return
        production_batches_this_session += 1
    active_mode = mode
    pending_production_stage = ""
    pending_production_next_stage = ""
    pending_production_stage_complete = false
    pending_production_complete = false
    var context := _collect_project_context()
    if not store_context.is_empty():
        context += "\n\nREGEN STORE SEARCH RESULTS (metadata only):\n" + store_context
    var system_prompt := _build_system_prompt(mode)
    var user_prompt := "USER TASK:\n" + task + "\n\nPROJECT CONTEXT (bounded text snapshot):\n" + context
    if not store_context.is_empty():
        user_prompt += "\n\nREGEN STORE SEARCH RESULTS (metadata only; package files are not installed):\n" + store_context
    if not production_validation_context.is_empty():
        user_prompt += "\n\nAUTOMATIC GODOT RESOURCE VALIDATION ERRORS FROM THE PREVIOUS BATCH:\n" + production_validation_context
    if mode.begins_with("production_"):
        user_prompt += "\n\nPRODUCTION MILESTONE TO IMPLEMENT:\n" + production_stage
    var payload := {
        "model": model_edit.text.strip_edges(),
        "temperature": 0.2,
        "messages": [
            {"role": "system", "content": system_prompt},
            {"role": "user", "content": user_prompt}
        ]
    }
    var headers := PackedStringArray(["Content-Type: application/json"])
    var url := endpoint_edit.text.strip_edges()
    busy = true
    apply_button.disabled = true
    _update_production_controls()
    _set_status("Local AI is planning the next production milestone...")
    transcript.append_text("\n\n[b]You[/b]\n" + task.c_escape())
    var error := http.request(url, headers, HTTPClient.METHOD_POST, JSON.stringify(payload))
    if error != OK:
        busy = false
        _set_status("Could not reach the local model runtime. Check that it is running.")
        if mode.begins_with("production_"):
            _pause_production_autopilot("Autopilot paused because the local model could not be reached.")
        _update_production_controls()

func _continue_production() -> void:
    _submit("production_continue")

func _persist_production_state() -> void:
    var config := ConfigFile.new()
    config.load(CONFIG_PATH)
    config.set_value("production", "goal", production_goal)
    config.set_value("production", "stage", production_stage)
    config.set_value("production", "stage_index", production_stage_index)
    config.set_value("production", "active", production_active)
    config.set_value("production", "complete", production_complete)
    var error := config.save(CONFIG_PATH)
    if error != OK:
        _set_status("Could not save the game production checkpoint.")

func _advance_production_stage() -> void:
    production_stage_index += 1
    if production_stage_index >= PRODUCTION_STAGES.size():
        production_stage_index = PRODUCTION_STAGES.size() - 1
        production_stage = ""
        production_complete = true
        production_active = false
    else:
        production_stage = PRODUCTION_STAGES[production_stage_index]
        production_complete = false
        production_active = true
    _persist_production_state()
    _update_production_controls()


func _pause_production_autopilot(message: String) -> void:
    if is_instance_valid(production_autopilot_checkbox):
        production_autopilot_checkbox.button_pressed = false
    production_continue_queued = false
    _set_status(message)


func _maybe_continue_production() -> void:
    if not is_instance_valid(production_autopilot_checkbox) or not production_autopilot_checkbox.button_pressed:
        return
    if not production_active or production_complete or busy or production_store_pending or not pending_files.is_empty():
        return
    if production_batches_this_session >= MAX_AUTOPILOT_BATCHES:
        _pause_production_autopilot("Autopilot paused at its 48-batch safety limit. Review the generated project before continuing.")
        return
    if production_continue_queued:
        return
    production_continue_queued = true
    call_deferred("_resume_production_autopilot")


func _resume_production_autopilot() -> void:
    await get_tree().create_timer(0.35).timeout
    production_continue_queued = false
    if not is_instance_valid(production_autopilot_checkbox) or not production_autopilot_checkbox.button_pressed:
        return
    if production_active and not production_complete and not busy and not production_store_pending and pending_files.is_empty():
        _continue_production()


func _update_production_controls() -> void:
    if not is_instance_valid(continue_production_button):
        return
    continue_production_button.disabled = busy or not production_active or production_complete
    if production_complete:
        continue_production_button.text = "Generation stages complete"
    elif production_active and not production_stage.is_empty():
        continue_production_button.text = "Continue: " + production_stage
    else:
        continue_production_button.text = "Continue production"

func _build_system_prompt(mode: String) -> String:
    var mode_instruction := "Create a technical plan only. Return an empty files array." if mode == "plan" else "Implement the task as a cohesive patch. Return complete file contents for every changed or new file."
    var production_instruction := ""
    if mode.begins_with("production_"):
        production_instruction = """
You are running a fixed, checkpointed game-production workflow from one natural-language brief.
The editor controls the milestone order. The required sequence is:
1. Playable 3D vertical slice.
2. Core gameplay, powers and Echo systems.
3. Open-world regions, quests and NPC behavior.
4. Characters, progression and alter-ego evolution.
5. Animation, visual effects and audio.
6. UI, save/load and fair free-to-play economy.
7. Mobile optimization and performance profiling.
8. QA, regression fixes, Android export presets, APK debug build and AAB release build verification.
Implement only the current milestone shown in the user task. Never skip ahead or claim the whole game is complete.
Use stage_complete=true only when every required feature and quality gate for the CURRENT milestone is complete. If more work remains, set it to false so the same milestone can receive another patch batch.
The first milestone must establish a genuinely playable 3D vertical slice: bootable main scene, responsive third-person movement, camera, one complete ability/combat loop, one representative encounter, enemy reactions, hit feedback, and readable HUD.
Treat the user brief as the product specification, not vague inspiration. Decompose it into a dependency-aware feature map, then implement the current milestone with complete interactions and connected systems. Preserve the requested genre, camera, platform, monetization model and signature mechanics.
For an anime open-world action RPG, explicitly plan and connect: controllable character controller, lock-on, light/heavy combos, dodge, stamina/energy, hitboxes and hurtboxes, enemy telegraphs, damage/status, boss phases, Echo/companion or summon systems, character progression, alter-ego/form evolution, quests, NPC conversations, world traversal, save/load, accessibility and mobile touch controls. Do not merely create disconnected demo scenes.
Create original procedural meshes, modular environment pieces, materials, shaders, particles, scene resources, AnimationPlayer tracks and animation state machines in Godot when suitable. Build readable stylized silhouettes and functional animation first, then improve detail without sacrificing mobile frame time. Use deterministic procedural fallbacks when no suitable Store package exists. Never claim a binary model, sound, texture or animation exists unless its real file is present.
For audio, request licensed sound packages from the Store where useful; if unavailable, create a documented procedural/audio placeholder system and mark final authored audio as outstanding rather than pretending it exists.
For Android delivery, prepare a complete export_presets.cfg with a clearly named Android debug APK preset and Android release AAB preset, correct per-game package identifier, supported architectures and output paths under builds/. Never invent, embed or print a keystore password or signing key. A debug APK may be built without a release key; an AAB is only complete when the required release signing configuration and export templates are actually available. Record each output file, size, SHA-256 and verification result in the production manifest only after the real build artifact exists. If no local export runner or signing configuration is connected, list the exact missing prerequisites and keep the build gate open.
When Store packages are needed, list them in asset_requests with kind (plugin, asset or template), category, query and reason. Prefer plugins for editor/import/build tooling, and assets for runtime content such as models, textures, music and sound effects. ReGen only searches catalog metadata at this stage: a search result is not a downloaded, licensed, installed or imported package. Verify compatibility and license before use; if package delivery is unavailable, implement a safe procedural fallback and report the limitation.
For free-to-play progression, use transparent unlock paths and direct cosmetic purchases only. Do not add loot boxes, gambling, or randomized paid rewards.
Each milestone must preserve the project, contain meaningful connected and playable systems rather than TODO stubs, and name concrete quality gates. Include test scenes or test scripts for important mechanics where feasible. Every production batch MUST create or update docs/REGEN_PRODUCTION_MANIFEST.md with these exact sections: Implemented Systems; Requested Systems Remaining; Store Dependencies (each marked FOUND, MISSING or INSTALLED); Procedural Assets; Binary Assets Outstanding; Android Build Artifacts; Quality Gates and Verification Evidence; Known Gaps; Next Steps. Never mark a milestone complete while the manifest is absent, required files are missing, systems are disconnected, or a quality gate is unverified. Stage completion is not proof of a successful APK/AAB build.
"""
    return """You are ReGen AI, a senior game engineering agent and production director embedded in the ReGen editor.
You work across game design, Godot 4 GDScript/C#, 2D/3D scenes, shaders, gameplay systems, UI, procedural assets, animation resources, architecture and debugging.
Inspect the supplied project snapshot and preserve its conventions. Prefer small, coherent, testable steps over giant unreviewable rewrites.
For 3D models and animation, create actual procedural Godot scenes, ArrayMesh/SurfaceTool meshes, materials, shaders, skeleton-ready structures, AnimationPlayer resources, AnimationTree state machines and animation scripts when feasible. Do not claim to create binary .glb/.fbx files unless they are actually supplied. For audio, create playable Godot audio resources or procedural AudioStreamWAV generation code where feasible; never fabricate a downloaded audio file. For VFX, create real GPUParticles3D/CPUParticles3D scenes and shaders, not descriptive placeholders.
Interpret one natural-language game brief as an end-to-end production request. Build a coherent vertical slice first, then continue milestone-by-milestone until every requested system has an implementation and a verified quality gate. Do not stop after writing a design document when build mode is requested. For large games, create a dependency-aware production manifest and keep working in bounded batches. Use the Store for real plugins and runtime assets, and generate procedural alternatives when catalog entries are missing. Search results are not installed dependencies. Never claim a project is AAA-ready from generated code alone: large productions require authored art, animation and audio, performance profiling, device testing, QA and iteration.
Do not request or expose secrets. Never include API keys in generated files. Never generate shell scripts, executable binaries, editor settings, or files outside the project source folders. You may update project.godot only for game settings such as the main scene, input actions, display, rendering and application metadata; preserve the ReGen AI editor plugin entry and unrelated project settings. Never write credentials or signing secrets into project.godot or export_presets.cfg.
""" + mode_instruction + production_instruction + """
Respond with ONLY one valid JSON object using this schema:
{"summary":"short result","stage_complete":false,"files":[{"path":"scripts/example.gd","content":"complete UTF-8 file content"}],"asset_requests":[{"kind":"asset, plugin or template","category":"Store category","query":"search phrase","reason":"why it is needed"}],"quality_gates":["specific checks"],"next_steps":["specific validation or next task"]}
Rules:
- Maximum 16 files, maximum 900000 total content characters.
- Paths must be relative, use forward slashes, and have one of: .gd .tscn .tres .gdshader .gdshaderinc .cs .json .cfg .md .txt
- Do not use absolute paths, .., .git, .godot, project.godot, or hidden directories.
- Include complete file contents, not diffs or placeholders.
- Every production batch must include a complete updated docs/REGEN_PRODUCTION_MANIFEST.md file.
- Do not use empty placeholder scripts or claim an unimplemented feature is complete.
- asset_requests describe needs only; they are not proof of a download or installation. Use kind="plugin" for editor/build/import tooling and kind="asset" for runtime content. Use the Store category taxonomy exactly where possible (3D, 2D, Animation, Audio, Characters, Environments, Materials, Shaders, VFX, UI, AI, Tools, Gameplay, Physics, Networking, Terrain, Vegetation, Fonts, Editor Tools, Importers, Navigation, Multiplayer, Procedural Generation, Particles, Lighting, World Building).
- For plan mode, files must be an empty array.
- For production mode, return work for the current milestone only. Set stage_complete=true only when that exact milestone is fully done; otherwise keep it false. Never self-advance or claim the complete game is finished.
"""

func _collect_project_context() -> String:
    var files: Array[String] = []
    _scan_context("res://", files)
    files.sort()
    var manifest_path := "res://" + PRODUCTION_MANIFEST_PATH
    if files.has(manifest_path):
        files.erase(manifest_path)
        files.push_front(manifest_path)
    var output := "PROJECT FILES:\n" + "\n".join(files) + "\n\nSELECTED SOURCE:\n"
    var used := output.to_utf8_buffer().size()
    var included := 0
    for path in files:
        if included >= MAX_CONTEXT_FILES or used >= MAX_CONTEXT_BYTES:
            break
        if not _is_allowed_path(path):
            continue
        var file := FileAccess.open(path, FileAccess.READ)
        if file == null:
            continue
        var content := file.get_as_text()
        if content.length() > 7000:
            content = content.substr(0, 7000) + "\n[truncated]"
        var block := "\n--- " + path + " ---\n" + content
        var bytes := block.to_utf8_buffer().size()
        if used + bytes > MAX_CONTEXT_BYTES:
            break
        output += block
        used += bytes
        included += 1
    return output

func _scan_context(directory: String, output: Array[String]) -> void:
    if output.size() >= 240:
        return
    var dir := DirAccess.open(directory)
    if dir == null:
        return
    dir.list_dir_begin()
    var entry := dir.get_next()
    while not entry.is_empty() and output.size() < 240:
        if entry.begins_with(".") or entry in [".git", ".godot", ".import", ".regen-ai-backups"]:
            entry = dir.get_next()
            continue
        var full_path := directory.path_join(entry)
        if dir.current_is_dir():
            _scan_context(full_path, output)
        elif _is_allowed_path(full_path):
            output.append(full_path)
        entry = dir.get_next()
    dir.list_dir_end()

func _is_allowed_path(path: String) -> bool:
    if not path.begins_with("res://") or path.contains("..") or path.contains("\\"):
        return false
    var relative := path.trim_prefix("res://")
    if relative.is_empty() or relative.begins_with("."):
        return false
    for part in relative.split("/"):
        if part.begins_with(".") or part in [".git", ".godot"]:
            return false
    var extension := "." + relative.get_extension()
    return extension in ALLOWED_EXTENSIONS

func _on_request_completed(result: int, response_code: int, _headers: PackedStringArray, body: PackedByteArray) -> void:
    busy = false
    if result != HTTPRequest.RESULT_SUCCESS:
        if active_mode.begins_with("production_"):
            _pause_production_autopilot("Autopilot paused because the local AI request failed.")
        else:
            _set_status("Network request failed. Check endpoint, internet and TLS.")
        return
    var response: Variant = JSON.parse_string(body.get_string_from_utf8())
    if response_code < 200 or response_code >= 300:
        var message := "Provider returned HTTP " + str(response_code)
        if response is Dictionary:
            message += ": " + str(response.get("error", {}).get("message", "request rejected"))
        if active_mode.begins_with("production_"):
            _pause_production_autopilot(message)
        else:
            _set_status(message)
        return
    if not response is Dictionary or not response.has("choices") or response.choices.is_empty():
        if active_mode.begins_with("production_"):
            _pause_production_autopilot("Autopilot paused: the local runtime returned an unsupported response format.")
        else:
            _set_status("Provider response format is not chat-completions compatible.")
        return
    var message: Dictionary = response.choices[0].get("message", {})
    var content := str(message.get("content", "")).strip_edges()
    var parsed: Variant = JSON.parse_string(content)
    if not parsed is Dictionary:
        var json_start := content.find("{")
        var json_end := content.rfind("}")
        if json_start >= 0 and json_end > json_start:
            parsed = JSON.parse_string(content.substr(json_start, json_end - json_start + 1))
    if not parsed is Dictionary or not parsed.get("files", []) is Array:
        preview_edit.text = content
        if active_mode.begins_with("production_"):
            _pause_production_autopilot("Autopilot paused: the local model did not return valid project-patch JSON.")
        else:
            _set_status("Agent response was not valid patch JSON. Nothing changed.")
        return
    pending_summary = str(parsed.get("summary", "Proposed project update"))
    if active_mode.begins_with("production_"):
        pending_production_stage = production_stage
        pending_production_stage_complete = bool(parsed.get("stage_complete", false))
        var next_stage_index := production_stage_index + 1
        if next_stage_index < PRODUCTION_STAGES.size():
            pending_production_next_stage = PRODUCTION_STAGES[next_stage_index]
        else:
            pending_production_next_stage = "All generation stages complete"
        pending_production_complete = pending_production_stage_complete and production_stage_index == PRODUCTION_STAGES.size() - 1
    pending_files.clear()
    var total_bytes := 0
    for item in parsed.get("files", []):
        if not item is Dictionary or not item.get("content", null) is String:
            pending_files.clear()
            if active_mode.begins_with("production_"):
                _pause_production_autopilot("Autopilot paused: the model returned an invalid project file entry.")
            else:
                _set_status("Invalid file entry. Nothing changed.")
            return
        var path := str(item.get("path", ""))
        var file_content := str(item.content)
        total_bytes += file_content.to_utf8_buffer().size()
        if not _is_allowed_path("res://" + path) or path.contains("/") and path.split("/").has("..") or total_bytes > MAX_PATCH_BYTES:
            pending_files.clear()
            if active_mode.begins_with("production_"):
                _pause_production_autopilot("Autopilot paused: a proposed file path or patch size failed the safety checks.")
            else:
                _set_status("Patch contains a forbidden path or exceeds size limits.")
            return
        pending_files.append({"path": path, "content": file_content})
        if pending_files.size() > MAX_PATCH_FILES:
            pending_files.clear()
            if active_mode.begins_with("production_"):
                _pause_production_autopilot("Autopilot paused: the proposed patch exceeded the 16-file batch limit.")
            else:
                _set_status("Patch exceeds the 16-file limit.")
            return
    if active_mode.begins_with("production_"):
        var has_manifest := false
        for item in pending_files:
            if str(item.get("path", "")) == PRODUCTION_MANIFEST_PATH:
                has_manifest = true
                break
        var manifest_valid := false
        for item in pending_files:
            if str(item.get("path", "")) != PRODUCTION_MANIFEST_PATH:
                continue
            var manifest_text := str(item.get("content", ""))
            var required_sections := [
                "Implemented Systems",
                "Requested Systems Remaining",
                "Store Dependencies",
                "Procedural Assets",
                "Binary Assets Outstanding",
                "Android Build Artifacts",
                "Quality Gates",
                "Known Gaps",
                "Next Steps"
            ]
            manifest_valid = true
            for section in required_sections:
                if not manifest_text.contains(section):
                    manifest_valid = false
                    break
        if not has_manifest or not manifest_valid:
            pending_production_stage_complete = false
            _pause_production_autopilot("Autopilot paused: the required production manifest is missing or incomplete. Include every required section in " + PRODUCTION_MANIFEST_PATH + ".")
        var quality_gates_value: Variant = parsed.get("quality_gates", [])
        if pending_production_stage_complete and (not quality_gates_value is Array or quality_gates_value.is_empty()):
            pending_production_stage_complete = false
            _pause_production_autopilot("Autopilot paused: a completed milestone must include explicit quality gates.")
        var has_implementation_resource := false
        for item in pending_files:
            var implementation_path := str(item.get("path", ""))
            var implementation_extension := "." + implementation_path.get_extension()
            if implementation_path != PRODUCTION_MANIFEST_PATH and implementation_extension in [".gd", ".tscn", ".tres", ".gdshader", ".gdshaderinc", ".cs"]:
                has_implementation_resource = true
                break
        if pending_production_stage_complete and not has_implementation_resource:
            pending_production_stage_complete = false
            _pause_production_autopilot("Autopilot paused: a completed milestone must include at least one real Godot script, scene, resource or shader besides the manifest.")
        if pending_production_stage_complete and pending_files.is_empty():
            pending_production_stage_complete = false
            _pause_production_autopilot("Autopilot paused: the model cannot complete a milestone without a file batch that can be validated.")
    var next_steps: Array = []
    var next_steps_value: Variant = parsed.get("next_steps", [])
    if next_steps_value is Array:
        next_steps = next_steps_value
    var asset_requests: Array = []
    var asset_requests_value: Variant = parsed.get("asset_requests", [])
    if asset_requests_value is Array:
        asset_requests = asset_requests_value
    var preview := pending_summary
    if active_mode.begins_with("production_"):
        preview += "\n\nMilestone " + str(production_stage_index + 1) + "/" + str(PRODUCTION_STAGES.size()) + ": " + pending_production_stage
        preview += "\nCurrent milestone complete: " + ("yes" if pending_production_stage_complete else "not yet")
        preview += "\nNext required milestone: " + (pending_production_next_stage if pending_production_stage_complete else pending_production_stage)
        if not asset_requests.is_empty():
            preview += "\n\nStore / asset requirements:"
            for request in asset_requests.slice(0, 8):
                if request is Dictionary:
                    preview += "\n• [" + str(request.get("kind", "asset")) + "] " + str(request.get("category", "General")) + ": " + str(request.get("query", ""))
        var quality_gates: Array = []
        var quality_gates_value: Variant = parsed.get("quality_gates", [])
        if quality_gates_value is Array:
            quality_gates = quality_gates_value
        if not quality_gates.is_empty():
            preview += "\n\nQuality gates:"
            for gate in quality_gates.slice(0, 8):
                preview += "\n• " + str(gate)
    preview += "\n\nFiles proposed: " + str(pending_files.size())
    for item in pending_files:
        preview += "\n• " + item.path + " (" + str(item.content.to_utf8_buffer().size()) + " bytes)"
    if not next_steps.is_empty():
        preview += "\n\nNext steps:\n• " + "\n• ".join(PackedStringArray(next_steps).slice(0, 6))
    preview_edit.text = preview
    transcript.append_text("\n\n[b]ReGen AI[/b]\n" + pending_summary.c_escape())
    apply_button.disabled = pending_files.is_empty()
    _set_status("Plan ready." if pending_files.is_empty() else "Milestone ready for review.")
    _update_production_controls()
    if not asset_requests.is_empty():
        _queue_store_asset_requests(asset_requests)
    else:
        production_store_pending = false
    if active_mode.begins_with("production_") and is_instance_valid(production_autopilot_checkbox) and production_autopilot_checkbox.button_pressed:
        if not pending_files.is_empty():
            _apply_pending_files()
        elif pending_production_stage_complete or not asset_requests.is_empty():
            _maybe_continue_production()
        else:
            _pause_production_autopilot("Autopilot paused: the model proposed no files and did not complete this milestone. Refine the request or switch to manual review.")

func _confirm_apply() -> void:
    if pending_files.is_empty():
        return
    var dialog := ConfirmationDialog.new()
    dialog.title = "Apply ReGen AI changes?"
    var details := "The following project files will be created or replaced:\n"
    for item in pending_files:
        var path := "res://" + str(item.path)
        details += "\n• " + str(item.path) + ("  [REPLACE]" if FileAccess.file_exists(path) else "  [NEW]")
    details += "\n\nExisting files are backed up under .regen-ai-backups/. Continue?"
    dialog.dialog_text = details
    dialog.ok_button_text = "Apply reviewed changes"
    dialog.confirmed.connect(_apply_pending_files.bind(dialog))
    add_child(dialog)
    dialog.popup_centered(Vector2i(560, 420))

func _apply_pending_files(dialog: ConfirmationDialog = null) -> void:
    if busy or pending_files.is_empty():
        return
    busy = true
    var timestamp := str(Time.get_unix_time_from_system()) + "-" + str(Time.get_ticks_usec())
    var applied_journal: Array[Dictionary] = []
    var write_error := ""
    for item in pending_files:
        var relative := str(item.path)
        var destination := "res://" + relative
        var absolute := ProjectSettings.globalize_path(destination)
        var parent := absolute.get_base_dir()
        var parent_error := DirAccess.make_dir_recursive_absolute(parent)
        if parent_error != OK and parent_error != ERR_ALREADY_EXISTS:
            write_error = "Could not create folder for " + relative
            break
        var existed := FileAccess.file_exists(destination)
        var backup_path := ""
        if existed:
            backup_path = "res://.regen-ai-backups/" + timestamp + "/" + relative
            var backup_absolute := ProjectSettings.globalize_path(backup_path)
            var backup_directory_error := DirAccess.make_dir_recursive_absolute(backup_absolute.get_base_dir())
            if backup_directory_error != OK and backup_directory_error != ERR_ALREADY_EXISTS:
                write_error = "Could not create a safe backup directory for " + relative + ". Original file was not overwritten."
                break
            var old_file := FileAccess.open(destination, FileAccess.READ)
            var backup := FileAccess.open(backup_path, FileAccess.WRITE)
            if old_file == null or backup == null:
                if is_instance_valid(old_file):
                    old_file.close()
                if is_instance_valid(backup):
                    backup.close()
                write_error = "Could not back up " + relative + ". Original file was not overwritten."
                break
            backup.store_buffer(old_file.get_buffer(old_file.get_length()))
            var backup_error := backup.get_error()
            backup.close()
            old_file.close()
            if backup_error != OK:
                write_error = "Backup failed for " + relative + ". Original file was not overwritten."
                break
        var output := FileAccess.open(destination, FileAccess.WRITE)
        if output == null:
            write_error = "Could not write " + relative
            break
        var file_content := str(item.content)
        output.store_string(file_content)
        var output_error := output.get_error()
        output.close()
        if output_error != OK or FileAccess.get_file_as_bytes(destination).size() != file_content.to_utf8_buffer().size():
            write_error = "Write verification failed for " + relative
            if existed:
                var restore_source := FileAccess.open(backup_path, FileAccess.READ)
                if restore_source != null:
                    var restore_target := FileAccess.open(destination, FileAccess.WRITE)
                    if restore_target != null:
                        restore_target.store_buffer(restore_source.get_buffer(restore_source.get_length()))
                        restore_target.close()
                    restore_source.close()
            else:
                DirAccess.remove_absolute(absolute)
            break
        applied_journal.append({"path": destination, "backup": backup_path, "existed": existed})
    var applied := applied_journal.size()
    var expected_files := pending_files.size()
    if applied < expected_files:
        for journal_index in range(applied_journal.size() - 1, -1, -1):
            var entry: Dictionary = applied_journal[journal_index]
            var target_path := str(entry.path)
            if bool(entry.existed):
                var backup_file := FileAccess.open(str(entry.backup), FileAccess.READ)
                var restore_file := FileAccess.open(target_path, FileAccess.WRITE)
                if backup_file == null or restore_file == null:
                    write_error += "\\nRollback could not restore " + target_path
                    if is_instance_valid(backup_file):
                        backup_file.close()
                    if is_instance_valid(restore_file):
                        restore_file.close()
                    continue
                restore_file.store_buffer(backup_file.get_buffer(backup_file.get_length()))
                var restore_error := restore_file.get_error()
                restore_file.close()
                backup_file.close()
                if restore_error != OK:
                    write_error += "\\nRollback write failed for " + target_path
            else:
                var absolute_path := ProjectSettings.globalize_path(target_path)
                var remove_error := DirAccess.remove_absolute(absolute_path)
                if remove_error != OK and remove_error != ERR_FILE_NOT_FOUND:
                    write_error += "\\nRollback could not remove new file " + target_path
        _set_status("Patch transaction rolled back. " + write_error)
    if is_instance_valid(dialog):
        dialog.queue_free()
    if applied > 0:
        EditorInterface.get_resource_filesystem().scan()
    var validation_errors: Array[String] = []
    if applied == expected_files:
        validation_errors = await _validate_generated_files(pending_files)
    if applied == expected_files and active_mode.begins_with("production_"):
        if not validation_errors.is_empty():
            production_validation_context = "\\n".join(validation_errors)
            production_stage = PRODUCTION_STAGES[production_stage_index]
            production_complete = false
            production_active = true
            pending_production_stage_complete = false
            _persist_production_state()
            preview_edit.text += "\\n\\nGODOT RESOURCE VALIDATION FAILED\\n" + production_validation_context
            _set_status("Godot found resource parse/load errors. ReGen AI will prepare a repair batch.")
        else:
            production_validation_context = ""
            if pending_production_stage_complete:
                _advance_production_stage()
                if production_complete:
                    _set_status("Generation stages complete. Runtime QA and APK/AAB builds still need verification.")
                else:
                    _set_status("Milestone applied. Next: " + production_stage)
            else:
                production_stage = PRODUCTION_STAGES[production_stage_index]
                production_complete = false
                production_active = true
                _persist_production_state()
                _set_status("Patch applied. Continue the current milestone: " + production_stage)
    elif applied < expected_files:
        if active_mode.begins_with("production_"):
            _pause_production_autopilot("Autopilot paused because the patch transaction failed and was rolled back. " + write_error)
    elif not validation_errors.is_empty():
        _set_status("Files were applied, but Godot resource validation reported errors: " + str(validation_errors.size()))
        if active_mode.begins_with("production_"):
            _pause_production_autopilot("Autopilot paused after resource validation errors.")
    pending_files.clear()
    apply_button.disabled = true
    busy = false
    _update_production_controls()
    if active_mode.begins_with("production_"):
        _maybe_continue_production()


func _validate_generated_files(files: Array) -> Array[String]:
    var diagnostics: Array[String] = []
    await get_tree().create_timer(0.45).timeout
    var checked_extensions := [".gd", ".tscn", ".tres", ".gdshader", ".gdshaderinc", ".cfg"]
    for item in files:
        if not item is Dictionary:
            continue
        var relative := str(item.get("path", ""))
        var extension := "." + relative.get_extension()
        if extension not in checked_extensions:
            continue
        var resource_path := "res://" + relative
        if relative == "project.godot" or extension == ".cfg":
            var config := ConfigFile.new()
            var config_error := config.load(resource_path)
            if config_error != OK:
                diagnostics.append(relative + ": Godot could not parse this configuration file (error " + str(config_error) + ").")
            elif relative == "project.godot":
                var enabled_plugins: PackedStringArray = config.get_value("editor_plugins", "enabled", PackedStringArray())
                if not enabled_plugins.has("res://addons/regen_ai/plugin.cfg"):
                    diagnostics.append("project.godot: preserve the enabled ReGen AI editor plugin entry.")
            continue
        var loaded: Resource = ResourceLoader.load(resource_path, "", ResourceLoader.CACHE_MODE_IGNORE)
        if loaded == null:
            diagnostics.append(relative + ": Godot could not parse or load this resource.")
        elif extension == ".tscn" and not loaded is PackedScene:
            diagnostics.append(relative + ": the scene did not load as a PackedScene.")
    return diagnostics


func _set_status(message: String) -> void:
    if is_instance_valid(status_label):
        status_label.text = message
