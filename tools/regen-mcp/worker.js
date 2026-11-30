const SERVER = { name: "regen-engine-mcp", version: "0.1.0" };
const TOOLS = [
  {
    name: "regen_engine_info",
    description: "Get verified identity and repository details for the ReGen Engine fork. Read-only.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false }
  },
  {
    name: "regen_capabilities",
    description: "List the ReGen MCP bridge capabilities and clearly distinguish implemented features from planned local-editor features.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false }
  },
  {
    name: "regen_project_blueprint",
    description: "Create a structured project blueprint for a game intended for ReGen. This plans files and scenes but does not write to the user's device or run the engine.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", minLength: 1, maxLength: 80 },
        genre: { type: "string", maxLength: 60 },
        platform: { type: "string", enum: ["desktop", "android", "ios", "web", "desktop-and-mobile"] },
        description: { type: "string", minLength: 1, maxLength: 2000 },
        perspective: { type: "string", enum: ["2d", "3d", "2.5d"] }
      },
      required: ["title", "genre", "platform", "description"],
      additionalProperties: false
    }
  }
];

function json(data, status = 200) {
  return new Response(JSON.stringify(data), {
    status,
    headers: {
      "content-type": "application/json; charset=utf-8",
      "access-control-allow-origin": "*",
      "access-control-allow-methods": "POST, OPTIONS",
      "access-control-allow-headers": "content-type, mcp-session-id, mcp-protocol-version",
      "cache-control": "no-store"
    }
  });
}
function rpc(id, result) { return json({ jsonrpc: "2.0", id, result }); }
function fail(id, code, message) { return json({ jsonrpc: "2.0", id, error: { code, message } }, 200); }
function textResult(value) {
  return { content: [{ type: "text", text: typeof value === "string" ? value : JSON.stringify(value, null, 2) }] };
}

function engineInfo() {
  return {
    name: "ReGen Engine",
    upstream: "Godot Engine",
    repository: "https://github.com/cezii-pixel/ReGen-Godot-",
    branch: "master",
    baseline: "Godot 4.8-rc",
    integration: "Initial remote MCP endpoint",
    execution: "No local editor connection is configured yet"
  };
}

function capabilities() {
  return {
    implemented: [
      "Remote MCP over HTTP POST",
      "Engine metadata lookup",
      "Capability discovery",
      "Game project blueprint generation"
    ],
    not_yet_implemented: [
      "Create or edit project files on a device",
      "Open scenes in a running ReGen editor",
      "Run or debug a game on the user's device",
      "Import assets into the local project",
      "Build APKs from the user's local editor"
    ],
    next_component: "A paired, authenticated ReGen Local Bridge with workspace-scoped access and explicit approval for file changes."
  };
}

function blueprint(args) {
  const title = String(args.title || "").trim();
  const genre = String(args.genre || "").trim();
  const description = String(args.description || "").trim();
  const platform = String(args.platform || "desktop");
  const perspective = String(args.perspective || "3d");
  if (!title || !genre || !description) throw new Error("title, genre, and description are required.");
  if (title.length > 80 || description.length > 2000) throw new Error("Input exceeds the allowed length.");
  const slug = title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 48) || "regen_game";
  const mainScene = perspective === "2d" ? "Main2D.tscn" : "Main3D.tscn";
  return {
    status: "blueprint_only",
    notice: "This is a planning artifact. No files have been created and no game has been run.",
    project: { title, slug, genre, platform, perspective, description },
    proposed_structure: [
      "project.godot",
      "scenes/" + mainScene,
      "scenes/levels/",
      "scenes/characters/",
      "scripts/",
      "assets/models/",
      "assets/textures/",
      "assets/audio/",
      "ui/",
      "tests/"
    ],
    implementation_sequence: [
      "Create the project and configure the target renderer and input map.",
      "Build the main scene and one playable vertical slice.",
      "Add core gameplay systems and UI.",
      "Add assets with documented licenses and optimized import settings.",
      "Run editor validation and platform-specific tests."
    ],
    engine: "ReGen Engine (Godot-based fork)",
    next_step: "Connect an authenticated local bridge before enabling file creation, run, debug, or build tools."
  };
}

async function handle(request) {
  const url = new URL(request.url);
  if (url.pathname === "/health") {
    return json({ ok: true, server: SERVER, endpoint: "/mcp", mode: "read-only-planning" });
  }
  if (url.pathname !== "/mcp") return json({ error: "Not found" }, 404);
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: {
    "access-control-allow-origin": "*",
    "access-control-allow-methods": "POST, OPTIONS",
    "access-control-allow-headers": "content-type, mcp-session-id, mcp-protocol-version",
    "access-control-max-age": "86400"
  }});
  if (request.method !== "POST") return json({ error: "Use POST for stateless MCP. GET is not supported." }, 405);
  const raw = await request.text();
  if (raw.length > 65536) return json({ error: "Request too large" }, 413);
  let body;
  try { body = JSON.parse(raw); } catch { return fail(null, -32700, "Parse error"); }
  const { id = null, method, params = {} } = body || {};
  if (method === "notifications/initialized" || method === "notifications/cancelled") {
    return new Response(null, { status: 202 });
  }
  if (method === "initialize") {
    return rpc(id, {
      protocolVersion: params.protocolVersion || "2025-06-18",
      capabilities: { tools: { listChanged: false } },
      serverInfo: SERVER,
      instructions: "ReGen MCP v0.1 is currently read-only and planning-only. It cannot create files, execute code, or control a local editor yet."
    });
  }
  if (method === "ping") return rpc(id, {});
  if (method === "tools/list") return rpc(id, { tools: TOOLS });
  if (method === "tools/call") {
    const name = params.name;
    const args = params.arguments || {};
    try {
      if (name === "regen_engine_info") return rpc(id, textResult(engineInfo()));
      if (name === "regen_capabilities") return rpc(id, textResult(capabilities()));
      if (name === "regen_project_blueprint") return rpc(id, textResult(blueprint(args)));
      return fail(id, -32602, "Unknown tool: " + String(name));
    } catch (error) {
      return rpc(id, { ...textResult({ error: error.message }), isError: true });
    }
  }
  if (method === "resources/list") return rpc(id, { resources: [] });
  if (method === "prompts/list") return rpc(id, { prompts: [] });
  return fail(id, -32601, "Method not found: " + String(method));
}

export default {
  async fetch(request) {
    try { return await handle(request); }
    catch { return json({ error: "Internal server error" }, 500); }
  }
};
