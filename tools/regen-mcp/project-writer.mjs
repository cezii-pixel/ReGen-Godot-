import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, lstat, realpath, open, rename, unlink } from "node:fs/promises";

const MAX_FILES = 40;
const MAX_FILE_BYTES = 500_000;
const MAX_TOTAL_BYTES = 1_000_000;

function parsePath(value) {
  if (typeof value !== "string" || !value || value.length > 512 || value.startsWith("/") || value.includes("\\") || value.includes("\0")) throw new Error("File path must be a safe relative workspace path.");
  const parts = value.split("/");
  if (parts.some(part => !part || part === "." || part === "..")) throw new Error("Empty, dot, and parent path segments are not allowed.");
  return parts;
}

async function ensureParent(root, parts) {
  let current = root;
  for (const part of parts) {
    current = path.join(current, part);
    try {
      const stat = await lstat(current);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error("Project directories must be regular directories, not symlinks.");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await mkdir(current);
    }
  }
  const canonical = await realpath(current);
  if (canonical !== root && !canonical.startsWith(root + path.sep)) throw new Error("File path escaped workspace root.");
  return canonical;
}

export async function createProjectFiles({ workspaceRoot, files, confirm }) {
  if (!Array.isArray(files) || files.length < 1 || files.length > MAX_FILES) throw new Error("A batch must contain 1 to 40 files.");
  const root = await realpath(workspaceRoot);
  const seen = new Set();
  const normalized = [];
  let totalBytes = 0;
  const aggregate = createHash("sha256");
  for (const file of files) {
    const parts = parsePath(file.path);
    if (seen.has(file.path)) throw new Error("Duplicate destination path: " + file.path);
    seen.add(file.path);
    if (typeof file.content !== "string" || file.content.includes("\0")) throw new Error("Only UTF-8 text file contents are accepted.");
    const data = Buffer.from(file.content, "utf8");
    if (data.length > MAX_FILE_BYTES) throw new Error("A file exceeds the 500 KiB limit.");
    totalBytes += data.length;
    if (totalBytes > MAX_TOTAL_BYTES) throw new Error("Batch exceeds the 1 MiB total limit.");
    aggregate.update(file.path).update("\0").update(data).update("\0");
    normalized.push({ path: file.path, parts, data, sha256: createHash("sha256").update(data).digest("hex") });
  }
  const preview = {
    total_files: normalized.length,
    total_bytes: totalBytes,
    sha256: aggregate.digest("hex"),
    files: normalized.map(file => ({ path: file.path, bytes: file.data.length, sha256: file.sha256 }))
  };
  if (typeof confirm !== "function" || !await confirm(preview)) return { approved: false, message: "Project file batch rejected locally.", preview };
  const staged = [];
  const created = [];
  try {
    for (const file of normalized) {
      const parent = await ensureParent(root, file.parts.slice(0, -1));
      const destination = path.join(parent, file.parts.at(-1));
      try {
        const existing = await lstat(destination);
        if (existing.isSymbolicLink() || !existing.isFile()) throw new Error("Destination already exists or is not a regular file: " + file.path);
        throw new Error("Refusing to overwrite an existing project file: " + file.path);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      const temp = path.join(parent, ".regen-create-" + randomBytes(10).toString("hex") + ".tmp");
      const handle = await open(temp, "wx", 0o600);
      try { await handle.writeFile(file.data); await handle.sync(); } finally { await handle.close(); }
      staged.push({ temp, destination, file });
    }
    for (const item of staged) {
      await rename(item.temp, item.destination);
      created.push(item.destination);
    }
  } catch (error) {
    await Promise.all(staged.map(item => unlink(item.temp).catch(() => {})));
    await Promise.all(created.map(file => unlink(file).catch(() => {})));
    throw error;
  }
  return { approved: true, created: preview.files, total_bytes: totalBytes, sha256: preview.sha256 };
}
