import test from "node:test";
import assert from "node:assert/strict";
import { createHash, randomUUID } from "node:crypto";
import { ReGenRelay } from "../relay-do.js";

class MemoryStorage {
  constructor() { this.data = new Map(); }
  async get(key) { return this.data.get(key); }
  async put(key, value) { this.data.set(key, structuredClone(value)); }
  async delete(key) { return this.data.delete(key); }
  async list({ prefix = "" } = {}) {
    return new Map([...this.data.entries()].filter(([key]) => key.startsWith(prefix)).map(([k, v]) => [k, structuredClone(v)]));
  }
}
function hash(value) { return createHash("sha256").update(value).digest("hex"); }
async function call(relay, route, body) {
  const response = await relay.fetch(new Request("https://relay" + route, {
    method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(body)
  }));
  return { status: response.status, body: await response.json() };
}
async function setup() {
  const storage = new MemoryStorage();
  const relay = new ReGenRelay({ storage });
  const deviceId = randomUUID();
  const sessionId = randomUUID();
  const pairingCode = "a1b2c3d4e5f60718293a4b5c";
  const token = "local-agent-token-that-is-never-sent-to-the-mcp-client";
  const registered = await call(relay, "/register", {
    deviceId, pairingHash: hash(pairingCode), tokenHash: hash(token), label: "test-device"
  });
  assert.equal(registered.status, 201);
  const paired = await call(relay, "/pair", { pairingHash: hash(pairingCode), sessionId });
  assert.equal(paired.status, 200);
  return { relay, deviceId, sessionId, token };
}

test("pairing code is one-time", async () => {
  const { relay, sessionId } = await setup();
  const second = await call(relay, "/pair", { pairingHash: hash("a1b2c3d4e5f60718293a4b5c"), sessionId: randomUUID() });
  assert.equal(second.status, 404);
});

test("device credentials required for polling", async () => {
  const { relay, deviceId } = await setup();
  const response = await call(relay, "/poll", { deviceId, tokenHash: hash("wrong-token") });
  assert.equal(response.status, 401);
});

test("registered device waits safely for MCP pairing before polling jobs", async () => {
  const storage = new MemoryStorage();
  const relay = new ReGenRelay({ storage });
  const deviceId = randomUUID();
  const sessionId = randomUUID();
  const pairingCode = "b2c3d4e5f60718293a4b5c6d";
  const token = "pending-device-local-token";
  const registered = await call(relay, "/register", {
    deviceId, pairingHash: hash(pairingCode), tokenHash: hash(token), label: "pending-device"
  });
  assert.equal(registered.status, 201);

  const waiting = await call(relay, "/poll", { deviceId, tokenHash: hash(token) });
  assert.equal(waiting.status, 200);
  assert.equal(waiting.body.pairingPending, true);
  assert.equal(waiting.body.job, null);

  const paired = await call(relay, "/pair", { pairingHash: hash(pairingCode), sessionId });
  assert.equal(paired.status, 200);
  const active = await call(relay, "/poll", { deviceId, tokenHash: hash(token) });
  assert.equal(active.status, 200);
  assert.equal(active.body.pairingPending, undefined);
  assert.equal(active.body.job, null);

  const wrongToken = await call(relay, "/poll", { deviceId, tokenHash: hash("wrong-token") });
  assert.equal(wrongToken.status, 401);
});

test("workspace jobs are session-bound and delivered only to paired device", async () => {
  const { relay, deviceId, sessionId, token } = await setup();
  const queued = await call(relay, "/enqueue", { sessionId, command: { type: "read", path: "project.godot" } });
  assert.equal(queued.status, 202);
  const polled = await call(relay, "/poll", { deviceId, tokenHash: hash(token) });
  assert.equal(polled.status, 200);
  assert.equal(polled.body.job.command.path, "project.godot");
  assert.equal(polled.body.job.status, "delivered");
  const result = await call(relay, "/result", {
    deviceId, tokenHash: hash(token), jobId: polled.body.job.jobId, result: { content: "config" }
  });
  assert.equal(result.status, 200);
  const status = await call(relay, "/status", { sessionId, jobId: polled.body.job.jobId });
  assert.equal(status.body.job.status, "completed");
  assert.equal(status.body.job.result.content, "config");
});

test("path traversal and unsupported operations are rejected", async () => {
  const { relay, sessionId } = await setup();
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "read", path: "../secrets" } })).status, 400);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "shell", command: "whoami" } })).status, 400);
});

test("one MCP session cannot inspect another device job", async () => {
  const { relay, sessionId } = await setup();
  const queued = await call(relay, "/enqueue", { sessionId, command: { type: "workspace" } });
  const other = await call(relay, "/status", { sessionId: randomUUID(), jobId: queued.body.jobId });
  assert.equal(other.status, 401);
});

