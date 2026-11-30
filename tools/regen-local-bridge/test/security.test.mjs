import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { mkdtemp, mkdir, symlink, writeFile, rm } from "node:fs/promises";
import { parseRelativePath, resolveWorkspacePath } from "../src/security.mjs";

test("accepts safe workspace-relative paths", () => {
  assert.deepEqual(parseRelativePath("scripts/player.gd"), ["scripts", "player.gd"]);
});
test("rejects traversal, absolute paths, backslashes, and empty segments", () => {
  for (const value of ["../outside", "/etc/passwd", "a/../b", "a//b", "a\\b", "a/./b"]) {
    assert.throws(() => parseRelativePath(value));
  }
});
test("does not resolve through symlinks", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "regen-bridge-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await mkdir(path.join(root, "inside"));
  await writeFile(path.join(root, "inside", "ok.txt"), "ok");
  await symlink(os.tmpdir(), path.join(root, "escape"));
  const safe = await resolveWorkspacePath(root, "inside/ok.txt");
  assert.equal(safe.absolutePath, path.join(root, "inside", "ok.txt"));
  await assert.rejects(resolveWorkspacePath(root, "escape/anything", { allowMissingLeaf: true }));
});
test("allows a missing leaf only when explicitly requested", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "regen-bridge-test-"));
  t.after(() => rm(root, { recursive: true, force: true }));
  await assert.rejects(resolveWorkspacePath(root, "new.txt"));
  const result = await resolveWorkspacePath(root, "new.txt", { allowMissingLeaf: true });
  assert.equal(result.absolutePath, path.join(root, "new.txt"));
});
