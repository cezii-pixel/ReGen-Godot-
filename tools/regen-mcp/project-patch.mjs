import path from "node:path";
import { createHash, randomBytes } from "node:crypto";
import { mkdir, lstat, realpath, open, readFile, rename, unlink } from "node:fs/promises";

const MAX_PATCHES = 40;
const MAX_FILE_BYTES = 500_000;
const MAX_TOTAL_BYTES = 1_000_000;
const MAX_BACKUP_BYTES = 5_000_000;

function parseRelativePath(value) {
  if (typeof value !== "string" || !value || value.length > 512 || value.startsWith("/") || value.includes("\\\\") || value.includes("\0")) {
    throw new Error("Patch paths must be safe, relative workspace paths.");
  }
  const parts = value.split("/");
  if (parts.some(part => !part || part === "." || part === "..")) throw new Error("Patch path traversal is not allowed.");
  if ([".git", ".godot", ".regen-agent"].includes(parts[0])) throw new Error("Patch path targets a reserved ReGen internal directory.");
  return parts;
}

function digest(data) {
  return createHash("sha256").update(data).digest("hex");
}

async function ensureDirectory(root, parts) {
  let current = root;
  for (const part of parts) {
    current = path.join(current, part);
    try {
      const stat = await lstat(current);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error("Patch parent paths must be regular directories.");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await mkdir(current);
    }
    const canonical = await realpath(current);
    if (canonical !== root && !canonical.startsWith(root + path.sep)) throw new Error("Patch path escaped workspace root.");
  }
  return current;
}

async function atomicWrite(destination, data, prefix) {
  const directory = path.dirname(destination);
  const temporary = path.join(directory, prefix + randomBytes(8).toString("hex") + ".tmp");
  const handle = await open(temporary, "wx", 0o600);
  try {
    await handle.writeFile(data);
    await handle.sync();
  } finally {
    await handle.close();
  }
  try {
    await rename(temporary, destination);
  } catch (error) {
    await unlink(temporary).catch(() => {});
    throw error;
  }
}

async function inspectTarget(root, relative, parts) {
  let parent = root;
  let missingParent = false;
  for (const part of parts.slice(0, -1)) {
    parent = path.join(parent, part);
    if (missingParent) continue;
    try {
      const stat = await lstat(parent);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error("Patch parent paths must be regular directories.");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      missingParent = true;
    }
  }
  const destination = path.join(root, ...parts);
  if (missingParent) return { path: relative, parts, destination, parentMissing: true, original: null };
  try {
    const stat = await lstat(destination);
    if (stat.isSymbolicLink() || !stat.isFile()) throw new Error("Patch targets must be regular files, not symlinks or directories.");
    if (stat.size > MAX_BACKUP_BYTES) throw new Error("Existing file is too large to back up safely (5 MiB maximum).");
    return { path: relative, parts, destination, parentMissing: false, original: await readFile(destination) };
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
    return { path: relative, parts, destination, parentMissing: false, original: null };
  }
}

export async function applyProjectPatch({ workspaceRoot, patches, confirm }) {
  if (!Array.isArray(patches) || patches.length < 1 || patches.length > MAX_PATCHES) {
    throw new Error("A patch transaction must contain 1 to 40 files.");
  }
  const root = await realpath(workspaceRoot);
  const seen = new Set();
  const normalized = [];
  let totalBytes = 0;
  const aggregate = createHash("sha256");

  for (const patch of patches) {
    const parts = parseRelativePath(patch?.path);
    if (seen.has(patch.path)) throw new Error("Duplicate patch path: " + patch.path);
    seen.add(patch.path);
    if (typeof patch.content !== "string" || patch.content.includes("\0")) throw new Error("Patch content must be UTF-8 text.");
    const data = Buffer.from(patch.content, "utf8");
    if (data.length > MAX_FILE_BYTES) throw new Error("A patch file exceeds the 500 KiB limit.");
    totalBytes += data.length;
    if (totalBytes > MAX_TOTAL_BYTES) throw new Error("Patch transaction exceeds the 1 MiB total limit.");
    aggregate.update(patch.path).update("\0").update(data).update("\0");
    const target = await inspectTarget(root, patch.path, parts);
    normalized.push({ ...target, data, nextHash: digest(data), previousHash: target.original ? digest(target.original) : null });
  }

  const preview = {
    files: normalized.map(item => ({
      path: item.path,
      action: item.original ? "update" : "create",
      bytes: item.data.length,
      previous_sha256: item.previousHash,
      next_sha256: item.nextHash
    })),
    total_files: normalized.length,
    total_bytes: totalBytes,
    transaction_sha256: aggregate.digest("hex")
  };
  if (typeof confirm !== "function" || !await confirm(preview)) {
    return { approved: false, message: "Project patch rejected locally.", preview };
  }

  const backupId = "patch-" + Date.now() + "-" + randomBytes(4).toString("hex");
  const backupRoot = path.join(root, ".regen-agent", "backups", backupId);
  const staged = [];
  const applied = [];
  try {
    for (const item of normalized) {
      const parentParts = item.parts.slice(0, -1);
      await ensureDirectory(root, parentParts);
      const current = await lstat(item.destination).catch(error => error.code === "ENOENT" ? null : Promise.reject(error));
      if (current && (current.isSymbolicLink() || !current.isFile())) throw new Error("Patch target changed to a non-regular file: " + item.path);
      if (item.original === null && current) throw new Error("Refusing to overwrite a file created after preview: " + item.path);
      if (item.original !== null && !current) throw new Error("Patch target disappeared after preview: " + item.path);
      if (item.original !== null) {
        const currentBytes = await readFile(item.destination);
        if (digest(currentBytes) !== item.previousHash) throw new Error("Patch target changed after preview: " + item.path);
        const backupParts = item.parts.slice(0, -1);
        const backupParent = await ensureDirectory(root, [".regen-agent", "backups", backupId, ...backupParts]);
        const backupPath = path.join(backupParent, item.parts.at(-1));
        await atomicWrite(backupPath, item.original, ".regen-backup-");
        item.backupPath = path.relative(root, backupPath).split(path.sep).join("/");
      }
      const tempPath = path.join(path.dirname(item.destination), ".regen-patch-" + randomBytes(8).toString("hex") + ".tmp");
      const handle = await open(tempPath, "wx", 0o600);
      try {
        await handle.writeFile(item.data);
        await handle.sync();
      } finally {
        await handle.close();
      }
      staged.push({ item, tempPath });
    }

    for (const stage of staged) {
      await rename(stage.tempPath, stage.item.destination);
      applied.push(stage.item);
    }
  } catch (error) {
    for (const stage of staged) await unlink(stage.tempPath).catch(() => {});
    for (const item of [...applied].reverse()) {
      if (item.original === null) {
        await unlink(item.destination).catch(() => {});
      } else {
        await atomicWrite(item.destination, item.original, ".regen-rollback-").catch(() => {});
      }
    }
    throw error;
  }

  return {
    approved: true,
    files: preview.files.map(item => ({ ...item, backup: normalized.find(patch => patch.path === item.path)?.backupPath || null })),
    total_bytes: totalBytes,
    transaction_sha256: preview.transaction_sha256,
    backup_directory: normalized.some(item => item.backupPath) ? ".regen-agent/backups/" + backupId : null
  };
}
