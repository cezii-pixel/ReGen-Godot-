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
      if (!command || !["workspace", "list", "read", "write", "engine_task"].includes(command.type)) return json({ error: "Unsupported operation." }, 400);
      if (["list", "read", "write"].includes(command.type) && !validPath(command.path)) return json({ error: "Invalid workspace-relative path." }, 400);\n      if (command.type === "engine_task") {\n        if (!["version", "import", "validate", "smoke_test", "export_debug", "export_release"].includes(command.operation)) return json({ error: "Unsupported Godot operation." }, 400);\n        if (command.preset !== undefined && (typeof command.preset !== "string" || command.preset.length > 80)) return json({ error: "Invalid export preset." }, 400);\n        if (command.output !== undefined && (typeof command.output !== "string" || command.output.length > 240)) return json({ error: "Invalid export output path." }, 400);\n        if (["export_debug", "export_release"].includes(command.operation) && (!command.preset || !command.output)) return json({ error: "Export requires preset and output." }, 400);\n      }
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
      if (!device || !device.paired || device.tokenHash !== tokenHash.toLowerCase()) return json({ error: "Unauthorized device." }, 401);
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
