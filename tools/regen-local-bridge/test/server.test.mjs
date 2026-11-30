import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { mkdtemp, writeFile, readFile, rm } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createBridgeServer } from "../src/server.mjs";

const token = "test-access-token-".padEnd(40, "x");
const approvalKey = "test-local-approval-key-".padEnd(40, "y");

async function setup(t) {
  const root = await mkdtemp(path.join(os.tmpdir(), "regen-bridge-server-"));
  await writeFile(path.join(root, "project.godot"), "config_version=5\n");
  const bridge = createBridgeServer({ workspaceRoot: root, accessToken: token, approvalKey, port: 0 });
  const address = await bridge.listen();
  t.after(async () => {
    await bridge.close();
    await rm(root, { recursive: true, force: true });
  });
  return { root, base: "http://127.0.0.1:" + address.port, auth: { authorization: "Bearer " + token } };
}

test("requires bearer authentication and exposes workspace metadata", async (t) => {
  const { base, auth } = await setup(t);
  const denied = await fetch(base + "/v1/workspace");
  assert.equal(denied.status, 401);
  const ok = await fetch(base + "/v1/workspace", { headers: auth });
  assert.equal(ok.status, 200);
  assert.deepEqual((await ok.json()).capabilities, ["workspace.list", "file.read", "file.write-with-local-approval"]);
});
test("reads text files and rejects path traversal", async (t) => {
  const { base, auth } = await setup(t);
  const ok = await fetch(base + "/v1/file?path=project.godot", { headers: auth });
  assert.equal((await ok.json()).content, "config_version=5\n");
  const bad = await fetch(base + "/v1/file?path=..%2Foutside", { headers: auth });
  assert.equal(bad.status, 400);
});
test("write requires exact, one-time local approval", async (t) => {
  const { base, auth, root } = await setup(t);
  const content = "extends Node\n";
  const digest = createHash("sha256").update(content).digest("hex");
  const noTicket = await fetch(base + "/v1/file?path=project.godot", { method: "PUT", headers: auth, body: content });
  assert.equal(noTicket.status, 403);

  const issue = async () => fetch(base + "/v1/approvals", {
    method: "POST",
    headers: { ...auth, "x-local-approval-key": approvalKey, "content-type": "application/json" },
    body: JSON.stringify({ operation: "file.write", path: "project.godot", sha256: digest })
  });
  const first = await issue();
  const ticket1 = (await first.json()).approval_ticket;
  const mismatch = await fetch(base + "/v1/file?path=project.godot", {
    method: "PUT", headers: { ...auth, "x-regen-approval": ticket1 }, body: "different content"
  });
  assert.equal(mismatch.status, 409);
  assert.equal(await readFile(path.join(root, "project.godot"), "utf8"), "config_version=5\n");

  const second = await issue();
  const ticket2 = (await second.json()).approval_ticket;
  const written = await fetch(base + "/v1/file?path=project.godot", {
    method: "PUT", headers: { ...auth, "x-regen-approval": ticket2 }, body: content
  });
  assert.equal(written.status, 200);
  assert.equal(await readFile(path.join(root, "project.godot"), "utf8"), content);
  const replay = await fetch(base + "/v1/file?path=project.godot", {
    method: "PUT", headers: { ...auth, "x-regen-approval": ticket2 }, body: content
  });
  assert.equal(replay.status, 403);
});

test("requires the separate approval credential and rejects binary payloads", async (t) => {
  const { base, auth, root } = await setup(t);
  const bytes = Buffer.from([0, 1, 2, 3]);
  const digest = createHash("sha256").update(bytes).digest("hex");
  const denied = await fetch(base + "/v1/approvals", {
    method: "POST",
    headers: { ...auth, "x-local-approval-key": "wrong-key", "content-type": "application/json" },
    body: JSON.stringify({ operation: "file.write", path: "project.godot", sha256: digest })
  });
  assert.equal(denied.status, 403);

  const approved = await fetch(base + "/v1/approvals", {
    method: "POST",
    headers: { ...auth, "x-local-approval-key": approvalKey, "content-type": "application/json" },
    body: JSON.stringify({ operation: "file.write", path: "project.godot", sha256: digest })
  });
  assert.equal(approved.status, 201);
  const { approval_ticket: ticket } = await approved.json();
  const binary = await fetch(base + "/v1/file?path=project.godot", {
    method: "PUT",
    headers: { ...auth, "x-regen-approval": ticket, "content-type": "application/octet-stream" },
    body: bytes
  });
  assert.equal(binary.status, 415);
  assert.equal(await readFile(path.join(root, "project.godot"), "utf8"), "config_version=5\\n");
});

test("rejects symlinks and refuses non-loopback bind addresses", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "regen-bridge-symlink-"));
  const outside = path.join(os.tmpdir(), "regen-bridge-outside-" + process.pid);
  await writeFile(outside, "outside");
  const linkPath = path.join(root, "escape.txt");
  const { symlink } = await import("node:fs/promises");
  await symlink(outside, linkPath);
  t.after(async () => {
    await rm(root, { recursive: true, force: true });
    await rm(outside, { force: true });
  });
  const bridge = createBridgeServer({ workspaceRoot: root, accessToken: token, approvalKey, port: 0 });
  await assert.rejects(() => Promise.resolve(createBridgeServer({
    workspaceRoot: root, accessToken: token, approvalKey, host: "0.0.0.0", port: 0
  })), /loopback only/i);
  const address = await bridge.listen();
  t.after(() => bridge.close());
  const response = await fetch("http://127.0.0.1:" + address.port + "/v1/file?path=escape.txt", {
    headers: { authorization: "Bearer " + token }
  });
  assert.equal(response.status, 400);
});
