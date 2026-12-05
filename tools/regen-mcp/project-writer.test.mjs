import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { mkdtemp, mkdir, readFile, symlink, writeFile, rm } from "node:fs/promises";
import { createProjectFiles } from "./project-writer.mjs";

test("creates a reviewed multi-file project batch", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "regen-writer-"));
  try {
    const result = await createProjectFiles({ workspaceRoot: root, files: [
      { path: "scenes/Main.tscn", content: "[gd_scene format=3]" },
      { path: "scripts/player.gd", content: "extends CharacterBody3D\n" }
    ], confirm: async preview => preview.total_files === 2 });
    assert.equal(result.approved, true);
    assert.equal(await readFile(path.join(root, "scripts/player.gd"), "utf8"), "extends CharacterBody3D\n");
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("refuses overwrites, duplicate paths and traversal", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "regen-writer-"));
  try {
    await writeFile(path.join(root, "existing.gd"), "keep");
    await assert.rejects(() => createProjectFiles({ workspaceRoot: root, files: [{ path: "existing.gd", content: "replace" }], confirm: async () => true }), /overwrite/);
    await assert.rejects(() => createProjectFiles({ workspaceRoot: root, files: [{ path: "x.gd", content: "a" }, { path: "x.gd", content: "b" }], confirm: async () => true }), /Duplicate/);
    await assert.rejects(() => createProjectFiles({ workspaceRoot: root, files: [{ path: "../outside.gd", content: "x" }], confirm: async () => true }), /parent path/);
  } finally { await rm(root, { recursive: true, force: true }); }
});

test("rejects symlinked project directories", async () => {
  const root = await mkdtemp(path.join(os.tmpdir(), "regen-writer-"));
  const outside = await mkdtemp(path.join(os.tmpdir(), "regen-outside-"));
  try {
    await symlink(outside, path.join(root, "assets"));
    await assert.rejects(() => createProjectFiles({ workspaceRoot: root, files: [{ path: "assets/models/hero.glb", content: "not-binary" }], confirm: async () => true }), /symlinks/);
  } finally { await rm(root, { recursive: true, force: true }); await rm(outside, { recursive: true, force: true }); }
});