test("fixed Godot tasks accept Android APK/AAB exports and reject unsafe outputs", async () => {
  const { relay, sessionId } = await setup();
  const valid = await call(relay, "/enqueue", { sessionId, command: { type: "engine_task", operation: "smoke_test" } });
  assert.equal(valid.status, 202);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "engine_task", operation: "shell" } })).status, 400);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "engine_task", operation: "export_release", preset: "Android" } })).status, 400);

  const apk = await call(relay, "/enqueue", { sessionId, command: { type: "engine_task", operation: "export_apk", preset: "Android Debug", output: "builds/game-debug.apk" } });
  assert.equal(apk.status, 202);
  const aab = await call(relay, "/enqueue", { sessionId, command: { type: "engine_task", operation: "export_aab", preset: "Android Release", output: "builds/game-release.aab" } });
  assert.equal(aab.status, 202);

  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "engine_task", operation: "export_apk", preset: "Android", output: "builds/game.aab" } })).status, 400);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "engine_task", operation: "export_aab", preset: "Android", output: "builds/game.apk" } })).status, 400);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "engine_task", operation: "export_apk", preset: "Android", output: "builds/../outside.apk" } })).status, 400);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "engine_task", operation: "export_aab", preset: "Android", output: "outside/game.aab" } })).status, 400);
});

test("asset imports require safe asset folders, supported extensions, and HTTPS", async () => {
  const { relay, sessionId } = await setup();
  const valid = await call(relay, "/enqueue", { sessionId, command: { type: "asset_import", url: "https://cdn.example.org/hero.glb?sig=redacted", path: "assets/models/hero.glb" } });
  assert.equal(valid.status, 202);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "asset_import", url: "http://cdn.example.org/hero.glb", path: "assets/models/hero.glb" } })).status, 400);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "asset_import", url: "https://cdn.example.org/hero.glb", path: "assets/models/../../escape.glb" } })).status, 400);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "asset_import", url: "https://cdn.example.org/hero.obj", path: "assets/animations/hero.obj" } })).status, 400);
});

test("project file batches enforce count, path, duplicate, and total-size limits", async () => {
  const { relay, sessionId } = await setup();
  const valid = await call(relay, "/enqueue", { sessionId, command: { type: "project_files", files: [
    { path: "scenes/Main.tscn", content: "[gd_scene format=3]" },
    { path: "scripts/player.gd", content: "extends CharacterBody3D" }
  ] } });
  assert.equal(valid.status, 202);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "project_files", files: [{ path: "../escape.gd", content: "x" }] } })).status, 400);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "project_files", files: [{ path: "a.gd", content: "a" }, { path: "a.gd", content: "b" }] } })).status, 400);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "project_files", files: [{ path: "large.gd", content: "x".repeat(500001) }] } })).status, 400);
});

test("GitHub release publishing only accepts a safe builds artifact and release metadata", async () => {
  const { relay, sessionId } = await setup();
  const valid = await call(relay, "/enqueue", { sessionId, command: {
    type: "publish_release", tag: "v1.0.0", title: "Game 1.0", notes: "Initial build", artifact_path: "builds/game.apk"
  } });
  assert.equal(valid.status, 202);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: {
    type: "publish_release", tag: "../latest", title: "Game", notes: "", artifact_path: "builds/game.apk"
  } })).status, 400);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: {
    type: "publish_release", tag: "v1.0.1", title: "Game", notes: "", artifact_path: "../outside.apk"
  } })).status, 400);
});

test("Blender relay tasks accept only fixed operations and workspace-safe assets", async () => {
  const { relay, sessionId } = await setup();
  const valid = await call(relay, "/enqueue", { sessionId, command: { type: "blender_task", operation: "animate_turntable", frames: 120 } });
  assert.equal(valid.status, 202);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "blender_task", operation: "python", script: "import os" } })).status, 400);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "blender_task", operation: "import_asset", asset_path: "../outside.glb" } })).status, 400);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "blender_task", operation: "render_preview", output_path: "outside.png" } })).status, 400);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "blender_task", operation: "animate_turntable", frames: 1 } })).status, 400);
});

test("Godot debug cycle accepts no arbitrary parameters", async () => {
  const { relay, sessionId } = await setup();
  const valid = await call(relay, "/enqueue", { sessionId, command: { type: "debug_cycle" } });
  assert.equal(valid.status, 202);
  assert.equal((await call(relay, "/enqueue", { sessionId, command: { type: "debug_cycle", script: "arbitrary" } })).status, 400);
});
