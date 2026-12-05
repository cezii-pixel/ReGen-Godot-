import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import { buildBlenderPlan } from "./blender-runner.mjs";

const root = path.resolve("/tmp/regen-project");

test("builds safe fixed Blender scene and animation commands", () => {
  const setup = buildBlenderPlan({ operation: "setup_scene", projectRoot: root });
  assert.equal(setup.args[0], "--background");
  assert.match(setup.script, /ReGen_Camera/);
  const anim = buildBlenderPlan({ operation: "animate_turntable", projectRoot: root, frames: 96 });
  assert.match(anim.script, /keyframe_insert/);
  assert.match(anim.script, /CYCLES/);
});

test("restricts imports and outputs to approved workspace paths", () => {
  assert.throws(() => buildBlenderPlan({ operation: "import_asset", projectRoot: root, assetPath: "../../outside.glb" }), /assets\/models/);
  assert.throws(() => buildBlenderPlan({ operation: "import_asset", projectRoot: root, assetPath: "assets/models/scene.py" }), /assets\/models/);
  assert.throws(() => buildBlenderPlan({ operation: "render_preview", projectRoot: root, outputPath: "../preview.png" }), /builds/);
  assert.throws(() => buildBlenderPlan({ operation: "export_glb", projectRoot: root, outputPath: "builds/scene.exe" }), /GLB/);
});

test("bounds animation length and disallows unknown operations", () => {
  assert.throws(() => buildBlenderPlan({ operation: "animate_turntable", projectRoot: root, frames: 1 }), /24 to 600/);
  assert.throws(() => buildBlenderPlan({ operation: "python", projectRoot: root }), /Unsupported/);
});
