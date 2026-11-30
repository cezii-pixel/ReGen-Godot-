import path from "node:path";
import { lstat, realpath } from "node:fs/promises";

export function parseRelativePath(value) {
  if (typeof value !== "string" || value.length === 0 || value.length > 512) {
    throw new Error("A relative workspace path is required (max 512 characters).");
  }
  if (value.includes(String.fromCharCode(92)) || value.includes(String.fromCharCode(0)) || value.startsWith("/")) {
    throw new Error("Only forward-slash relative paths are allowed.");
  }
  const parts = value.split("/");
  if (parts.some((part) => !part || part === "." || part === "..")) {
    throw new Error("Empty, dot, and parent path segments are not allowed.");
  }
  return parts;
}

export async function resolveWorkspacePath(root, relativePath, { allowMissingLeaf = false } = {}) {
  const parts = parseRelativePath(relativePath);
  const canonicalRoot = await realpath(root);
  let current = canonicalRoot;

  for (let i = 0; i < parts.length; i += 1) {
    current = path.join(current, parts[i]);
    const isLeaf = i === parts.length - 1;
    try {
      const stat = await lstat(current);
      if (stat.isSymbolicLink()) throw new Error("Symbolic links are not allowed in workspace paths.");
      if (!isLeaf && !stat.isDirectory()) throw new Error("Every parent path segment must be a directory.");
      if (isLeaf && !stat.isFile() && !stat.isDirectory()) throw new Error("Unsupported filesystem entry.");
    } catch (error) {
      if (error.code === "ENOENT" && isLeaf && allowMissingLeaf) break;
      throw error;
    }
  }

  const canonicalParent = await realpath(path.dirname(current));
  if (canonicalParent !== canonicalRoot && !canonicalParent.startsWith(canonicalRoot + path.sep)) {
    throw new Error("Resolved path escaped the configured workspace.");
  }
  return { absolutePath: current, canonicalRoot };
}
