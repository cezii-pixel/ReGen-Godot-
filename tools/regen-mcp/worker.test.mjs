import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.js";

async function mcp(request, sessionId, env = {}) {
  const headers = { "content-type": "application/json", "accept": "application/json, text/event-stream" };
  if (sessionId) {
    headers["mcp-session-id"] = sessionId;
    headers["MCP-Protocol-Version"] = "2025-11-25";
  }
  const response = await worker.fetch(new Request("https://regen.test/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify(request)
  }), env);
  const data = await response.json();
  return { response, data };
}

test("MCP tools/list exposes project, asset, engine, Blender and release operations", async () => {
  const initialized = await mcp({
    jsonrpc: "2.0", id: 1, method: "initialize",
    params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "unit-test", version: "1" } }
  });
  assert.equal(initialized.response.status, 200);
  const session = initialized.response.headers.get("mcp-session-id");
  assert.ok(session);
  const listed = await mcp({ jsonrpc: "2.0", id: 2, method: "tools/list", params: {} }, session);
  assert.equal(listed.response.status, 200);
  const names = listed.data.result.tools.map(tool => tool.name);
  const engineTool = listed.data.result.tools.find(tool => tool.name === "regen_device_engine_task");
  assert.ok(engineTool, "missing MCP tool: regen_device_engine_task");
  const engineOperations = engineTool.inputSchema.properties.operation.enum;
  assert.ok(engineOperations.includes("export_apk"));
  assert.ok(engineOperations.includes("export_aab"));
  for (const name of [
    "regen_pair_device",
    "regen_device_workspace",
    "regen_device_create_project_files",
    "regen_device_project_inspect",
    "regen_device_search",
    "regen_device_build",
    "regen_device_test_project",
    "regen_device_apply_patch",
    "regen_device_create_game_project",
    "regen_device_install_ai_addon",
    "regen_device_asset_import",
    "regen_device_engine_task",
    "regen_device_debug_cycle",
    "regen_device_blender_task",
    "regen_device_publish_github_release",
    "regen_device_job_status"
  ]) assert.ok(names.includes(name), "missing MCP tool: " + name);
});

test("capabilities clearly describe Blender and outstanding visual automation", async () => {
  const initialized = await mcp({
    jsonrpc: "2.0", id: 1, method: "initialize",
    params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "unit-test", version: "1" } }
  });
  const session = initialized.response.headers.get("mcp-session-id");
  const response = await mcp({ jsonrpc: "2.0", id: 2, method: "tools/call", params: { name: "regen_capabilities", arguments: {} } }, session);
  const text = response.data.result.content[0].text;
  assert.match(text, /Blender scene setup/);
  assert.match(text, /Android builds/);
  assert.match(text, /resource import/);
  assert.match(text, /editor validation/);
  assert.match(text, /Automated game UI interaction/);
  assert.match(text, /release signing configuration/);
});

function fakeRelay(calls) {
  let sequence = 0;
  return {
    RELAY: {
      idFromName: () => "regen-global-relay",
      get: () => ({
        fetch: async (url, init) => {
          const route = new URL(url).pathname;
          const body = JSON.parse(init.body);
          calls.push({ route, body });
          if (route === "/enqueue") {
            sequence += 1;
            return new Response(JSON.stringify({ jobId: "00000000-0000-4000-8000-" + String(sequence).padStart(12, "0"), status: "queued" }), { status: 200 });
          }
          if (route === "/status") {
            return new Response(JSON.stringify({ job: { status: "completed", result: { ok: true } } }), { status: 200 });
          }
          return new Response(JSON.stringify({ ok: true }), { status: 200 });
        }
      })
    }
  };
}

