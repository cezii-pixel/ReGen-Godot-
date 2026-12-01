import test from "node:test";
import assert from "node:assert/strict";
import { buildGodotArgs, parseGodotDiagnostics } from "./engine-runner.mjs";

const root = "/workspace/game";

test("builds safe import, validation and smoke-test commands", () => {
  assert.deepEqual(buildGodotArgs({ operation: "import", projectRoot: root }).args, ["--headless", "--path", root, "--import"]);
  assert.deepEqual(buildGodotArgs({ operation: "validate", projectRoot: root }).args, ["--headless", "--path", root, "--editor", "--quit"]);
  assert.deepEqual(buildGodotArgs({ operation: "smoke_test", projectRoot: root }).args, ["--headless", "--path", root, "--quit-after", "120"]);
});

test("restricts exports to builds and uses an explicit preset", () => {
  const result = buildGodotArgs({ operation: "export_debug", projectRoot: root, preset: "Android", output: "builds/game.apk" });
  assert.equal(result.args[3], "--export-debug");
  assert.equal(result.args[4], "Android");
  assert.equal(result.outputPath, "/workspace/game/builds/game.apk");
  assert.throws(() => buildGodotArgs({ operation: "export_release", projectRoot: root, preset: "Android", output: "../outside.apk" }), /safe relative path/);
  assert.throws(() => buildGodotArgs({ operation: "export_release", projectRoot: root, preset: "Android", output: "game.apk" }), /builds/);
});

test("supports explicit Android APK and AAB release exports", () => {
  const apk = buildGodotArgs({ operation: "export_apk", projectRoot: root, preset: "Android", output: "builds/game-release.apk" });
  const aab = buildGodotArgs({ operation: "export_aab", projectRoot: root, preset: "Android", output: "builds/game-release.aab" });
  assert.equal(apk.args[3], "--export-release");
  assert.equal(apk.args[4], "Android");
  assert.equal(apk.outputPath, "/workspace/game/builds/game-release.apk");
  assert.equal(aab.args[3], "--export-release");
  assert.equal(aab.args[4], "Android");
  assert.equal(aab.outputPath, "/workspace/game/builds/game-release.aab");
  assert.throws(() => buildGodotArgs({ operation: "export_apk", projectRoot: root, preset: "Android", output: "builds/game.aab" }), /must end in .apk/);
  assert.throws(() => buildGodotArgs({ operation: "export_aab", projectRoot: root, preset: "Android", output: "builds/game.apk" }), /must end in .aab/);
});

test("rejects arbitrary operations and malformed paths", () => {
  assert.throws(() => buildGodotArgs({ operation: "shell", projectRoot: root }), /Unsupported/);
  assert.throws(() => buildGodotArgs({ operation: "export_debug", projectRoot: root, preset: "Android", output: "builds/../escape.apk" }), /safe relative path/);
});

test("parses Godot errors and warnings into bounded structured diagnostics", () => {
  const diagnostics = parseGodotDiagnostics(
    "ERROR: Parse Error: Unexpected token.\n   at: GDScript::reload (res://scripts/player.gd:17)\nWARNING: Unused variable.",
    ""
  );
  assert.equal(diagnostics.length, 2);
  assert.equal(diagnostics[0].severity, "error");
  assert.equal(diagnostics[0].path, "res://scripts/player.gd");
  assert.equal(diagnostics[0].line, 17);
  assert.equal(diagnostics[1].severity, "warning");
});
