const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" }
});
const validId = (v) => typeof v === "string" && /^[a-f0-9-]{36}$/i.test(v);
const validHash = (v) => typeof v === "string" && /^[a-f0-9]{64}$/i.test(v);
const validPath = (v) => typeof v === "string" && v.length > 0 && v.length <= 512 &&
  !v.startsWith("/") && !v.includes("\\") && !v.includes("\0") &&
  v.split("/").every((p) => p && p !== "." && p !== "..");

export class ReGenRelay {
  constructor(state) { this.state = state; this.storage = state.storage; }

  async fetch(request) {
    if (request.method !== "POST") return json({ error: "POST required." }, 405);
    let body;
    try { body = await request.json(); } catch { return json({ error: "Invalid JSON." }, 400); }
    const route = new URL(request.url).pathname;
    if (route === "/register") {
      const { deviceId, pairingHash, tokenHash, label } = body;
      if (!validId(deviceId) || !validHash(pairingHash) || !validHash(tokenHash)) return json({ error: "Invalid registration." }, 400);
      const pending = await this.storage.list({ prefix: "pair:" });
      for (const [pendingKey, pendingValue] of pending) {
        if (pendingValue.expiresAt < Date.now()) {
          await this.storage.delete(pendingKey);
          await this.storage.delete("device:" + pendingValue.deviceId);
        }
      }
      const remainingPending = await this.storage.list({ prefix: "pair:" });
      if (remainingPending.size >= 10) return json({ error: "Pairing queue is full. Retry later." }, 429);
      const key = "pair:" + pairingHash.toLowerCase();
      if (await this.storage.get(key)) return json({ error: "Pairing code already registered." }, 409);
      await this.storage.put("device:" + deviceId, {
        deviceId, tokenHash: tokenHash.toLowerCase(), label: String(label || "ReGen device").slice(0, 48),
        paired: false, createdAt: Date.now(), queue: []
      });
      await this.storage.put(key, { deviceId, expiresAt: Date.now() + 10 * 60_000 });
      return json({ ok: true, expiresInSeconds: 600 }, 201);
    }
    if (route === "/pair") {
      const { pairingHash, sessionId } = body;
      if (!validHash(pairingHash) || typeof sessionId !== "string" || !/^[a-f0-9-]{36}$/i.test(sessionId)) return json({ error: "Invalid pairing request." }, 400);
      const key = "pair:" + pairingHash.toLowerCase();
      const pairing = await this.storage.get(key);
      if (!pairing || pairing.expiresAt < Date.now()) {
        await this.storage.delete(key);
        return json({ error: "Pairing code is invalid or expired." }, 404);
      }
      const deviceKey = "device:" + pairing.deviceId;
      const device = await this.storage.get(deviceKey);
      if (!device) return json({ error: "Device registration expired." }, 404);
      device.paired = true;
      device.pairedAt = Date.now();
      await this.storage.put(deviceKey, device);
      await this.storage.put("session:" + sessionId, { deviceId: device.deviceId, createdAt: Date.now() });
      await this.storage.delete(key);
      return json({ ok: true, device: { id: device.deviceId, label: device.label } });
    }
    if (route === "/enqueue") {
      const { sessionId, command } = body;
      const session = await this.storage.get("session:" + sessionId);
      if (!session) return json({ error: "No paired device in this MCP session. Pair first." }, 401);
      if (!command || !["workspace", "list", "read", "write", "engine_task", "asset_import", "project_files", "publish_release", "blender_task", "debug_cycle"].includes(command.type)) return json({ error: "Unsupported operation." }, 400);
      if (["list", "read", "write"].includes(command.type) && !validPath(command.path)) return json({ error: "Invalid workspace-relative path." }, 400);
      if (command.type === "debug_cycle") {
        if (Object.keys(command).some(key => key !== "type")) return json({ error: "Debug cycle takes no additional arguments." }, 400);
      }
      if (command.type === "blender_task") {
        const allowed = ["version", "setup_scene", "import_asset", "animate_turntable", "render_preview", "export_glb"];
        if (!allowed.includes(command.operation)) return json({ error: "Unsupported Blender operation." }, 400);
        if (command.operation === "import_asset" && (typeof command.asset_path !== "string" || !validPath(command.asset_path) || !command.asset_path.startsWith("assets/models/") || !/\\.(glb|gltf|fbx|obj)$/i.test(command.asset_path))) return json({ error: "Model imports must be supported files under assets/models/." }, 400);
        if (["render_preview", "export_glb"].includes(command.operation) && (typeof command.output_path !== "string" || !validPath(command.output_path) || !command.output_path.startsWith("builds/") || (command.operation === "render_preview" ? !/\\.png$/i.test(command.output_path) : !/\\.glb$/i.test(command.output_path)))) return json({ error: "Blender output must be a PNG preview or GLB under builds/." }, 400);
        if (command.operation === "animate_turntable" && (!Number.isInteger(command.frames) || command.frames < 24 || command.frames > 600)) return json({ error: "Animation length must be 24 to 600 frames." }, 400);
      }
      if (command.type === "publish_release") {
        if (typeof command.tag !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(command.tag)) return json({ error: "Invalid release tag." }, 400);
        if (typeof command.title !== "string" || !command.title.trim() || command.title.length > 120) return json({ error: "Invalid release title." }, 400);
        if (typeof command.notes !== "string" || command.notes.length > 5000) return json({ error: "Invalid release notes." }, 400);
        if (typeof command.artifact_path !== "string" || command.artifact_path.length > 240 || !validPath(command.artifact_path) || !command.artifact_path.startsWith("builds/")) return json({ error: "Release artifact must be under builds/." }, 400);
      }
      if (command.type === "project_files") {
        if (!Array.isArray(command.files) || command.files.length < 1 || command.files.length > 40) return json({ error: "Project file batch must contain 1 to 40 files." }, 400);
        const seen = new Set();
        let totalBytes = 0;
        for (const file of command.files) {
          if (!file || typeof file.path !== "string" || !validPath(file.path) || typeof file.content !== "string" || file.content.length > 500_000 || file.content.includes("\0")) return json({ error: "Invalid project file entry." }, 400);
          if (seen.has(file.path)) return json({ error: "Duplicate project file path." }, 400);
          seen.add(file.path);
          totalBytes += new TextEncoder().encode(file.content).length;
          if (totalBytes > 1_000_000) return json({ error: "Project file batch exceeds 1 MiB." }, 413);
        }
      }
      if (command.type === "asset_import") {
        if (typeof command.path !== "string" || command.path.length > 512 || typeof command.url !== "string" || command.url.length > 8192 || command.path.startsWith("/") || command.path.includes("\\") || command.path.includes("\0")) return json({ error: "Invalid asset path." }, 400);
        const parts = command.path.split("/");
        const allowed = { models: [".glb", ".gltf", ".fbx", ".obj", ".mtl"], animations: [".glb", ".gltf", ".fbx"], textures: [".png", ".jpg", ".jpeg", ".webp", ".tga", ".exr"], audio: [".wav", ".ogg", ".mp3", ".flac"] };
        const category = parts[1];
        const extension = parts.at(-1).includes(".") ? "." + parts.at(-1).split(".").at(-1).toLowerCase() : "";
        if (parts.length < 3 || parts[0] !== "assets" || parts.some(p => !p || p === "." || p === "..") || !allowed[category]?.includes(extension)) return json({ error: "Unsupported asset destination or extension." }, 400);
        let source;
        try { source = new URL(command.url); } catch { return json({ error: "Invalid asset URL." }, 400); }
        if (source.protocol !== "https:" || source.username || source.password) return json({ error: "Only HTTPS asset URLs without embedded credentials are accepted." }, 400);
      }
      if (command.type === "engine_task") {
        const allowedOperations = ["version", "import", "validate", "smoke_test", "export_debug", "export_release", "export_apk", "export_aab"];
        if (!allowedOperations.includes(command.operation)) return json({ error: "Unsupported Godot operation." }, 400);
        const exportOperations = ["export_debug", "export_release", "export_apk", "export_aab"];
        if (command.preset !== undefined && (typeof command.preset !== "string" || !command.preset.trim() || command.preset.length > 80)) return json({ error: "Invalid export preset." }, 400);
        if (command.output !== undefined && (typeof command.output !== "string" || command.output.length > 240 || !validPath(command.output) || !command.output.startsWith("builds/"))) return json({ error: "Export output must be a safe relative path under builds/." }, 400);
        if (exportOperations.includes(command.operation) && (!command.preset || !command.output)) return json({ error: "Export requires preset and output." }, 400);
        if (command.operation === "export_apk" && !command.output.toLowerCase().endsWith(".apk")) return json({ error: "APK export output must end in .apk." }, 400);
        if (command.operation === "export_aab" && !command.output.toLowerCase().endsWith(".aab")) return json({ error: "AAB export output must end in .aab." }, 400);
      }
      if (command.type === "write" && (typeof command.content !== "string" || command.content.length > 500_000)) return json({ error: "Write content is missing or too large." }, 413);
      const jobId = crypto.randomUUID();
      const key = "device:" + session.deviceId;
      const device = await this.storage.get(key);
      if (!device || !device.paired) return json({ error: "Paired device is no longer available." }, 404);
      const queue = Array.isArray(device.queue) ? device.queue : [];
      if (queue.length >= 20) return json({ error: "Device queue is full." }, 429);
      queue.push(jobId);
      device.queue = queue;
      await this.storage.put(key, device);
      await this.storage.put("job:" + jobId, {
        jobId, deviceId: device.deviceId, command, status: "queued", createdAt: Date.now()
      });
      return json({ ok: true, jobId, status: "queued" }, 202);
    }
    if (route === "/poll") {
      const { deviceId, tokenHash } = body;
      if (!validId(deviceId) || !validHash(tokenHash)) return json({ error: "Invalid device credentials." }, 400);
      const key = "device:" + deviceId;
      const device = await this.storage.get(key);
      if (!device || device.tokenHash !== tokenHash.toLowerCase()) return json({ error: "Unauthorized device." }, 401);
      // A freshly registered device must keep polling while the MCP client redeems
      // its one-time code. Treat valid-but-unpaired credentials as a pending state,
      // not as an authentication failure that terminates the local agent.
      if (!device.paired) return json({ job: null, pairingPending: true });
      const queue = Array.isArray(device.queue) ? device.queue : [];
      while (queue.length) {
        const jobId = queue.shift();
        const job = await this.storage.get("job:" + jobId);
        if (!job || job.status !== "queued") continue;
        job.status = "delivered";
        job.deliveredAt = Date.now();
        device.queue = queue;
        await this.storage.put(key, device);
        await this.storage.put("job:" + jobId, job);
        return json({ job });
      }
      device.queue = queue;
      await this.storage.put(key, device);
      return json({ job: null });
    }
    if (route === "/result") {
      const { deviceId, tokenHash, jobId, result, error } = body;
      if (!validId(deviceId) || !validHash(tokenHash) || !validId(jobId)) return json({ error: "Invalid result payload." }, 400);
      const device = await this.storage.get("device:" + deviceId);
      if (!device || !device.paired || device.tokenHash !== tokenHash.toLowerCase()) return json({ error: "Unauthorized device." }, 401);
      const job = await this.storage.get("job:" + jobId);
      if (!job || job.deviceId !== deviceId || job.status !== "delivered") return json({ error: "Job not found or already completed." }, 404);
      job.status = error ? "failed" : "completed";
      job.result = result ?? null;
      job.error = error ? String(error).slice(0, 500) : null;
      job.completedAt = Date.now();
      await this.storage.put("job:" + jobId, job);
      return json({ ok: true });
    }
    if (route === "/status") {
      const { sessionId, jobId } = body;
      const session = await this.storage.get("session:" + sessionId);
      if (!session || !validId(jobId)) return json({ error: "Invalid session or job." }, 401);
      const job = await this.storage.get("job:" + jobId);
      if (!job || job.deviceId !== session.deviceId) return json({ error: "Job not found." }, 404);
      return json({ job });
    }
    if (route === "/unpair") {
      const { sessionId } = body;
      const sessionKey = "session:" + sessionId;
      const session = await this.storage.get(sessionKey);
      if (!session) return json({ error: "No paired device." }, 404);
      await this.storage.delete("device:" + session.deviceId);
      const sessions = await this.storage.list({ prefix: "session:" });
      for (const [key, value] of sessions) if (value.deviceId === session.deviceId) await this.storage.delete(key);
      return json({ ok: true });
    }
    return json({ error: "Not found." }, 404);
  }
}
