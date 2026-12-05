import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { mkdtemp, mkdir, writeFile, symlink, rm } from "node:fs/promises";
import { searchWorkspace, inspectWorkspace } from "./workspace-tools.mjs";

test("searchWorkspace finds case-insensitive source matches and reports locations", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "regen-search-"));
  try {
    await mkdir(path.join(root, "scripts"));
    await writeFile(path.join(root, "scripts", "player.gd"), "extends CharacterBody3D\nfunc move_player():\n    pass\n");
    await writeFile(path.join(root, "ignored.bin"), Buffer.from([0, 1, 2]));
    const result = await searchWorkspace({ workspaceRoot: root, query: "MOVE_PLAYER" });
    assert.equal(result.matches.length, 1);
    assert.equal(result.matches[0].path, "scripts/player.gd");
    assert.equal(result.matches[0].line, 2);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("inspectWorkspace summarizes project metadata and file types", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "regen-inspect-"));
  try {
    await writeFile(path.join(root, "project.godot"), '[application]\nconfig/name="Test Game"\nrun/main_scene="res://main.tscn"\n[rendering]\nrenderer/rendering_method="mobile"\n');
    await writeFile(path.join(root, "main.tscn"), '[gd_scene format=3]\n');
    const result = await inspectWorkspace({ workspaceRoot: root });
    assert.equal(result.project.name, "Test Game");
    assert.equal(result.project.main_scene, "res://main.tscn");
    assert.equal(result.extension_counts[".tscn"], 1);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("searchWorkspace rejects traversal paths", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "regen-path-"));
  try {
    await assert.rejects(searchWorkspace({ workspaceRoot: root, query: "x", path: "../outside" }), /traversal|Invalid/);
  } finally { await rm(root, { recursive: true, force: true }); }
});
