function safeTitle(value) {
  if (typeof value !== "string" || !value.trim() || value.length > 80 || /[\r\n\0]/.test(value)) throw new Error("Game title must contain 1 to 80 printable characters.");
  return value.trim();
}
export function createGameTemplate({ title, perspective = "3d", platform = "desktop" }) {
  const name = safeTitle(title);
  if (!["2d", "3d"].includes(perspective)) throw new Error("Starter template supports 2D or 3D.");
  if (!["desktop", "android", "ios", "web", "desktop-and-mobile"].includes(platform)) throw new Error("Unsupported target platform.");
  const mainScene = perspective === "2d" ? "res://scenes/Main2D.tscn" : "res://scenes/Main3D.tscn";
  const project = `config_version=5

[application]

config/name=${JSON.stringify(name)}
run/main_scene=${JSON.stringify(mainScene)}

[display]

window/size/viewport_width=960
window/size/viewport_height=540
window/stretch/mode="canvas_items"

[rendering]

renderer/rendering_method="gl_compatibility"
renderer/rendering_method.mobile="gl_compatibility"
textures/default_filters/use_nearest_mipmap_filter=false

[editor_plugins]

enabled=PackedStringArray("res://addons/regen_ai/plugin.cfg")
`;
  const scenePath = perspective === "2d" ? "scenes/Main2D.tscn" : "scenes/Main3D.tscn";
  const scriptPath = perspective === "2d" ? "scripts/main_2d.gd" : "scripts/main_3d.gd";
  const scene = `[gd_scene load_steps=2 format=3]

[ext_resource type="Script" path="res://${scriptPath}" id="1_main"]

[node name="Main" type="${perspective === "2d" ? "Node2D" : "Node3D"}"]
script = ExtResource("1_main")
`;
  const script2d = `extends Node2D

var player_position := Vector2.ZERO
const PLAYER_SPEED := 260.0

func _ready() -> void:
    player_position = get_viewport_rect().size * 0.5
    _create_touch_controls()

func _create_touch_controls() -> void:
    if not (OS.has_feature("android") or OS.has_feature("ios")):
        return
    var layer := CanvasLayer.new()
    var overlay := Control.new()
    overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    layer.add_child(overlay)
    add_child(layer)
    var viewport_size := get_viewport_rect().size
    _add_action_button(overlay, "↑", "ui_up", Vector2(88, viewport_size.y - 174))
    _add_action_button(overlay, "←", "ui_left", Vector2(28, viewport_size.y - 116))
    _add_action_button(overlay, "→", "ui_right", Vector2(148, viewport_size.y - 116))
    _add_action_button(overlay, "↓", "ui_down", Vector2(88, viewport_size.y - 58))

func _add_action_button(parent: Control, label_text: String, action: StringName, button_position: Vector2) -> void:
    var button := Button.new()
    button.text = label_text
    button.position = button_position
    button.size = Vector2(58, 58)
    button.custom_minimum_size = Vector2(58, 58)
    button.focus_mode = Control.FOCUS_NONE
    button.modulate = Color(1, 1, 1, 0.78)
    button.button_down.connect(_press_action.bind(action))
    button.button_up.connect(_release_action.bind(action))
    parent.add_child(button)

func _press_action(action: StringName) -> void:
    Input.action_press(action)

func _release_action(action: StringName) -> void:
    Input.action_release(action)

func _process(delta: float) -> void:
    var direction := Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down")
    player_position += direction * PLAYER_SPEED * delta
    var bounds := get_viewport_rect().size
    player_position = player_position.clamp(Vector2(24, 24), bounds - Vector2(24, 24))
    queue_redraw()

func _draw() -> void:
    var bounds := get_viewport_rect().size
    draw_rect(Rect2(Vector2.ZERO, bounds), Color("#111827"))
    for x in range(0, int(bounds.x), 48):
        draw_line(Vector2(x, 0), Vector2(x, bounds.y), Color(0.18, 0.23, 0.31, 0.55), 1.0)
    for y in range(0, int(bounds.y), 48):
        draw_line(Vector2(0, y), Vector2(bounds.x, y), Color(0.18, 0.23, 0.31, 0.55), 1.0)
    draw_circle(player_position, 22.0, Color("#56c8a5"))
    draw_arc(player_position, 27.0, 0.0, TAU, 48, Color("#d8fff2"), 2.0)
    draw_string(ThemeDB.fallback_font, Vector2(22, 34), "ReGen 2D starter  |  WASD / Arrow keys to move", HORIZONTAL_ALIGNMENT_LEFT, -1, 17, Color("#e8eef7"))
`;
  const script3d = `extends Node3D

const MOVE_SPEED := 5.8
const JUMP_VELOCITY := 5.2
const MOUSE_SENSITIVITY := 0.0025

var player: CharacterBody3D
var camera_pivot: Node3D
var camera: Camera3D

func _ready() -> void:
    _create_environment()
    _create_level()
    _create_player()
    _create_hud()
    _create_touch_controls()

func _create_environment() -> void:
    var world := WorldEnvironment.new()
    var environment := Environment.new()
    environment.background_mode = Environment.BG_COLOR
    environment.background_color = Color("#101827")
    environment.ambient_light_source = Environment.AMBIENT_SOURCE_COLOR
    environment.ambient_light_color = Color("#a8bdd8")
    environment.ambient_light_energy = 0.55
    environment.tonemap_mode = Environment.TONE_MAPPER_FILMIC
    world.environment = environment
    add_child(world)

    var sun := DirectionalLight3D.new()
    sun.rotation_degrees = Vector3(-52, -28, 0)
    sun.light_energy = 1.35
    sun.shadow_enabled = true
    add_child(sun)

func _create_level() -> void:
    var floor := StaticBody3D.new()
    floor.name = "Ground"
    floor.position.y = -0.15
    var floor_mesh := MeshInstance3D.new()
    var box := BoxMesh.new()
    box.size = Vector3(32, 0.3, 32)
    floor_mesh.mesh = box
    var floor_material := StandardMaterial3D.new()
    floor_material.albedo_color = Color("#26364b")
    floor_material.roughness = 0.86
    floor_mesh.material_override = floor_material
    floor.add_child(floor_mesh)

    var floor_collision := CollisionShape3D.new()
    var floor_shape := BoxShape3D.new()
    floor_shape.size = box.size
    floor_collision.shape = floor_shape
    floor.add_child(floor_collision)
    add_child(floor)

    for index in range(6):
        var marker := MeshInstance3D.new()
        var pillar := BoxMesh.new()
        pillar.size = Vector3(0.55, 1.0 + float(index % 3) * 0.35, 0.55)
        marker.mesh = pillar
        marker.position = Vector3(-5.0 + float(index) * 2.0, pillar.size.y * 0.5, -4.0)
        var material := StandardMaterial3D.new()
        material.albedo_color = Color("#344d67") if index % 2 == 0 else Color("#3d5d70")
        material.roughness = 0.62
        marker.material_override = material
        add_child(marker)

func _create_player() -> void:
    player = CharacterBody3D.new()
    player.name = "Player"
    player.position = Vector3(0, 0.02, 2)

    var collision := CollisionShape3D.new()
    var capsule_shape := CapsuleShape3D.new()
    capsule_shape.radius = 0.42
    capsule_shape.height = 1.8
    collision.shape = capsule_shape
    collision.position.y = 0.9
    player.add_child(collision)

    var body_mesh := MeshInstance3D.new()
    var capsule_mesh := CapsuleMesh.new()
    capsule_mesh.radius = 0.42
    capsule_mesh.height = 1.8
    body_mesh.mesh = capsule_mesh
    body_mesh.position.y = 0.9
    var body_material := StandardMaterial3D.new()
    body_material.albedo_color = Color("#56c8a5")
    body_material.metallic = 0.08
    body_material.roughness = 0.34
    body_mesh.material_override = body_material
    player.add_child(body_mesh)

    camera_pivot = Node3D.new()
    camera_pivot.name = "CameraPivot"
    camera_pivot.position.y = 1.35
    camera = Camera3D.new()
    camera.name = "FollowCamera"
    camera.position = Vector3(0, 1.2, 6.2)
    camera.rotation_degrees.x = -10
    camera.current = true
    camera_pivot.add_child(camera)

    add_child(player)
    add_child(camera_pivot)
    camera_pivot.global_position = player.global_position + Vector3(0, 1.35, 0)

func _create_hud() -> void:
    var layer := CanvasLayer.new()
    var label := Label.new()
    label.text = "ReGen 3D Starter   |   WASD / Arrows: move   Space: jump   Right mouse or right-side touch: orbit"
    label.position = Vector2(20, 18)
    label.add_theme_font_size_override("font_size", 16)
    label.add_theme_color_override("font_color", Color("#e8eef7"))
    layer.add_child(label)
    add_child(layer)

func _unhandled_input(event: InputEvent) -> void:
    if event is InputEventMouseMotion and Input.mouse_mode == Input.MOUSE_MODE_CAPTURED:
        camera_pivot.rotation.y -= event.relative.x * MOUSE_SENSITIVITY
        camera_pivot.rotation.x = clampf(
            camera_pivot.rotation.x - event.relative.y * MOUSE_SENSITIVITY,
            deg_to_rad(-55.0),
            deg_to_rad(35.0)
        )
    elif event is InputEventMouseButton and event.pressed:
        if event.button_index == MOUSE_BUTTON_RIGHT:
            Input.mouse_mode = Input.MOUSE_MODE_CAPTURED
    elif event is InputEventScreenDrag and event.position.x > get_viewport_rect().size.x * 0.45:
        camera_pivot.rotation.y -= event.relative.x * MOUSE_SENSITIVITY
        camera_pivot.rotation.x = clampf(
            camera_pivot.rotation.x - event.relative.y * MOUSE_SENSITIVITY,
            deg_to_rad(-55.0),
            deg_to_rad(35.0)
        )
    elif event is InputEventKey and event.pressed and event.keycode == KEY_ESCAPE:
        Input.mouse_mode = Input.MOUSE_MODE_VISIBLE

func _create_touch_controls() -> void:
    if not (OS.has_feature("android") or OS.has_feature("ios")):
        return
    var layer := CanvasLayer.new()
    var overlay := Control.new()
    overlay.set_anchors_and_offsets_preset(Control.PRESET_FULL_RECT)
    layer.add_child(overlay)
    add_child(layer)
    var viewport_size := get_viewport_rect().size
    _add_action_button(overlay, "↑", "ui_up", Vector2(88, viewport_size.y - 174))
    _add_action_button(overlay, "←", "ui_left", Vector2(28, viewport_size.y - 116))
    _add_action_button(overlay, "→", "ui_right", Vector2(148, viewport_size.y - 116))
    _add_action_button(overlay, "↓", "ui_down", Vector2(88, viewport_size.y - 58))
    _add_action_button(overlay, "JUMP", "ui_accept", Vector2(viewport_size.x - 104, viewport_size.y - 112), Vector2(76, 76))

func _add_action_button(parent: Control, label_text: String, action: StringName, button_position: Vector2, button_size: Vector2 = Vector2(58, 58)) -> void:
    var button := Button.new()
    button.text = label_text
    button.position = button_position
    button.size = button_size
    button.custom_minimum_size = button_size
    button.focus_mode = Control.FOCUS_NONE
    button.modulate = Color(1, 1, 1, 0.78)
    button.button_down.connect(_press_action.bind(action))
    button.button_up.connect(_release_action.bind(action))
    parent.add_child(button)

func _press_action(action: StringName) -> void:
    Input.action_press(action)

func _release_action(action: StringName) -> void:
    Input.action_release(action)

func _physics_process(delta: float) -> void:
    if not is_instance_valid(player):
        return

    var input := Input.get_vector("ui_left", "ui_right", "ui_up", "ui_down")
    camera_pivot.global_position = player.global_position + Vector3(0, 1.35, 0)
    var forward := -camera_pivot.global_transform.basis.z
    var right := camera_pivot.global_transform.basis.x
    forward.y = 0.0
    right.y = 0.0
    forward = forward.normalized()
    right = right.normalized()
    var direction := (right * input.x + forward * -input.y).normalized()

    if direction.length_squared() > 0.001:
        player.velocity.x = direction.x * MOVE_SPEED
        player.velocity.z = direction.z * MOVE_SPEED
        var target_yaw := atan2(-direction.x, -direction.z)
        player.rotation.y = lerp_angle(player.rotation.y, target_yaw, delta * 10.0)
    else:
        player.velocity.x = move_toward(player.velocity.x, 0.0, MOVE_SPEED * 7.0 * delta)
        player.velocity.z = move_toward(player.velocity.z, 0.0, MOVE_SPEED * 7.0 * delta)

    if not player.is_on_floor():
        player.velocity += player.get_gravity() * delta
    elif Input.is_action_just_pressed("ui_accept"):
        player.velocity.y = JUMP_VELOCITY

    player.move_and_slide()
`;

  const mobileTarget = platform === "android" || platform === "ios" || platform === "desktop-and-mobile";
  const controls = perspective === "2d"
    ? (mobileTarget ? "Use WASD or arrow keys on desktop, or the on-screen D-pad on Android/iOS." : "Use WASD or the arrow keys to move.")
    : (mobileTarget
      ? "Use WASD or arrow keys and Space on desktop. Android/iOS includes a touch D-pad and jump button; drag the right side to orbit the camera."
      : "Use WASD or arrow keys to move, Space to jump, hold the right mouse button to orbit the camera, and press Esc to release the mouse.");
  return [
    { path: "project.godot", content: project },
    { path: scenePath, content: scene },
    { path: scriptPath, content: perspective === "2d" ? script2d : script3d },
    { path: "README-ReGen-Starter.md", content: "# " + name + "\n\nGenerated by ReGen MCP.\n\n- Perspective: " + perspective + "\n- Target: " + platform + "\n- Main scene: " + mainScene + "\n\nOpen this folder in ReGen, then run the project. " + controls + "\n\nReGen AI is available in the bottom panel. Configure an OpenAI-compatible endpoint or a local model endpoint to use project-aware assistance.\n" },
    { path: "addons/regen_ai/plugin.cfg", content: `[plugin]\n\nname="ReGen AI"\ndescription="Project-aware AI assistant for planning, creating, reviewing and iterating on game projects."\nauthor="ReGen"\nversion="0.1.0"\nscript="plugin.gd"\n` },
    { path: "addons/regen_ai/plugin.gd", content: "@tool\nextends EditorPlugin\n\nconst CONFIG_PATH := \"user://regen_ai.cfg\"\nconst MAX_CONTEXT_FILES := 18\nconst MAX_CONTEXT_BYTES := 90000\nconst MAX_PATCH_FILES := 16\nconst MAX_PATCH_BYTES := 900000\nconst ALLOWED_EXTENSIONS := [\".gd\", \".tscn\", \".tres\", \".gdshader\", \".gdshaderinc\", \".cs\", \".json\", \".cfg\", \".md\", \".txt\"]\n\nvar http: HTTPRequest\nvar panel_root: Control\nvar endpoint_edit: LineEdit\nvar model_edit: LineEdit\nvar key_edit: LineEdit\nvar prompt_edit: TextEdit\nvar transcript: RichTextLabel\nvar preview_edit: TextEdit\nvar status_label: Label\nvar apply_button: Button\nvar pending_files: Array[Dictionary] = []\nvar pending_summary := \"\"\nvar busy := false\n\nfunc _enter_tree() -> void:\n    panel_root = _build_panel()\n    add_control_to_bottom_panel(panel_root, \"ReGen AI\")\n    http = HTTPRequest.new()\n    http.timeout = 180.0\n    add_child(http)\n    http.request_completed.connect(_on_request_completed)\n    _load_config()\n\nfunc _exit_tree() -> void:\n    if is_instance_valid(http):\n        http.cancel_request()\n    if is_instance_valid(panel_root):\n        remove_control_from_bottom_panel(panel_root)\n        panel_root.queue_free()\n\n\nfunc _build_panel() -> Control:\n    var root := VBoxContainer.new()\n    root.name = \"ReGenAI\"\n    root.size_flags_vertical = Control.SIZE_EXPAND_FILL\n    root.size_flags_horizontal = Control.SIZE_EXPAND_FILL\n    root.add_theme_constant_override(\"separation\", 8)\n\n    var heading := Label.new()\n    heading.text = \"ReGen AI  /  Project Agent\"\n    heading.add_theme_font_size_override(\"font_size\", 18)\n    root.add_child(heading)\n\n    var endpoint_row := HBoxContainer.new()\n    endpoint_edit = LineEdit.new()\n    endpoint_edit.placeholder_text = \"OpenAI-compatible endpoint\"\n    endpoint_edit.text = \"https://api.openai.com/v1/chat/completions\"\n    endpoint_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL\n    endpoint_row.add_child(endpoint_edit)\n    root.add_child(endpoint_row)\n\n    var credentials := HBoxContainer.new()\n    model_edit = LineEdit.new()\n    model_edit.placeholder_text = \"Model ID\"\n    model_edit.text = \"gpt-4.1\"\n    model_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL\n    credentials.add_child(model_edit)\n    key_edit = LineEdit.new()\n    key_edit.placeholder_text = \"API key (stored locally)\"\n    key_edit.secret = true\n    key_edit.size_flags_horizontal = Control.SIZE_EXPAND_FILL\n    credentials.add_child(key_edit)\n    root.add_child(credentials)\n\n    var save_row := HBoxContainer.new()\n    var save_button := Button.new()\n    save_button.text = \"Save connection\"\n    save_button.pressed.connect(_save_config)\n    save_row.add_child(save_button)\n    status_label = Label.new()\n    status_label.text = \"Not connected\"\n    status_label.size_flags_horizontal = Control.SIZE_EXPAND_FILL\n    status_label.horizontal_alignment = HORIZONTAL_ALIGNMENT_RIGHT\n    save_row.add_child(status_label)\n    root.add_child(save_row)\n\n    var separator := HSeparator.new()\n    root.add_child(separator)\n\n    transcript = RichTextLabel.new()\n    transcript.bbcode_enabled = true\n    transcript.fit_content = true\n    transcript.scroll_following = true\n    transcript.size_flags_vertical = Control.SIZE_EXPAND_FILL\n    transcript.custom_minimum_size.y = 110\n    transcript.text = \"[b]ReGen AI[/b]\\nDescribe a feature, system, level, character, animation or bug. The agent reads relevant project files and proposes a reviewed patch.\"\n    root.add_child(transcript)\n\n    prompt_edit = TextEdit.new()\n    prompt_edit.custom_minimum_size.y = 90\n    prompt_edit.placeholder_text = \"Example: Build a third-person combat prototype with lock-on, combo states, enemy AI and mobile controls...\"\n    root.add_child(prompt_edit)\n\n    var actions := HBoxContainer.new()\n    var plan_button := Button.new()\n    plan_button.text = \"Plan\"\n    plan_button.pressed.connect(_submit.bind(\"plan\"))\n    actions.add_child(plan_button)\n    var build_button := Button.new()\n    build_button.text = \"Build / Iterate\"\n    build_button.pressed.connect(_submit.bind(\"build\"))\n    actions.add_child(build_button)\n    root.add_child(actions)\n\n    preview_edit = TextEdit.new()\n    preview_edit.custom_minimum_size.y = 130\n    preview_edit.editable = false\n    preview_edit.placeholder_text = \"The agent's proposed changes will appear here for review.\"\n    root.add_child(preview_edit)\n\n    apply_button = Button.new()\n    apply_button.text = \"Review and apply file changes\"\n    apply_button.disabled = true\n    apply_button.pressed.connect(_confirm_apply)\n    root.add_child(apply_button)\n\n    var note := Label.new()\n    note.text = \"Changes are not applied automatically. API credentials stay in this editor's user config.\"\n    note.autowrap_mode = TextServer.AUTOWRAP_WORD_SMART\n    note.add_theme_color_override(\"font_color\", Color(0.68, 0.72, 0.78))\n    root.add_child(note)\n    return root\n\nfunc _load_config() -> void:\n    var config := ConfigFile.new()\n    if config.load(CONFIG_PATH) != OK:\n        return\n    endpoint_edit.text = str(config.get_value(\"provider\", \"endpoint\", endpoint_edit.text))\n    model_edit.text = str(config.get_value(\"provider\", \"model\", model_edit.text))\n    key_edit.text = str(config.get_value(\"provider\", \"api_key\", \"\"))\n\nfunc _save_config() -> bool:\n    var endpoint := endpoint_edit.text.strip_edges()\n    if not (endpoint.begins_with(\"https://\") or endpoint.begins_with(\"http://127.0.0.1\") or endpoint.begins_with(\"http://localhost\")):\n        _set_status(\"Use HTTPS or a localhost endpoint.\")\n        return false\n    var config := ConfigFile.new()\n    config.set_value(\"provider\", \"endpoint\", endpoint)\n    config.set_value(\"provider\", \"model\", model_edit.text.strip_edges())\n    config.set_value(\"provider\", \"api_key\", key_edit.text)\n    var error := config.save(CONFIG_PATH)\n    _set_status(\"Connection settings saved locally.\" if error == OK else \"Could not save settings.\")\n    return error == OK\n\nfunc _submit(mode: String) -> void:\n    if busy:\n        return\n    var task := prompt_edit.text.strip_edges()\n    if task.is_empty():\n        _set_status(\"Describe what you want the agent to do.\")\n        return\n    if endpoint_edit.text.strip_edges().is_empty() or model_edit.text.strip_edges().is_empty():\n        _set_status(\"Configure an endpoint and model first.\")\n        return\n    if not _save_config():\n        return\n    var context := _collect_project_context()\n    var system_prompt := _build_system_prompt(mode)\n    var user_prompt := \"USER TASK:\\n\" + task + \"\\n\\nPROJECT CONTEXT (bounded text snapshot):\\n\" + context\n    var payload := {\n        \"model\": model_edit.text.strip_edges(),\n        \"temperature\": 0.2,\n        \"messages\": [\n            {\"role\": \"system\", \"content\": system_prompt},\n            {\"role\": \"user\", \"content\": user_prompt}\n        ]\n    }\n    var headers := PackedStringArray([\"Content-Type: application/json\"])\n    if not key_edit.text.is_empty():\n        headers.append(\"Authorization: Bearer \" + key_edit.text)\n    var url := endpoint_edit.text.strip_edges()\n    busy = true\n    apply_button.disabled = true\n    _set_status(\"Agent is analysing the project...\")\n    transcript.append_text(\"\\n\\n[b]You[/b]\\n\" + task.c_escape())\n    var error := http.request(url, headers, HTTPClient.METHOD_POST, JSON.stringify(payload))\n    if error != OK:\n        busy = false\n        _set_status(\"Could not start request. Check endpoint and network.\")\n\nfunc _build_system_prompt(mode: String) -> String:\n    var mode_instruction := \"Create a technical plan only. Return an empty files array.\" if mode == \"plan\" else \"Implement the task as a cohesive patch. Return complete file contents for every changed or new file.\"\n    return \"\"\"You are ReGen AI, a senior game engineering agent embedded in the ReGen editor.\nYou work across game design, Godot 4 GDScript/C#, 2D/3D scenes, shaders, gameplay systems, UI, procedural assets, animation resources, architecture and debugging.\nYou must inspect the supplied project snapshot and preserve its conventions. Prefer small, coherent, testable steps over giant unreviewable rewrites.\nFor 3D models and animation, you may create procedural Godot scenes, meshes, skeleton-ready structures, AnimationPlayer resources and scripts. Do not claim to create binary .glb/.fbx files unless such assets are actually supplied.\nNever claim a project is AAA-ready from generated code alone. Large productions require art direction, licensed assets, performance profiling, QA, iteration and human review.\nDo not request or expose secrets. Never include API keys in generated files. Never generate shell scripts, executable binaries, project.godot changes, editor settings, or files outside the project source folders.\n\"\"\" + mode_instruction + \"\"\"\nRespond with ONLY one valid JSON object using this schema:\n{\"summary\":\"short result\",\"files\":[{\"path\":\"scripts/example.gd\",\"content\":\"complete UTF-8 file content\"}],\"next_steps\":[\"specific validation or next task\"]}\nRules:\n- Maximum 16 files, maximum 900000 total content characters.\n- Paths must be relative, use forward slashes, and have one of: .gd .tscn .tres .gdshader .gdshaderinc .cs .json .cfg .md .txt\n- Do not use absolute paths, .., .git, .godot, project.godot, or hidden directories.\n- Include complete file contents, not diffs or placeholders.\n- If information is missing, state assumptions in summary and ask a concise question in next_steps.\n- For plan mode, files must be an empty array.\n\"\"\"\n\nfunc _collect_project_context() -> String:\n    var files: Array[String] = []\n    _scan_context(\"res://\", files)\n    files.sort()\n    var output := \"PROJECT FILES:\\n\" + \"\\n\".join(files) + \"\\n\\nSELECTED SOURCE:\\n\"\n    var used := output.to_utf8_buffer().size()\n    var included := 0\n    for path in files:\n        if included >= MAX_CONTEXT_FILES or used >= MAX_CONTEXT_BYTES:\n            break\n        if not _is_allowed_path(path):\n            continue\n        var file := FileAccess.open(path, FileAccess.READ)\n        if file == null:\n            continue\n        var content := file.get_as_text()\n        if content.length() > 7000:\n            content = content.substr(0, 7000) + \"\\n[truncated]\"\n        var block := \"\\n--- \" + path + \" ---\\n\" + content\n        var bytes := block.to_utf8_buffer().size()\n        if used + bytes > MAX_CONTEXT_BYTES:\n            break\n        output += block\n        used += bytes\n        included += 1\n    return output\n\nfunc _scan_context(directory: String, output: Array[String]) -> void:\n    if output.size() >= 240:\n        return\n    var dir := DirAccess.open(directory)\n    if dir == null:\n        return\n    dir.list_dir_begin()\n    var entry := dir.get_next()\n    while not entry.is_empty() and output.size() < 240:\n        if entry.begins_with(\".\") or entry in [\".git\", \".godot\", \".import\", \".regen-ai-backups\"]:\n            entry = dir.get_next()\n            continue\n        var full_path := directory.path_join(entry)\n        if dir.current_is_dir():\n            _scan_context(full_path, output)\n        elif _is_allowed_path(full_path):\n            output.append(full_path)\n        entry = dir.get_next()\n    dir.list_dir_end()\n\nfunc _is_allowed_path(path: String) -> bool:\n    if not path.begins_with(\"res://\") or path.contains(\"..\") or path.contains(\"\\\\\"):\n        return false\n    var relative := path.trim_prefix(\"res://\")\n    if relative.is_empty() or relative.begins_with(\".\"):\n        return false\n    for part in relative.split(\"/\"):\n        if part.begins_with(\".\") or part in [\".git\", \".godot\"]:\n            return false\n    if relative == \"project.godot\":\n        return false\n    var extension := \".\" + relative.get_extension()\n    return extension in ALLOWED_EXTENSIONS\n\nfunc _on_request_completed(result: int, response_code: int, _headers: PackedStringArray, body: PackedByteArray) -> void:\n    busy = false\n    if result != HTTPRequest.RESULT_SUCCESS:\n        _set_status(\"Network request failed. Check endpoint, internet and TLS.\")\n        return\n    var response: Variant = JSON.parse_string(body.get_string_from_utf8())\n    if response_code < 200 or response_code >= 300:\n        var message := \"Provider returned HTTP \" + str(response_code)\n        if response is Dictionary:\n            message += \": \" + str(response.get(\"error\", {}).get(\"message\", \"request rejected\"))\n        _set_status(message)\n        return\n    if not response is Dictionary or not response.has(\"choices\") or response.choices.is_empty():\n        _set_status(\"Provider response format is not chat-completions compatible.\")\n        return\n    var message: Dictionary = response.choices[0].get(\"message\", {})\n    var content := str(message.get(\"content\", \"\")).strip_edges()\n    var parsed: Variant = JSON.parse_string(content)\n    if not parsed is Dictionary or not parsed.get(\"files\", []) is Array:\n        preview_edit.text = content\n        _set_status(\"Agent response was not valid patch JSON. Nothing changed.\")\n        return\n    pending_summary = str(parsed.get(\"summary\", \"Proposed project update\"))\n    pending_files.clear()\n    var total_bytes := 0\n    for item in parsed.get(\"files\", []):\n        if not item is Dictionary or not item.get(\"content\", null) is String:\n            pending_files.clear()\n            _set_status(\"Invalid file entry. Nothing changed.\")\n            return\n        var path := str(item.get(\"path\", \"\"))\n        var file_content := str(item.content)\n        total_bytes += file_content.to_utf8_buffer().size()\n        if not _is_allowed_path(\"res://\" + path) or path.contains(\"/\") and path.split(\"/\").has(\"..\") or total_bytes > MAX_PATCH_BYTES:\n            pending_files.clear()\n            _set_status(\"Patch contains a forbidden path or exceeds size limits.\")\n            return\n        pending_files.append({\"path\": path, \"content\": file_content})\n        if pending_files.size() > MAX_PATCH_FILES:\n            pending_files.clear()\n            _set_status(\"Patch exceeds the 16-file limit.\")\n            return\n    var next_steps: Array = parsed.get(\"next_steps\", [])\n    var preview := pending_summary + \"\\n\\nFiles proposed: \" + str(pending_files.size())\n    for item in pending_files:\n        preview += \"\\n• \" + item.path + \" (\" + str(item.content.to_utf8_buffer().size()) + \" bytes)\"\n    preview += \"\\n\\nNext steps:\\n• \" + \"\\n• \".join(PackedStringArray(next_steps).slice(0, 6))\n    preview_edit.text = preview\n    transcript.append_text(\"\\n\\n[b]ReGen AI[/b]\\n\" + pending_summary.c_escape())\n    apply_button.disabled = pending_files.is_empty()\n    _set_status(\"Plan ready.\" if pending_files.is_empty() else \"Patch ready for review.\")\n\nfunc _confirm_apply() -> void:\n    if pending_files.is_empty():\n        return\n    var dialog := ConfirmationDialog.new()\n    dialog.title = \"Apply ReGen AI changes?\"\n    var details := \"The following project files will be created or replaced:\\n\"\n    for item in pending_files:\n        var path := \"res://\" + str(item.path)\n        details += \"\\n• \" + str(item.path) + (\"  [REPLACE]\" if FileAccess.file_exists(path) else \"  [NEW]\")\n    details += \"\\n\\nExisting files are backed up under .regen-ai-backups/. Continue?\"\n    dialog.dialog_text = details\n    dialog.ok_button_text = \"Apply reviewed changes\"\n    dialog.confirmed.connect(_apply_pending_files.bind(dialog))\n    add_child(dialog)\n    dialog.popup_centered(Vector2i(560, 420))\n\nfunc _apply_pending_files(dialog: ConfirmationDialog) -> void:\n    var timestamp := str(Time.get_unix_time_from_system())\n    var applied := 0\n    for item in pending_files:\n        var relative := str(item.path)\n        var destination := \"res://\" + relative\n        var absolute := ProjectSettings.globalize_path(destination)\n        var parent := absolute.get_base_dir()\n        if DirAccess.make_dir_recursive_absolute(parent) != OK:\n            _set_status(\"Could not create folder for \" + relative)\n            break\n        if FileAccess.file_exists(destination):\n            var backup_path := \"res://.regen-ai-backups/\" + timestamp + \"/\" + relative\n            var backup_absolute := ProjectSettings.globalize_path(backup_path)\n            DirAccess.make_dir_recursive_absolute(backup_absolute.get_base_dir())\n            var old_file := FileAccess.open(destination, FileAccess.READ)\n            var backup := FileAccess.open(backup_path, FileAccess.WRITE)\n            if old_file != null and backup != null:\n                backup.store_buffer(old_file.get_buffer(old_file.get_length()))\n                backup.close()\n                old_file.close()\n        var output := FileAccess.open(destination, FileAccess.WRITE)\n        if output == null:\n            _set_status(\"Could not write \" + relative)\n            break\n        output.store_string(str(item.content))\n        output.close()\n        applied += 1\n    dialog.queue_free()\n    if applied > 0:\n        EditorInterface.get_resource_filesystem().scan()\n    _set_status(\"Applied \" + str(applied) + \" of \" + str(pending_files.size()) + \" files.\")\n    pending_files.clear()\n    apply_button.disabled = true\n\nfunc _set_status(message: String) -> void:\n    if is_instance_valid(status_label):\n        status_label.text = message\n" }
  ];
}
