import test from "node:test";
import assert from "node:assert/strict";
import { createGameTemplate } from "./game-template.mjs";

test("2D starter creates a runnable scene and bounded movement demo", () => {
  const files = createGameTemplate({ title: "Pocket World", perspective: "2d", platform: "android" });
  assert.deepEqual(files.map(file => file.path), [
    "project.godot",
    "scenes/Main2D.tscn",
    "scripts/main_2d.gd",
    "README-ReGen-Starter.md",
    "addons/regen_ai/plugin.cfg",
    "addons/regen_ai/plugin.gd"
  ]);
  const project = files.find(file => file.path === "project.godot").content;
  const script = files.find(file => file.path === "scripts/main_2d.gd").content;
  assert.match(project, /run\/main_scene="res:\/\/scenes\/Main2D\.tscn"/);
  assert.match(project, /renderer\/rendering_method\.mobile="gl_compatibility"/);
  assert.match(script, /Input\.get_vector/);
  assert.match(script, /player_position\.clamp/);
  assert.match(script, /func _draw\(\)/);
  assert.match(script, /OS\.has_feature\("android"\)/);
  assert.match(script, /button\.button_down\.connect/);
  assert.match(script, /Input\.action_press/);
});

test("3D starter creates a playable third-person controller and collision world", () => {
  const files = createGameTemplate({ title: "Skyline", perspective: "3d", platform: "desktop-and-mobile" });
  assert.deepEqual(files.map(file => file.path), [
    "project.godot",
    "scenes/Main3D.tscn",
    "scripts/main_3d.gd",
    "README-ReGen-Starter.md",
    "addons/regen_ai/plugin.cfg",
    "addons/regen_ai/plugin.gd"
  ]);
  const project = files.find(file => file.path === "project.godot").content;
  const scene = files.find(file => file.path === "scenes/Main3D.tscn").content;
  const script = files.find(file => file.path === "scripts/main_3d.gd").content;
  assert.match(project, /run\/main_scene="res:\/\/scenes\/Main3D\.tscn"/);
  assert.match(scene, /type="Node3D"/);
  assert.match(script, /CharacterBody3D\.new\(\)/);
  assert.match(script, /CapsuleShape3D\.new\(\)/);
  assert.match(script, /StaticBody3D\.new\(\)/);
  assert.match(script, /Camera3D\.new\(\)/);
  assert.match(script, /Input\.get_vector/);
  assert.match(script, /Input\.is_action_just_pressed\("ui_accept"\)/);
  assert.match(script, /player\.get_gravity\(\)/);
  assert.match(script, /player\.move_and_slide\(\)/);
  assert.doesNotMatch(script, /(?<!player\.)get_gravity\(\)/);
  assert.match(script, /Input\.MOUSE_MODE_CAPTURED/);
  assert.match(script, /InputEventScreenDrag/);
  assert.match(script, /OS\.has_feature\("ios"\)/);
  assert.match(script, /ui_accept/);
  assert.match(script, /Input\.action_release/);
});

test("starter metadata preserves printable titles and selected targets", () => {
  const files = createGameTemplate({ title: "  My <Game>  ", perspective: "3d", platform: "android" });
  const project = files.find(file => file.path === "project.godot").content;
  const readme = files.find(file => file.path === "README-ReGen-Starter.md").content;
  assert.match(project, /config\/name="My <Game>"/);
  assert.match(readme, /- Target: android/);
  assert.match(readme, /- Perspective: 3d/);
});

test("starter includes the ReGen AI editor agent with local credentials and reviewed file patches", () => {
  const files = createGameTemplate({ title: "Agent Test", perspective: "3d" });
  const project = files.find(file => file.path === "project.godot").content;
  const plugin = files.find(file => file.path === "addons/regen_ai/plugin.gd").content;
  const config = files.find(file => file.path === "addons/regen_ai/plugin.cfg").content;
  assert.match(project, /res:\/\/addons\/regen_ai\/plugin\.cfg/);
  assert.match(config, /name="Ziyu"/);
  assert.match(plugin, /HTTPRequest\.new\(\)/);
  assert.match(plugin, /user:\/\/regen_ai\.cfg/);
  assert.match(plugin, /Review and apply file changes/);
  assert.match(plugin, /_confirm_apply/);
  assert.match(plugin, /\.regen-ai-backups/);
  assert.match(plugin, /MAX_PATCH_FILES := 16/);
  assert.match(plugin, /Local or OpenAI-compatible HTTPS endpoint/);
  assert.match(plugin, /http:\/\/127\.0\.0\.1:8080\/v1\/chat\/completions/);
  assert.match(plugin, /model_edit\.text = "local-model"/);
  assert.match(plugin, /Optional API key \(kept in memory only\)/);
  assert.doesNotMatch(plugin, /config\.set_value\("provider", "api_key"/);
});

test("starter rejects invalid titles, perspective, and platform", () => {
  for (const title of ["", "  ", "x".repeat(81), "bad\nname", "bad\0name"]) {
    assert.throws(() => createGameTemplate({ title, perspective: "3d" }));
  }
  assert.throws(() => createGameTemplate({ title: "Valid", perspective: "2.5d" }));
  assert.throws(() => createGameTemplate({ title: "Valid", perspective: "3d", platform: "console" }));
});
