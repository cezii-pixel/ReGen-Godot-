import test from "node:test";
import assert from "node:assert/strict";
import { createGameTemplate } from "./game-template.mjs";

test("creates a complete minimal 3D Godot starter project", () => {
  const files = createGameTemplate({ title: "Orbit Lab", perspective: "3d", platform: "android" });
  assert.equal(files.length, 4);
  assert.ok(files.some(file => file.path === "project.godot"));
  assert.match(files.find(file => file.path === "scripts/main_3d.gd").content, /Camera3D/);
  assert.match(files.find(file => file.path === "scenes/Main3D.tscn").content, /Node3D/);
});

test("creates a playable 2D movement starter", () => {
  const files = createGameTemplate({ title: "Pixel Runner", perspective: "2d" });
  assert.match(files.find(file => file.path === "scripts/main_2d.gd").content, /Input.get_vector/);
  assert.match(files.find(file => file.path === "scenes/Main2D.tscn").content, /Node2D/);
});

test("rejects invalid title, perspective and platform", () => {
  assert.throws(() => createGameTemplate({ title: "", perspective: "3d" }), /title/);
  assert.throws(() => createGameTemplate({ title: "Game", perspective: "vr" }), /2D or 3D/);
  assert.throws(() => createGameTemplate({ title: "Game", platform: "console" }), /platform/);
});
