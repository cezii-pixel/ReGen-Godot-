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
    { path: "README-ReGen-Starter.md", content: "# " + name + "\n\nGenerated by ReGen MCP.\n\n- Perspective: " + perspective + "\n- Target: " + platform + "\n- Main scene: " + mainScene + "\n\nOpen this folder in Godot 4, then run the project. " + controls + "\n" }
  ];
}
