import test from "node:test";
import assert from "node:assert/strict";
import path from "node:path";
import os from "node:os";
import { mkdtemp, mkdir, readFile, writeFile, rm } from "node:fs/promises";
import { applyProjectPatch } from "./project-patch.mjs";

async function workspace() {
  const root = await mkdtemp(path.join(os.tmpdir(), "regen-patch-"));
  return { root, cleanup: () => rm(root, { recursive: true, force: true }) };
}

test("applies a reviewed multi-file patch and backs up replaced files", async () => {
  const { root, cleanup } = await workspace();
  try {
    await mkdir(path.join(root, "scripts"), { recursive: true });
    await writeFile(path.join(root, "scripts/player.gd"), "extends Node\n");
    let reviewed = false;
    const result = await applyProjectPatch({
      workspaceRoot: root,
      patches: [
        { path: "scripts/player.gd", content: "extends CharacterBody3D\n" },
        { path: "scenes/main.tscn", content: "[gd_scene format=3]\n" }
      ],
      confirm: async preview => {
        reviewed = true;
        assert.equal(preview.total_files, 2);
        assert.deepEqual(preview.files.map(file => file.action), ["update", "create"]);
        return true;
      }
    });
    assert.equal(reviewed, true);
    assert.equal(result.approved, true);
    assert.equal(await readFile(path.join(root, "scripts/player.gd"), "utf8"), "extends CharacterBody3D\n");
    assert.equal(await readFile(path.join(root, "scenes/main.tscn"), "utf8"), "[gd_scene format=3]\n");
    const backup = result.files.find(file => file.path === "scripts/player.gd").backup;
    assert.ok(backup);
    assert.equal(await readFile(path.join(root, backup), "utf8"), "extends Node\n");
  } finally {
    await cleanup();
  }
});

test("rejected patches do not change the project", async () => {
  const { root, cleanup } = await workspace();
  try {
    await writeFile(path.join(root, "readme.md"), "before");
    const result = await applyProjectPatch({
      workspaceRoot: root,
      patches: [{ path: "readme.md", content: "after" }],
      confirm: async () => false
    });
    assert.equal(result.approved, false);
    assert.equal(await readFile(path.join(root, "readme.md"), "utf8"), "before");
  } finally {
    await cleanup();
  }
});

test("rejects duplicate paths, traversal and oversized patches", async () => {
  const { root, cleanup } = await workspace();
  try {
    const confirm = async () => true;
    await assert.rejects(() => applyProjectPatch({
      workspaceRoot: root,
      patches: [{ path: "same.gd", content: "a" }, { path: "same.gd", content: "b" }],
      confirm
    }), /Duplicate/);
    await assert.rejects(() => applyProjectPatch({
      workspaceRoot: root,
      patches: [{ path: "../outside.gd", content: "a" }],
      confirm
    }), /relative workspace paths|traversal/);
    await assert.rejects(() => applyProjectPatch({
      workspaceRoot: root,
      patches: [{ path: ".git/config", content: "a" }],
      confirm
    }), /reserved ReGen internal directory/);
    await assert.rejects(() => applyProjectPatch({
      workspaceRoot: root,
      patches: [{ path: "large.gd", content: "x".repeat(500_001) }],
      confirm
    }), /500 KiB/);
  } finally {
    await cleanup();
  }
});

test("refuses to overwrite a file changed after the preview was approved", async () => {
  const { root, cleanup } = await workspace();
  try {
    await writeFile(path.join(root, "main.gd"), "original");
    await assert.rejects(() => applyProjectPatch({
      workspaceRoot: root,
      patches: [{ path: "main.gd", content: "generated" }],
      confirm: async () => {
        await writeFile(path.join(root, "main.gd"), "concurrent edit");
        return true;
      }
    }), /changed after preview/);
    assert.equal(await readFile(path.join(root, "main.gd"), "utf8"), "concurrent edit");
  } finally {
    await cleanup();
  }
});
