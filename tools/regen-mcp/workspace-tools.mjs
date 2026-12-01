import path from "node:path";
import { lstat, readdir, readFile, realpath } from "node:fs/promises";

const SKIP_DIRS = new Set([".git", ".godot", "node_modules", "builds", "dist", ".regen-agent"]);
const TEXT_EXTENSIONS = new Set([".gd", ".tscn", ".tres", ".godot", ".cfg", ".json", ".md", ".txt", ".cs", ".shader", ".gdshader", ".gdshaderinc", ".toml", ".yml", ".yaml", ".xml", ".html", ".css", ".js", ".mjs", ".ts", ".tsx", ".rs", ".cpp", ".h", ".hpp"]);
const MAX_FILE_BYTES = 256 * 1024;

function safeRelative(value = "") {
  if (typeof value !== "string" || value.length > 512 || value.startsWith("/") || value.includes("\\\\") || value.includes("\\0")) throw new Error("Invalid workspace-relative path.");
  const parts = value ? value.split("/") : [];
  if (parts.some(part => !part || part === "." || part === "..")) throw new Error("Path traversal is not allowed.");
  return parts;
}

async function walk(root, relative = "", state = { files: [], directories: 0, truncated: false }, maxFiles = 5000) {
  const directory = relative ? path.join(root, ...safeRelative(relative)) : root;
  const stat = await lstat(directory);
  if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error("Workspace path must be a regular directory.");
  const entries = await readdir(directory, { withFileTypes: true });
  for (const entry of entries) {
    if (entry.name.startsWith(".") || SKIP_DIRS.has(entry.name) || entry.isSymbolicLink()) continue;
    const rel = relative ? relative + "/" + entry.name : entry.name;
    if (entry.isDirectory()) {
      state.directories += 1;
      if (state.files.length < maxFiles) await walk(root, rel, state, maxFiles);
      else state.truncated = true;
    } else if (entry.isFile()) {
      state.files.push(rel);
      if (state.files.length >= maxFiles) { state.truncated = true; break; }
    }
  }
  return state;
}

export async function searchWorkspace({ workspaceRoot, query, path: relativePath = "", maxResults = 30, caseSensitive = false }) {
  if (typeof query !== "string" || !query.trim() || query.length > 200) throw new Error("A search query of 1-200 characters is required.");
  const root = await realpath(workspaceRoot);
  const parts = safeRelative(relativePath);
  const start = parts.length ? path.join(root, ...parts) : root;
  const canonical = await realpath(start);
  if (canonical !== root && !canonical.startsWith(root + path.sep)) throw new Error("Search path escaped workspace.");
  const listing = await walk(root, parts.join("/"), { files: [], directories: 0, truncated: false }, 2000);
  const needle = caseSensitive ? query : query.toLowerCase();
  const matches = [];
  let scanned = 0;
  for (const relative of listing.files) {
    if (!TEXT_EXTENSIONS.has(path.extname(relative).toLowerCase())) continue;
    const absolute = path.join(root, ...safeRelative(relative));
    const stat = await lstat(absolute);
    if (stat.isSymbolicLink() || !stat.isFile() || stat.size > MAX_FILE_BYTES) continue;
    const bytes = await readFile(absolute);
    if (bytes.includes(0)) continue;
    const content = new TextDecoder("utf-8", { fatal: false }).decode(bytes);
    scanned += 1;
    const lines = content.split(/\\r?\\n/);
    for (let index = 0; index < lines.length; index += 1) {
      const line = caseSensitive ? lines[index] : lines[index].toLowerCase();
      const column = line.indexOf(needle);
      if (column < 0) continue;
      matches.push({ path: relative, line: index + 1, column: column + 1, text: lines[index].trim().slice(0, 500) });
      if (matches.length >= Math.min(Math.max(Number(maxResults) || 30, 1), 50)) return { query, scanned_files: scanned, matches, truncated: true };
    }
  }
  return { query, scanned_files: scanned, matches, truncated: listing.truncated };
}

export async function inspectWorkspace({ workspaceRoot }) {
  const root = await realpath(workspaceRoot);
  const listing = await walk(root, "", { files: [], directories: 0, truncated: false }, 5000);
  const counts = {};
  for (const file of listing.files) {
    const ext = path.extname(file).toLowerCase() || "[no extension]";
    counts[ext] = (counts[ext] || 0) + 1;
  }
  let project = { name: path.basename(root), main_scene: "", renderer: "", autoloads: [], input_actions: [] };
  try {
    const projectPath = path.join(root, "project.godot");
    const stat = await lstat(projectPath);
    if (stat.isFile() && !stat.isSymbolicLink() && stat.size <= 1024 * 1024) {
      const text = await readFile(projectPath, "utf8");
      const get = (key) => {
        const match = text.match(new RegExp("^" + key.replace(/[.*+?^${}()|[\\]\\\\]/g, "\\\\$&") + "\\s*=\\s*(.+)$", "m"));
        return match ? match[1].trim().replace(/^["']|["']$/g, "") : "";
      };
      project.name = get("config/name") || project.name;
      project.main_scene = get("run/main_scene");
      project.renderer = get("rendering/renderer/rendering_method");
      project.autoloads = [...text.matchAll(/^([^#\\n]+)="\\*res:\/\/([^"]+)"/gm)].map(match => match[1].trim()).slice(0, 40);
      project.input_actions = [...text.matchAll(/^([^#\\n]+)=\\{/gm)].map(match => match[1].trim()).filter(key => key.startsWith("input/")).slice(0, 80);
    }
  } catch {}
  return { project, file_count: listing.files.length, directory_count: listing.directories, extension_counts: counts, sample_files: listing.files.slice(0, 100), truncated: listing.truncated };
}