test("device tools queue project inspection, search, file I/O and build/test jobs", async () => {
  const calls = [];
  const env = fakeRelay(calls);
  const initialized = await mcp({
    jsonrpc: "2.0", id: 1, method: "initialize",
    params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "unit-test", version: "1" } }
  }, undefined, env);
  const session = initialized.response.headers.get("mcp-session-id");
  assert.ok(session);

  const call = async (id, name, args = {}) => {
    const result = await mcp({ jsonrpc: "2.0", id, method: "tools/call", params: { name, arguments: args } }, session, env);
    assert.equal(result.response.status, 200);
    assert.equal(result.data.result.isError, undefined);
    return JSON.parse(result.data.result.content[0].text);
  };

  await call(2, "regen_device_project_inspect");
  await call(3, "regen_device_search", { query: "extends CharacterBody3D", max_results: 10 });
  await call(4, "regen_device_list", { path: "scenes" });
  await call(5, "regen_device_read", { path: "project.godot" });
  await call(6, "regen_device_write", { path: "scripts/player.gd", content: "extends CharacterBody3D\\n" });
  await call(7, "regen_device_apply_patch", { patches: [{ path: "scripts/player.gd", content: "extends CharacterBody3D\\nfunc _ready(): pass\\n" }, { path: "scenes/main.tscn", content: "[gd_scene format=3]\\n" }] });
  const build = await call(8, "regen_device_build", { mode: "apk", preset: "Android", output: "builds/game.apk" });
  const testResult = await call(9, "regen_device_test_project");

  const queued = calls.filter(item => item.route === "/enqueue").map(item => item.body.command);
  assert.deepEqual(queued.map(item => item.type), ["inspect", "search", "list", "read", "write", "apply_patch", "engine_task", "debug_cycle"]);
  assert.equal(queued[1].query, "extends CharacterBody3D");
  assert.equal(queued[4].path, "scripts/player.gd");
  assert.equal(queued[5].patches.length, 2);
  assert.equal(queued[6].operation, "export_apk");
  assert.equal(queued[6].preset, "Android");
  assert.equal(queued[6].output, "builds/game.apk");
  assert.deepEqual(build.build.preflight, ["import", "validate"]);
  assert.equal(testResult.status, "queued");
});

test("Ziyu addon installation queues the current pinned revision", async () => {
  const calls = [];
  const env = fakeRelay(calls);
  const initialized = await mcp({
    jsonrpc: "2.0", id: 1, method: "initialize",
    params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "unit-test", version: "1" } }
  }, undefined, env);
  const session = initialized.response.headers.get("mcp-session-id");
  assert.ok(session);

  const response = await mcp({
    jsonrpc: "2.0", id: 2, method: "tools/call",
    params: { name: "regen_device_install_ai_addon", arguments: {} }
  }, session, env);
  assert.equal(response.response.status, 200);
  assert.equal(response.data.result.isError, undefined);
  const command = calls.find(item => item.route === "/enqueue")?.body.command;
  assert.equal(command?.type, "install_ai_addon");
  assert.equal(command?.revision, "557769701638218843bbaf78f22f8f4e7e226fbf");
  assert.match(response.data.result.content[0].text, /Ziyu bottom panel/);
  assert.match(response.data.result.content[0].text, /Local GGUF is the default/);
  assert.match(response.data.result.content[0].text, /copied model checksum/);
});

test("3D Android starter queues six files and directs users to install the full Ziyu dock", async () => {
  const calls = [];
  const env = fakeRelay(calls);
  const initialized = await mcp({
    jsonrpc: "2.0", id: 1, method: "initialize",
    params: { protocolVersion: "2025-11-25", capabilities: {}, clientInfo: { name: "unit-test", version: "1" } }
  }, undefined, env);
  const session = initialized.response.headers.get("mcp-session-id");
  assert.ok(session);

  const response = await mcp({
    jsonrpc: "2.0", id: 2, method: "tools/call",
    params: {
      name: "regen_device_create_game_project",
      arguments: { title: "Project Aetheria", perspective: "3d", platform: "android" }
    }
  }, session, env);
  assert.equal(response.response.status, 200);
  assert.equal(response.data.result.isError, undefined);
  const payload = JSON.parse(response.data.result.content[0].text);
  const command = calls.find(item => item.route === "/enqueue")?.body.command;
  assert.equal(command?.type, "project_files");
  assert.equal(command?.files.length, 6);
  assert.equal(payload.template.files.length, 6);
  assert.match(payload.next, /regen_device_install_ai_addon/);
  assert.match(payload.next, /operation=validate/);
  assert.match(payload.next, /operation=smoke_test/);
});
