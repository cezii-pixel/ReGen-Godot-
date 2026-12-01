import test from "node:test";
import assert from "node:assert/strict";
import worker from "./worker.js";

async function mcp(request, sessionId) {
  const headers = { "content-type": "application/json", "accept": "application/json, text/event-stream" };
  if (sessionId) {
    headers["mcp-session-id"] = sessionId;
    headers["MCP-Protocol-Version"] = "2025-11-25";
  }
  const response = await worker.fetch(new Request("https://regen.test/mcp", {
    method: "POST",
    headers,
    body: JSON.stringify(request)
  }), {});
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
  assert.match(text, /Android APK export/);
  assert.match(text, /Android AAB export/);
  assert.match(text, /Automated game UI interaction/);
  assert.match(text, /release signing configuration/);
});
