import http from "node:http";
import path from "node:path";
import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { readFile, readdir, lstat, open, rename, unlink, realpath } from "node:fs/promises";
import { resolveWorkspacePath } from "./security.mjs";

const MAX_BODY_BYTES = 1024 * 1024;
const MAX_READ_BYTES = 1024 * 1024;
const APPROVAL_TTL_MS = 120_000;

function constantTimeEqual(a, b) {
  const left = Buffer.from(String(a || ""));
  const right = Buffer.from(String(b || ""));
  return left.length === right.length && timingSafeEqual(left, right);
}
function send(res, status, data) {
  res.writeHead(status, { "content-type": "application/json; charset=utf-8", "cache-control": "no-store", "x-content-type-options": "nosniff" });
  res.end(JSON.stringify(data));
}
async function readBody(req) {
  const chunks = [];
  let size = 0;
  for await (const chunk of req) {
    size += chunk.length;
    if (size > MAX_BODY_BYTES) throw Object.assign(new Error("Request body exceeds 1 MiB."), { status: 413 });
    chunks.push(chunk);
  }
  return Buffer.concat(chunks);
}
function loopbackAddress(address = "") {
  return address === "127.0.0.1" || address === "::1" || address === "::ffff:127.0.0.1";
}

export function createBridgeServer({ workspaceRoot, accessToken, approvalKey, host = "127.0.0.1", port = 8765 }) {
  if (!workspaceRoot || !path.isAbsolute(workspaceRoot)) throw new Error("REGEN_WORKSPACE_ROOT must be an absolute path.");
  if (!accessToken || accessToken.length < 32) throw new Error("REGEN_BRIDGE_TOKEN must contain at least 32 characters.");
  if (!approvalKey || approvalKey.length < 32) throw new Error("REGEN_LOCAL_APPROVAL_KEY must contain at least 32 characters.");
  if (host !== "127.0.0.1" && host !== "::1") throw new Error("The local bridge must bind to loopback only.");
  const approvals = new Map();

  const server = http.createServer(async (req, res) => {
    try {
      if (!loopbackAddress(req.socket.remoteAddress)) return send(res, 403, { error: "Loopback clients only." });
      const url = new URL(req.url || "/", "http://127.0.0.1");
      if (req.method === "GET" && url.pathname === "/health") {
        return send(res, 200, { ok: true, service: "regen-local-bridge", version: "0.1.0", host, port });
      }
      const bearer = (req.headers.authorization || "").replace(/^Bearer\s+/i, "");
      if (!constantTimeEqual(bearer, accessToken)) return send(res, 401, { error: "Unauthorized." });

      if (req.method === "GET" && url.pathname === "/v1/workspace") {
        const root = await realpath(workspaceRoot);
        return send(res, 200, {
          workspace: path.basename(root),
          capabilities: ["workspace.list", "file.read", "file.write-with-local-approval"],
          restrictions: ["loopback-only", "workspace-scoped", "no-shell", "no-editor-control", "no-build"]
        });
      }
      if (req.method === "GET" && url.pathname === "/v1/list") {
        const relative = url.searchParams.get("path");
        const root = await realpath(workspaceRoot);
        const directory = relative ? (await resolveWorkspacePath(root, relative)).absolutePath : root;
        const stat = await lstat(directory);
        if (!stat.isDirectory()) return send(res, 400, { error: "Requested path is not a directory." });
        const entries = await readdir(directory, { withFileTypes: true });
        const items = entries.filter((entry) => entry.name !== ".git" && !entry.isSymbolicLink()).map((entry) => ({
          name: entry.name, type: entry.isDirectory() ? "directory" : entry.isFile() ? "file" : "other"
        }));
        return send(res, 200, { path: relative || ".", entries: items });
      }
      if (req.method === "GET" && url.pathname === "/v1/file") {
        const relative = url.searchParams.get("path");
        const { absolutePath } = await resolveWorkspacePath(workspaceRoot, relative);
        const stat = await lstat(absolutePath);
        if (!stat.isFile()) return send(res, 400, { error: "Requested path is not a regular file." });
        if (stat.size > MAX_READ_BYTES) return send(res, 413, { error: "File exceeds the 1 MiB read limit." });
        const data = await readFile(absolutePath);
        if (data.includes(0)) return send(res, 415, { error: "Binary files are not supported by this bridge." });
        return send(res, 200, { path: relative, content: data.toString("utf8"), size: stat.size });
      }
      if (req.method === "POST" && url.pathname === "/v1/approvals") {
        if (!constantTimeEqual(req.headers["x-local-approval-key"], approvalKey)) {
          return send(res, 403, { error: "Local approval credential required." });
        }
        const body = JSON.parse((await readBody(req)).toString("utf8"));
        if (body.operation !== "file.write" || typeof body.path !== "string" || !/^[a-f0-9]{64}$/i.test(body.sha256 || "")) {
          return send(res, 400, { error: "Approval requires operation=file.write, path, and SHA-256." });
        }
        await resolveWorkspacePath(workspaceRoot, body.path, { allowMissingLeaf: true });
        for (const [key, value] of approvals) {
          if (value.expiresAt < Date.now()) approvals.delete(key);
        }
        if (approvals.size >= 128) return send(res, 429, { error: "Too many pending local approvals." });
        const ticket = randomBytes(32).toString("hex");
        approvals.set(ticket, { path: body.path, sha256: body.sha256.toLowerCase(), expiresAt: Date.now() + APPROVAL_TTL_MS });
        return send(res, 201, { approval_ticket: ticket, expires_in_seconds: APPROVAL_TTL_MS / 1000 });
      }
      if (req.method === "PUT" && url.pathname === "/v1/file") {
        const relative = url.searchParams.get("path");
        const ticket = req.headers["x-regen-approval"];
        const approval = approvals.get(ticket);
        if (!approval || approval.expiresAt < Date.now() || approval.path !== relative) {
          approvals.delete(ticket);
          return send(res, 403, { error: "A valid, unexpired local approval for this exact path is required." });
        }
        const data = await readBody(req);
        if (data.includes(0)) {
          approvals.delete(ticket);
          return send(res, 415, { error: "Binary file writes are not supported." });
        }
        try { new TextDecoder("utf-8", { fatal: true }).decode(data); }
        catch {
          approvals.delete(ticket);
          return send(res, 415, { error: "File content must be valid UTF-8." });
        }
        const digest = createHash("sha256").update(data).digest("hex");
        if (digest !== approval.sha256) {
          approvals.delete(ticket);
          return send(res, 409, { error: "Content hash does not match the locally approved content." });
        }
        approvals.delete(ticket);
        const { absolutePath } = await resolveWorkspacePath(workspaceRoot, relative, { allowMissingLeaf: true });
        const parent = await realpath(path.dirname(absolutePath));
        const root = await realpath(workspaceRoot);
        if (parent !== root && !parent.startsWith(root + path.sep)) return send(res, 403, { error: "Write escaped workspace root." });
        try {
          const existing = await lstat(absolutePath);
          if (existing.isSymbolicLink() || !existing.isFile()) return send(res, 400, { error: "Only regular files can be replaced." });
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
        }
        const tempPath = path.join(parent, ".regen-" + randomBytes(12).toString("hex") + ".tmp");
        const handle = await open(tempPath, "wx", 0o600);
        try { await handle.writeFile(data); await handle.sync(); } finally { await handle.close(); }
        try { await rename(tempPath, absolutePath); } catch (error) { await unlink(tempPath).catch(() => {}); throw error; }
        return send(res, 200, { ok: true, path: relative, bytes_written: data.length, sha256: digest });
      }
      return send(res, 404, { error: "Route not found." });
    } catch (error) {
      return send(res, error.status || 400, { error: error.message || "Request failed." });
    }
  });

  return {
    server,
    listen() {
      return new Promise((resolve, reject) => {
        server.once("error", reject);
        server.listen(port, host, () => { server.removeListener("error", reject); resolve(server.address()); });
      });
    },
    close() {
      return new Promise((resolve, reject) => server.close((error) => error ? reject(error) : resolve()));
    }
  };
}

if (process.argv[1] && import.meta.url === new URL(process.argv[1], "file://").href) {
  const bridge = createBridgeServer({
    workspaceRoot: process.env.REGEN_WORKSPACE_ROOT,
    accessToken: process.env.REGEN_BRIDGE_TOKEN,
    approvalKey: process.env.REGEN_LOCAL_APPROVAL_KEY,
    port: Number(process.env.REGEN_BRIDGE_PORT || 8765)
  });
  bridge.listen().then((address) => {
    console.log("ReGen Local Bridge listening on " + address.address + ":" + address.port);
    console.log("Workspace root: " + process.env.REGEN_WORKSPACE_ROOT);
    console.log("Loopback-only. No shell execution, editor control, or builds are enabled.");
  }).catch((error) => { console.error(error.message); process.exitCode = 1; });
}
