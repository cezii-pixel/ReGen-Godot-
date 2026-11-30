const SERVER = { name: "regen-engine-mcp", version: "0.2.0" };
const SUPPORTED_PROTOCOLS = ["2025-11-25", "2025-06-18", "2025-03-26"];
const ALLOWED_ORIGINS = new Set(["https://chatgpt.com", "https://chat.openai.com"]);
const TOOLS = [
  {
    name: "regen_engine_info",
    description: "Read verified ReGen Engine repository identity and baseline information. No files are changed.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  },
  {
    name: "regen_capabilities",
    description: "Report which ReGen bridge features are implemented and which still require a local bridge.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  },
  {
    name: "regen_project_blueprint",
    description: "Generate a structured, text-only game project blueprint. Does not create files, execute commands, or build an APK.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", minLength: 1, maxLength: 80 },
        genre: { type: "string", minLength: 1, maxLength: 60 },
        platform: { type: "string", enum: ["desktop", "android", "ios", "web", "desktop-and-mobile"] },
        description: { type: "string", minLength: 1, maxLength: 2000 },
        perspective: { type: "string", enum: ["2d", "3d", "2.5d"] }
      },
      required: ["title", "genre", "platform", "description"],
      additionalProperties: false
    },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  }
];

function responseHeaders(origin) {
  const h = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "access-control-allow-methods": "POST, GET, OPTIONS",
    "access-control-allow-headers": "content-type, accept, mcp-protocol-version, mcp-session-id, last-event-id",
    "access-control-expose-headers": "MCP-Protocol-Version",
    "vary": "Origin"
  };
  if (origin && ALLOWED_ORIGINS.has(origin)) h["access-control-allow-origin"] = origin;
  return h;
}
function json(data, status = 200, origin = null) {
  return new Response(JSON.stringify(data), { status, headers: responseHeaders(origin) });
}
function rpc(id, result, origin) {
  return json({ jsonrpc: "2.0", id, result }, 200, origin);
}
function fail(id, code, message, status = 200, origin = null, data) {
  const error = { code, message };
  if (data !== undefined) error.data = data;
  return json({ jsonrpc: "2.0", id, error }, status, origin);
}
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
    bridge_version: SERVER.version,
    remote_mode: "read-only-planning",
    local_editor_connected: false
  };
}
function capabilities() {
  return {
    implemented: [
      "MCP Streamable HTTP JSON-RPC endpoint",
      "Protocol initialization and version negotiation (2025-03-26, 2025-06-18, 2025-11-25)",
      "Engine metadata lookup",
      "Capability discovery",
      "Text-only project blueprint generation"
    ],
    not_yet_implemented: [
      "Create or edit files on a user's device",
      "Open scenes in a running ReGen editor",
      "Run or debug a game on a user's device",
      "Import assets into a local project",
      "Build APKs from a local editor"
    ],
    security_model: "Public read-only endpoint; no filesystem, shell, deployment, or local-device access.",
    next_component: "An authenticated, paired ReGen Local Bridge with workspace-scoped access and explicit approval for every write or build."
  };
}
function blueprint(args) {
  if (!args || typeof args !== "object" || Array.isArray(args)) throw new Error("Arguments must be an object.");
  const title = typeof args.title === "string" ? args.title.trim() : "";
  const genre = typeof args.genre === "string" ? args.genre.trim() : "";
  const description = typeof args.description === "string" ? args.description.trim() : "";
  const platform = args.platform;
  const perspective = args.perspective || "3d";
  if (!title || !genre || !description) throw new Error("title, genre, and description are required.");
  if (title.length > 80 || genre.length > 60 || description.length > 2000) throw new Error("An input exceeds its allowed length.");
  if (!["desktop", "android", "ios", "web", "desktop-and-mobile"].includes(platform)) throw new Error("Unsupported platform.");
  if (!["2d", "3d", "2.5d"].includes(perspective)) throw new Error("Unsupported perspective.");
  const slug = title.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "_").replace(/^_+|_+$/g, "").slice(0, 48) || "regen_game";
  const mainScene = perspective === "2d" ? "Main2D.tscn" : "Main3D.tscn";
  return {
    status: "blueprint_only",
    notice: "Planning artifact only. No files were created and no game was run.",
    project: { title, slug, genre, platform, perspective, description },
    proposed_structure: [
      "project.godot", "scenes/" + mainScene, "scenes/levels/", "scenes/characters/",
      "scripts/", "assets/models/", "assets/textures/", "assets/audio/", "ui/", "tests/"
    ],
    implementation_sequence: [
      "Create the project and configure the target renderer and input map.",
      "Build the main scene and one playable vertical slice.",
      "Add core gameplay systems and UI.",
      "Add licensed assets with optimized import settings.",
      "Run editor validation and platform-specific tests."
    ],
    engine: "ReGen Engine (Godot-based fork)",
    next_step: "Pair an authenticated local bridge before enabling project file operations, editor control, or builds."
  };
}
function hasAccept(value, type) {
  return String(value || "").split(",").some(part => {
    const [name, ...params] = part.trim().toLowerCase().split(";");
    if (name !== type && name !== "*/*") return false;
    const q = params.find(x => x.trim().startsWith("q="));
    return !q || Number(q.split("=")[1]) > 0;
  });
}
function validOrigin(request) {
  const origin = request.headers.get("Origin");
  return !origin || ALLOWED_ORIGINS.has(origin);
}
async function handle(request) {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  if (!validOrigin(request)) return json({ error: "Origin is not allowed." }, 403, null);
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: {
      ...responseHeaders(origin),
      "access-control-max-age": "86400"
    }});
  }
  if (url.pathname === "/health") {
    if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "Method not allowed." }, 405, origin);
    return json({ ok: true, server: SERVER, endpoint: "/mcp", mode: "read-only-planning", protocols: SUPPORTED_PROTOCOLS }, 200, origin);
  }
  if (url.pathname !== "/mcp") return json({ error: "Not found." }, 404, origin);
  if (request.method === "GET" || request.method === "DELETE") {
    return json({ error: "This stateless endpoint supports POST only." }, 405, origin);
  }
  if (request.method !== "POST") return json({ error: "Method not allowed." }, 405, origin);
  if (!hasAccept(request.headers.get("Accept"), "application/json") || !hasAccept(request.headers.get("Accept"), "text/event-stream")) {
    return json({ error: "Accept must include application/json and text/event-stream." }, 406, origin);
  }
  const contentType = (request.headers.get("Content-Type") || "").split(";")[0].trim().toLowerCase();
  if (contentType !== "application/json") return json({ error: "Content-Type must be application/json." }, 415, origin);
  const raw = await request.text();
  if (raw.length > 65536) return json({ error: "Request too large." }, 413, origin);
  let body;
  try { body = JSON.parse(raw); } catch { return fail(null, -32700, "Parse error.", 400, origin); }
  if (!body || Array.isArray(body) || typeof body !== "object" || body.jsonrpc !== "2.0" || typeof body.method !== "string") {
    return fail(body && body.id !== undefined ? body.id : null, -32600, "Invalid Request.", 400, origin);
  }
  const id = Object.prototype.hasOwnProperty.call(body, "id") ? body.id : null;
  const params = body.params && typeof body.params === "object" && !Array.isArray(body.params) ? body.params : {};
  const method = body.method;
  const isNotification = !Object.prototype.hasOwnProperty.call(body, "id");
  if (isNotification) {
    if (method === "notifications/initialized" || method === "notifications/cancelled") return new Response(null, { status: 202, headers: responseHeaders(origin) });
    return new Response(null, { status: 202, headers: responseHeaders(origin) });
  }
  if (method === "initialize") {
    const requested = params.protocolVersion;
    const selected = SUPPORTED_PROTOCOLS.includes(requested) ? requested : SUPPORTED_PROTOCOLS[0];
    return rpc(id, {
      protocolVersion: selected,
      capabilities: { tools: { listChanged: false } },
      serverInfo: SERVER,
      instructions: "ReGen MCP is currently read-only and planning-only. It cannot create or modify files, execute shell commands, control a local editor, or build APKs."
    }, origin);
  }
  const protocol = request.headers.get("MCP-Protocol-Version") || "2025-03-26";
  if (!SUPPORTED_PROTOCOLS.includes(protocol)) {
    return fail(id, -32600, "Unsupported protocol version.", 400, origin, { supported: SUPPORTED_PROTOCOLS });
  }
  if (protocol !== "2025-03-26" && !request.headers.get("MCP-Protocol-Version")) {
    return fail(id, -32600, "MCP-Protocol-Version header is required after initialization.", 400, origin);
  }
  if (method === "ping") return rpc(id, {}, origin);
  if (method === "tools/list") return rpc(id, { tools: TOOLS }, origin);
  if (method === "tools/call") {
    if (!params.name || typeof params.name !== "string") return fail(id, -32602, "tools/call requires params.name.", 200, origin);
    const args = params.arguments || {};
    try {
      if (params.name === "regen_engine_info") return rpc(id, textResult(engineInfo()), origin);
      if (params.name === "regen_capabilities") return rpc(id, textResult(capabilities()), origin);
      if (params.name === "regen_project_blueprint") return rpc(id, textResult(blueprint(args)), origin);
      return fail(id, -32602, "Unknown tool: " + params.name, 200, origin);
    } catch (error) {
      return rpc(id, { ...textResult({ error: error.message }), isError: true }, origin);
    }
  }
  if (method === "resources/list") return rpc(id, { resources: [] }, origin);
  if (method === "prompts/list") return rpc(id, { prompts: [] }, origin);
  return fail(id, -32601, "Method not found: " + method, 404, origin);
}
export default {
  async fetch(request) {
    try { return await handle(request); }
    catch { return json({ error: "Internal server error." }, 500, request.headers.get("Origin")); }
  }
};
