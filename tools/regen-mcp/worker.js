import { ReGenRelay } from "./relay-do.js";
import { createGameTemplate } from "./game-template.mjs";
const SERVER = { name: "regen-engine-mcp", version: "0.4.7" };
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
  },
  {
    name: "regen_pair_device",
    description: "Pair this MCP session with a ReGen agent running on the user's device. The agent displays a one-time pairing code locally.",
    inputSchema: { type: "object", properties: { pairing_code: { type: "string", pattern: "^[a-f0-9]{24}$" } }, required: ["pairing_code"], additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  },
  {
    name: "regen_device_workspace",
    description: "Read the name and safe capabilities of the paired local ReGen workspace.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  },
  {
    name: "regen_device_list",
    description: "List files and folders in the paired workspace. Paths are relative to the configured project root.",
    inputSchema: { type: "object", properties: { path: { type: "string", maxLength: 512 } }, additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  },
  {
    name: "regen_device_project_inspect",
    description: "Inspect the paired Godot workspace: project name, main scene, renderer, autoloads, input actions, file counts and extension inventory. Read-only; excludes hidden/cache/build directories.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  },
  {
    name: "regen_device_search",
    description: "Search text in project scripts, scenes, resources and documentation. Returns matching file paths, line numbers and excerpts. Skips hidden/cache/build directories and binary or oversized files; read-only.",
    inputSchema: { type: "object", properties: { query: { type: "string", minLength: 1, maxLength: 200 }, path: { type: "string", maxLength: 512 }, max_results: { type: "integer", minimum: 1, maximum: 50 }, case_sensitive: { type: "boolean" } }, required: ["query"], additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  },
  {
    name: "regen_device_read",
    description: "Read a UTF-8 text file up to 1 MiB from the paired workspace.",
    inputSchema: { type: "object", properties: { path: { type: "string", minLength: 1, maxLength: 512 } }, required: ["path"], additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  },
  {
    name: "regen_device_write",
    description: "Queue a UTF-8 text file write up to 512 KiB. The paired device agent displays the exact path, byte count and hash, then requires local terminal confirmation.",
    inputSchema: { type: "object", properties: { path: { type: "string", minLength: 1, maxLength: 512 }, content: { type: "string", maxLength: 500000 } }, required: ["path", "content"], additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false }
  },
  {
    name: "regen_device_apply_patch",
    description: "Apply a reviewed multi-file Godot project patch containing 1-40 UTF-8 files. It can create or update scripts, scenes, resources and config. The paired device prints every path, previous/next SHA-256 and byte count, saves backups for updated files, and requires the exact word PATCH. It rejects duplicate paths, traversal, symlinks, Git/Godot internals, and stale files changed after preview.",
    inputSchema: { type: "object", properties: { patches: { type: "array", minItems: 1, maxItems: 40, items: { type: "object", properties: { path: { type: "string", minLength: 1, maxLength: 512 }, content: { type: "string", maxLength: 500000 } }, required: ["path", "content"], additionalProperties: false } } }, required: ["patches"], additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false }
  },
  {
    name: "regen_device_publish_github_release",
    description: "Publish a local build artifact to a GitHub Release in the repository configured by REGEN_GITHUB_REPO. The local device must have REGEN_GITHUB_TOKEN with repository Contents write permission. Only files under builds/ can be published, up to 500 MiB, and the local terminal requires PUBLISH confirmation. The token never leaves the device.",
    inputSchema: { type: "object", properties: { tag: { type: "string", minLength: 1, maxLength: 80 }, title: { type: "string", minLength: 1, maxLength: 120 }, notes: { type: "string", maxLength: 5000 }, artifact_path: { type: "string", minLength: 1, maxLength: 240 } }, required: ["tag", "title", "artifact_path"], additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true }
  },
  {
    name: "regen_device_create_game_project",
    description: "Generate a minimal Godot 4 starter project with project.godot, a runnable 2D or 3D main scene, a GDScript controller/demo, a README, and a basic Ziyu placeholder. Creates six new files in the paired workspace and requires local CREATE confirmation. Use an empty project folder because existing files are never overwritten.",
    inputSchema: { type: "object", properties: { title: { type: "string", minLength: 1, maxLength: 80 }, perspective: { type: "string", enum: ["2d", "3d"] }, platform: { type: "string", enum: ["desktop", "android", "ios", "web", "desktop-and-mobile"] } }, required: ["title", "perspective"], additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false }
  },
  {
    name: "regen_device_install_ai_addon",
    description: "Install or update the ReGen AI editor dock in an existing Godot/ReGen project. Downloads a pinned addon revision, enables it in project.godot, backs up replaced files, and requires the local operator to type INSTALL.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true }
  },
  {
    name: "regen_device_create_project_files",
    description: "Create 1-40 new UTF-8 project files in one reviewed batch. Supports Godot scenes, scripts, resources, and configuration files. Total limit 1 MiB; existing files are never overwritten; the local agent lists every path and hash and requires CREATE confirmation.",
    inputSchema: { type: "object", properties: { files: { type: "array", minItems: 1, maxItems: 40, items: { type: "object", properties: { path: { type: "string", minLength: 1, maxLength: 512 }, content: { type: "string", maxLength: 500000 } }, required: ["path", "content"], additionalProperties: false } } }, required: ["files"], additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false }
  },
  {
    name: "regen_device_asset_import",
    description: "Download a generated or supplied 3D model, animation, texture, or audio asset into the paired project. HTTPS host must be allowlisted in REGEN_ASSET_HOSTS; destination is restricted to assets/ subfolders; maximum 50 MiB; the local terminal must confirm the exact file before it is written.",
    inputSchema: { type: "object", properties: { url: { type: "string", format: "uri", maxLength: 8192 }, path: { type: "string", minLength: 1, maxLength: 512 } }, required: ["url", "path"], additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: true }
  },
  {
    name: "regen_device_debug_cycle",
    description: "Run a fixed Godot debugging cycle on the paired project: headless editor validation, then a 120-frame headless smoke test if validation passes. Returns bounded logs and parsed ERROR/WARNING diagnostics with resource paths and line numbers when present. It does not modify project files; the assistant can review diagnostics, propose a patch through the separately approved file-write tool, then rerun the cycle.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  },
  {
    name: "regen_device_blender_task",
    description: "Run fixed, locally approved Blender operations for a project: version, setup_scene (camera, lights, ground), import_asset (GLB/GLTF/FBX/OBJ from assets/models), animate_turntable (keyframes and looping interpolation), render_preview (PNG under builds/), and export_glb (under builds/). Requires Blender installed on the paired device. No user-supplied Python or arbitrary commands are executed.",
    inputSchema: { type: "object", properties: { operation: { type: "string", enum: ["version", "setup_scene", "import_asset", "animate_turntable", "render_preview", "export_glb"] }, asset_path: { type: "string", maxLength: 240 }, output_path: { type: "string", maxLength: 240 }, frames: { type: "integer", minimum: 24, maximum: 600 } }, required: ["operation"], additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false }
  },
  {
    name: "regen_device_build",
    description: "Build the paired Godot project using an existing export preset. Select debug, release, apk, or aab. The local agent first imports resources and validates the project, then exports only when both preflight stages pass. Outputs must be placed under builds/. Android variants need Android export templates and a valid Android preset. Requires local RUN confirmation.",
    inputSchema: { type: "object", properties: { mode: { type: "string", enum: ["debug", "release", "apk", "aab"] }, preset: { type: "string", minLength: 1, maxLength: 80 }, output: { type: "string", minLength: 1, maxLength: 240 } }, required: ["mode", "preset", "output"], additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false }
  },
  {
    name: "regen_device_test_project",
    description: "Test the paired project by running Godot headless editor validation followed by a 120-frame smoke test, stopping on the first failure and returning parsed errors and warnings. Requires the local operator to type DEBUG.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  },
  {
    name: "regen_device_engine_task",
    description: "Run a fixed Godot CLI operation: version, import, validate, smoke_test, export_debug, export_release, export_apk, or export_aab. Export operations automatically run resource import and editor validation before building. Every operation requires local terminal confirmation. No arbitrary shell commands are accepted.",
    inputSchema: { type: "object", properties: { operation: { type: "string", enum: ["version", "import", "validate", "smoke_test", "export_debug", "export_release", "export_apk", "export_aab"] }, preset: { type: "string", maxLength: 80 }, output: { type: "string", maxLength: 240 } }, required: ["operation"], additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: false, openWorldHint: false }
  },
  {
    name: "regen_device_job_status",
    description: "Check whether a queued workspace operation has completed on the paired device.",
    inputSchema: { type: "object", properties: { job_id: { type: "string", format: "uuid" } }, required: ["job_id"], additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: true, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  },
  {
    name: "regen_unpair_device",
    description: "Revoke the device pairing for this MCP session.",
    inputSchema: { type: "object", properties: {}, additionalProperties: false },
    securitySchemes: [{ type: "noauth" }],
    annotations: { readOnlyHint: false, destructiveHint: true, idempotentHint: true, openWorldHint: false }
  }
];

function responseHeaders(origin) {
  const h = {
    "content-type": "application/json; charset=utf-8",
    "cache-control": "no-store",
    "access-control-allow-methods": "POST, GET, OPTIONS",
    "access-control-allow-headers": "content-type, accept, mcp-protocol-version, mcp-session-id, last-event-id",
    "access-control-expose-headers": "MCP-Protocol-Version, mcp-session-id",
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
async function sha256Hex(value) {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(value));
  return Array.from(new Uint8Array(digest), b => b.toString(16).padStart(2, "0")).join("");
}
async function relayCall(env, route, payload) {
  if (!env.RELAY) throw new Error("Device relay is not configured on the Worker.");
  const stub = env.RELAY.get(env.RELAY.idFromName("regen-global-relay"));
  const response = await stub.fetch("https://regen-relay" + route, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || "Relay request failed.");
  return data;
}
function engineInfo() {
  return {
    name: "ReGen Engine",
    upstream: "Godot Engine",
    repository: "https://github.com/cezii-pixel/ReGen-Godot-",
    branch: "feature/game-pipeline-v1",
    baseline: "Godot 4.8-rc",
    bridge_version: SERVER.version,
    remote_mode: "paired-device-workspace",
    local_editor_connected: false
  };
}
function capabilities() {
  return {
    implemented: [
      "MCP Streamable HTTP endpoint and one-time paired-device relay",
      "Workspace-scoped file listing, UTF-8 reads, text search with file/line excerpts, and project metadata inspection",
      "Locally confirmed file writes, transactional multi-file create/update patches with backups and rollback, reviewed project scaffolding, and generated 2D/3D Godot starter projects",
      "Allowlisted HTTPS 3D model, animation, texture, and audio asset imports with local approval",
      "Allowlisted Godot CLI version, resource import, editor validation, headless smoke testing, structured diagnostics, and a guarded export pipeline that imports and validates before desktop or Android builds",
      "Fixed Blender scene setup, GLB/GLTF/FBX/OBJ import, turntable keyframe animation, PNG rendering, and GLB export",
      "Local terminal confirmation for every engine task",
      "Locally approved GitHub Release publishing with device-only credentials",
      "No arbitrary shell command interface"
    ],
    not_yet_implemented: [
      "Godot Editor GUI automation and live scene manipulation",
      "AI mesh generation from text or images inside the engine; Blender is an optional external DCC executable and requires local installation",
      "Automated game UI interaction, visual playtesting, and in-engine screenshot capture",
      "Autonomous source patching without local review; the assistant can inspect diagnostics and request separately approved file edits and retests",
      "App-store and Steam distribution, package signing, and store metadata"
    ],
    requirements: ["A paired device with Node.js 20+", "Godot editor executable available as godot or REGEN_GODOT_BIN", "Installed export templates and configured export_presets.cfg for builds", "Android release signing configuration for a signed AAB; debug APK export does not require a release keystore"],
    security_model: "Session-bound paired device; workspace-scoped operations; fixed argument allowlist; no shell; explicit local terminal confirmation."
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
async function handle(request, env) {
  const url = new URL(request.url);
  const origin = request.headers.get("Origin");
  if (!validOrigin(request)) return json({ error: "Origin is not allowed." }, 403, null);
  if (url.pathname.startsWith("/device/")) {
    if (request.method !== "POST") return json({ error: "POST required." }, 405, origin);
    if (!env.RELAY) return json({ error: "Device relay is not configured." }, 503, origin);
    const route = url.pathname.slice("/device".length);
    if (!["/register", "/poll", "/result"].includes(route)) return json({ error: "Not found." }, 404, origin);
    const rawDevice = await request.text();
    if (rawDevice.length > 1500000) return json({ error: "Request too large." }, 413, origin);
    const stub = env.RELAY.get(env.RELAY.idFromName("regen-global-relay"));
    return stub.fetch("https://regen-relay" + route, { method: "POST", headers: { "content-type": "application/json" }, body: rawDevice });
  }
  if (request.method === "OPTIONS") {
    return new Response(null, { status: 204, headers: {
      ...responseHeaders(origin),
      "access-control-max-age": "86400"
    }});
  }
  if (url.pathname === "/health") {
    if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "Method not allowed." }, 405, origin);
    return json({ ok: true, server: SERVER, endpoint: "/mcp", mode: "paired-device-workspace", protocols: SUPPORTED_PROTOCOLS }, 200, origin);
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
  if (raw.length > 1500000) return json({ error: "Request too large." }, 413, origin);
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
    const sessionId = crypto.randomUUID();
    return new Response(JSON.stringify({ jsonrpc: "2.0", id, result: {
      protocolVersion: selected,
      capabilities: { tools: { listChanged: false } },
      serverInfo: SERVER,
      instructions: "Pair a local ReGen agent with regen_pair_device. Workspace operations are limited to the configured project root. File writes, project creation, asset imports, and fixed Godot/Blender tasks require local terminal confirmation. Arbitrary shell and user-supplied Python execution are not exposed."
    }}), { status: 200, headers: { ...responseHeaders(origin), "mcp-session-id": sessionId } });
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
      const sessionId = request.headers.get("mcp-session-id");
      if (params.name === "regen_pair_device") {
        if (!sessionId || !/^[a-f0-9-]{36}$/i.test(sessionId)) throw new Error("MCP session ID missing. Reconnect and retry.");
        if (!/^[a-f0-9]{24}$/i.test(args.pairing_code || "")) throw new Error("Pairing code must contain 24 hexadecimal characters.");
        const paired = await relayCall(env, "/pair", { pairingHash: await sha256Hex(args.pairing_code.toLowerCase()), sessionId });
        return rpc(id, textResult({ paired: true, device: paired.device, scope: "workspace files, project creation, asset imports, and allowlisted Godot/Blender operations" }), origin);
      }
      if (params.name === "regen_device_publish_github_release") {
        if (!sessionId) throw new Error("MCP session is missing. Reconnect and pair the device.");
        const command = { type: "publish_release", tag: args.tag, title: args.title, notes: args.notes || "", artifact_path: args.artifact_path };
        const queued = await relayCall(env, "/enqueue", { sessionId, command });
        return rpc(id, textResult({ job_id: queued.jobId, status: queued.status, local_confirmation: "The device checks its local GitHub token and build artifact, then requires PUBLISH confirmation. The token is never sent to this MCP server.", next: "Call regen_device_job_status after the local agent finishes publishing." }), origin);
      }
      if (params.name === "regen_device_install_ai_addon") {
        if (!sessionId) throw new Error("MCP session is missing. Reconnect and pair the device.");
        const queued = await relayCall(env, "/enqueue", { sessionId, command: { type: "install_ai_addon", revision: "557769701638218843bbaf78f22f8f4e7e226fbf" } });
        return rpc(id, textResult({ job_id: queued.jobId, status: queued.status, local_confirmation: "The paired device downloads the pinned addon source, shows all target paths and hashes, backs up replaced files, and requires INSTALL confirmation.", next: "Open the project in ReGen and select the Ziyu bottom panel. Local GGUF is the default; Ziyu checks free storage and the copied model checksum before replacing a model. OpenRouter is optional cloud mode." }), origin);
      }
      if (params.name === "regen_device_create_game_project") {
        if (!sessionId) throw new Error("MCP session is missing. Reconnect and pair the device.");
        const files = createGameTemplate({ title: args.title, perspective: args.perspective, platform: args.platform || "desktop" });
        const queued = await relayCall(env, "/enqueue", { sessionId, command: { type: "project_files", files } });
        return rpc(id, textResult({ job_id: queued.jobId, status: queued.status, template: { title: args.title, perspective: args.perspective, platform: args.platform || "desktop", files: files.map(file => file.path) }, local_confirmation: "The paired device lists six new files and requires CREATE confirmation. Existing files are never overwritten.", next: "After creation, call regen_device_install_ai_addon to install the full Ziyu dock, then run regen_device_engine_task with operation=validate and operation=smoke_test." }), origin);
      }
      if (params.name === "regen_device_create_project_files") {
        if (!sessionId) throw new Error("MCP session is missing. Reconnect and pair the device.");
        const queued = await relayCall(env, "/enqueue", { sessionId, command: { type: "project_files", files: args.files } });
        return rpc(id, textResult({ job_id: queued.jobId, status: queued.status, local_confirmation: "The paired device lists all new file paths and hashes and requires CREATE confirmation.", next: "After file creation, run regen_device_engine_task with operation=validate or import." }), origin);
      }
      if (params.name === "regen_device_asset_import") {
        if (!sessionId) throw new Error("MCP session is missing. Reconnect and pair the device.");
        const queued = await relayCall(env, "/enqueue", { sessionId, command: { type: "asset_import", url: args.url, path: args.path } });
        return rpc(id, textResult({ job_id: queued.jobId, status: queued.status, local_confirmation: "The device agent downloads from an allowlisted HTTPS host, displays the file hash, and waits for IMPORT confirmation.", next: "After the import completes, call regen_device_engine_task with operation=import to let Godot process the new asset." }), origin);
      }
      if (params.name === "regen_device_debug_cycle") {
        if (!sessionId) throw new Error("MCP session is missing. Reconnect and pair the device.");
        const queued = await relayCall(env, "/enqueue", { sessionId, command: { type: "debug_cycle" } });
        return rpc(id, textResult({ job_id: queued.jobId, status: queued.status, local_confirmation: "The paired device requires the exact word DEBUG in its terminal. The task runs validation and then a smoke test if validation succeeds.", next: "Call regen_device_job_status to read logs and parsed diagnostics. After an approved fix, run this tool again." }), origin);
      }
      if (params.name === "regen_device_blender_task") {
        if (!sessionId) throw new Error("MCP session is missing. Reconnect and pair the device.");
        const command = { type: "blender_task", operation: args.operation };
        if (args.asset_path !== undefined) command.asset_path = args.asset_path;
        if (args.output_path !== undefined) command.output_path = args.output_path;
        if (args.frames !== undefined) command.frames = args.frames;
        const queued = await relayCall(env, "/enqueue", { sessionId, command });
        return rpc(id, textResult({ job_id: queued.jobId, status: queued.status, local_confirmation: "The paired device requires the exact word BLENDER in its terminal. Only fixed Blender operations are available.", next: "Call regen_device_job_status after the Blender task completes." }), origin);
      }
      if (params.name === "regen_device_build") {
        if (!sessionId) throw new Error("MCP session is missing. Reconnect and pair the device.");
        const operations = { debug: "export_debug", release: "export_release", apk: "export_apk", aab: "export_aab" };
        const operation = operations[args.mode];
        if (!operation) throw new Error("Unsupported build mode.");
        const command = { type: "engine_task", operation, preset: args.preset, output: args.output };
        const queued = await relayCall(env, "/enqueue", { sessionId, command });
        return rpc(id, textResult({
          job_id: queued.jobId,
          status: queued.status,
          build: { mode: args.mode, preset: args.preset, output: args.output, preflight: ["import", "validate"] },
          local_confirmation: "The paired device will import resources and validate the project first. It will only build if both checks pass. Type RUN in the local terminal when prompted.",
          next: "Call regen_device_job_status with this job_id to inspect preflight results, build output and artifact path."
        }), origin);
      }
      if (params.name === "regen_device_test_project" || params.name === "regen_device_debug_cycle") {
        if (!sessionId) throw new Error("MCP session is missing. Reconnect and pair the device.");
        const queued = await relayCall(env, "/enqueue", { sessionId, command: { type: "debug_cycle" } });
        return rpc(id, textResult({ job_id: queued.jobId, status: queued.status, local_confirmation: "The paired device requires the exact word DEBUG in its terminal. The task runs editor validation and then a 120-frame smoke test if validation passes.", next: "Call regen_device_job_status to read logs and parsed diagnostics. Review any proposed fix, then run this test again." }), origin);
      }
      if (params.name === "regen_device_engine_task") {
        if (!sessionId) throw new Error("MCP session is missing. Reconnect and pair the device.");
        const command = { type: "engine_task", operation: args.operation };
        if (args.preset !== undefined) command.preset = args.preset;
        if (args.output !== undefined) command.output = args.output;
        const queued = await relayCall(env, "/enqueue", { sessionId, command });
        return rpc(id, textResult({ job_id: queued.jobId, status: queued.status, local_confirmation: "Type RUN in the paired device terminal when prompted. Export operations automatically import and validate before building.", next: "Call regen_device_job_status with this job_id after the local agent completes the task." }), origin);
      }
      if (["regen_device_project_inspect", "regen_device_search"].includes(params.name)) {
        if (!sessionId) throw new Error("MCP session is missing. Reconnect and pair the device.");
        const command = params.name === "regen_device_project_inspect" ? { type: "inspect" } : {
          type: "search", query: args.query, path: args.path || "", max_results: args.max_results || 30, case_sensitive: args.case_sensitive === true
        };
        const queued = await relayCall(env, "/enqueue", { sessionId, command });
        return rpc(id, textResult({ job_id: queued.jobId, status: queued.status, next: "Call regen_device_job_status with this job_id after the paired agent completes the read-only inspection." }), origin);
      }
      if (params.name === "regen_device_apply_patch") {
        if (!sessionId) throw new Error("MCP session is missing. Reconnect and pair the device.");
        const queued = await relayCall(env, "/enqueue", { sessionId, command: { type: "apply_patch", patches: args.patches } });
        return rpc(id, textResult({
          job_id: queued.jobId,
          status: queued.status,
          local_confirmation: "The local agent previews every patch, displays old/new hashes, creates backups for replaced files and requires the exact word PATCH before applying the transaction.",
          next: "After the local agent completes the transaction, inspect the returned backup directory and run regen_device_test_project to validate the resulting project."
        }), origin);
      }
      if (["regen_device_workspace", "regen_device_list", "regen_device_read", "regen_device_write"].includes(params.name)) {
        if (!sessionId) throw new Error("MCP session is missing. Reconnect and pair the device.");
        const type = ({ regen_device_workspace: "workspace", regen_device_list: "list", regen_device_read: "read", regen_device_write: "write" })[params.name];
        const command = { type };
        if (args.path !== undefined) command.path = args.path;
        if (args.content !== undefined) command.content = args.content;
        const queued = await relayCall(env, "/enqueue", { sessionId, command });
        return rpc(id, textResult({ job_id: queued.jobId, status: queued.status, next: "Call regen_device_job_status with this job_id after the local agent processes it." }), origin);
      }
      if (params.name === "regen_device_job_status") {
        if (!sessionId) throw new Error("MCP session is missing.");
        const result = await relayCall(env, "/status", { sessionId, jobId: args.job_id });
        return rpc(id, textResult(result.job), origin);
      }
      if (params.name === "regen_unpair_device") {
        if (!sessionId) throw new Error("MCP session is missing.");
        const result = await relayCall(env, "/unpair", { sessionId });
        return rpc(id, textResult(result), origin);
      }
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
  async fetch(request, env) {
    try { return await handle(request, env); }
    catch { return json({ error: "Internal server error." }, 500, request.headers.get("Origin")); }
  }
};

export { ReGenRelay };
