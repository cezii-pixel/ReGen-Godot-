import path from "node:path";
import os from "node:os";
import { randomBytes, randomUUID, createHash } from "node:crypto";
import { mkdir, readFile, writeFile, readdir, lstat, realpath, open, rename, unlink } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { runGodotTask, runGodotBuild, runGodotDebugCycle } from "./engine-runner.mjs";
import { validateAssetImport, downloadAssetBytes } from "./asset-import.mjs";
import { createProjectFiles } from "./project-writer.mjs";
import { applyProjectPatch } from "./project-patch.mjs";
import { publishGithubRelease } from "./github-release.mjs";
import { runBlenderTask } from "./blender-runner.mjs";
import { searchWorkspace, inspectWorkspace } from "./workspace-tools.mjs";
import { stdin, stdout } from "node:process";

function parseRelativePath(value) {
  if (typeof value !== "string" || value.length === 0 || value.length > 512) throw new Error("A relative workspace path is required (max 512 characters).");
  if (value.includes(String.fromCharCode(92)) || value.includes(String.fromCharCode(0)) || value.startsWith("/")) throw new Error("Only forward-slash relative paths are allowed.");
  const parts = value.split("/");
  if (parts.some((part) => !part || part === "." || part === "..")) throw new Error("Empty, dot, and parent path segments are not allowed.");
  return parts;
}
async function resolveWorkspacePath(workspaceRoot, relativePath, { allowMissingLeaf = false } = {}) {
  const parts = parseRelativePath(relativePath);
  const canonicalRoot = await realpath(workspaceRoot);
  let current = canonicalRoot;
  for (let i = 0; i < parts.length; i += 1) {
    current = path.join(current, parts[i]);
    const leaf = i === parts.length - 1;
    try {
      const stat = await lstat(current);
      if (stat.isSymbolicLink()) throw new Error("Symbolic links are not allowed.");
      if (!leaf && !stat.isDirectory()) throw new Error("Parent path segment must be a directory.");
      if (leaf && !stat.isFile() && !stat.isDirectory()) throw new Error("Unsupported filesystem entry.");
    } catch (error) {
      if (error.code === "ENOENT" && leaf && allowMissingLeaf) break;
      throw error;
    }
  }
  const parent = await realpath(path.dirname(current));
  if (parent !== canonicalRoot && !parent.startsWith(canonicalRoot + path.sep)) throw new Error("Resolved path escaped the workspace.");
  return { absolutePath: current };
}

const relay = (process.env.REGEN_RELAY_URL || "https://regen-engine-mcp.regen-engine.workers.dev").replace(/\/$/, "");
const rootInput = process.env.REGEN_WORKSPACE_ROOT;
const stateDir = path.join(os.homedir(), ".regen-agent");
const stateFile = path.join(stateDir, "device.json");
const sha256 = (value) => createHash("sha256").update(value).digest("hex");
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

if (!rootInput || !path.isAbsolute(rootInput)) {
  console.error("Set REGEN_WORKSPACE_ROOT to an absolute project directory.");
  process.exit(2);
}
const root = await realpath(rootInput);

async function api(route, body) {
  const response = await fetch(relay + route, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(body)
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) { const error = new Error(data.error || "Relay request failed (" + response.status + ")."); error.status = response.status; throw error; }
  return data;
}

async function loadOrPair() {
  await mkdir(stateDir, { recursive: true, mode: 0o700 });
  try {
    const saved = JSON.parse(await readFile(stateFile, "utf8"));
    if (saved.deviceId && saved.token) {
      const check = await fetch(relay + "/health");
      if (check.ok) return saved;
    }
  } catch {}
  const deviceId = randomUUID();
  const token = randomBytes(32).toString("hex");
  const pairingCode = randomBytes(12).toString("hex");
  await api("/device/register", {
    deviceId, pairingHash: sha256(pairingCode), tokenHash: sha256(token),
    label: process.env.REGEN_DEVICE_LABEL || os.hostname() || "Android Termux"
  });
  const saved = { deviceId, token };
  await writeFile(stateFile, JSON.stringify(saved), { mode: 0o600 });
  console.log("\nReGen device pairing code (valid for 10 minutes):");
  console.log(pairingCode);
  console.log("Enter this code with the regen_pair_device MCP tool. Keep it private.\n");
  return saved;
}

async function confirmWrite(job) {
  if (!stdin.isTTY) return false;
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    console.log("\nREMOTE FILE WRITE REQUEST");
    console.log("Workspace: " + path.basename(root));
    console.log("Path: " + job.command.path);
    console.log("Bytes: " + Buffer.byteLength(job.command.content, "utf8"));
    console.log("SHA-256: " + sha256(job.command.content));
    const answer = await rl.question("Type APPLY to write this exact file, or anything else to reject: ");
    return answer.trim() === "APPLY";
  } finally { rl.close(); }
}

async function runDebugCycle() {
  if (!stdin.isTTY) return { approved: false, message: "Debug cycles require an interactive local terminal." };
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    console.log("\nGODOT DEBUG CYCLE REQUEST");
    console.log("Project: " + path.basename(root));
    console.log("Stages: headless editor validation, then 120-frame smoke test if validation passes");
    const answer = await rl.question("Type DEBUG to run both fixed checks: ");
    if (answer.trim() !== "DEBUG") return { approved: false, message: "Debug cycle rejected locally." };
  } finally { rl.close(); }
  return await runGodotDebugCycle({ projectRoot: root });
}

async function confirmEngineTask(command) {
  if (!stdin.isTTY) return false;
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    console.log("\nGODOT ENGINE TASK REQUEST");
    console.log("Project: " + path.basename(root));
    console.log("Operation: " + command.operation);
    if (command.preset) console.log("Export preset: " + command.preset);
    if (command.output) console.log("Output: " + command.output);
    const answer = await rl.question("Type RUN to execute this fixed Godot operation: ");
    return answer.trim() === "RUN";
  } finally { rl.close(); }
}

async function confirmAssetImport(command, host, bytes, digest) {
  if (!stdin.isTTY) return false;
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    console.log("\n3D / MEDIA ASSET IMPORT REQUEST");
    console.log("Source host: " + host);
    console.log("Workspace path: " + command.path);
    console.log("Downloaded bytes: " + bytes);
    console.log("SHA-256: " + digest);
    const answer = await rl.question("Type IMPORT to save this asset into the project: ");
    return answer.trim() === "IMPORT";
  } finally { rl.close(); }
}

async function importAsset(command) {
  const allowedHosts = (process.env.REGEN_ASSET_HOSTS || "").split(",").map(value => value.trim()).filter(Boolean);
  validateAssetImport({ url: command.url, relativePath: command.path, allowedHosts });
  const downloaded = await downloadAssetBytes(command.url, allowedHosts);
  const digest = sha256(downloaded.bytes);
  if (!await confirmAssetImport(command, downloaded.finalHost, downloaded.bytes.length, digest)) {
    return { imported: false, message: "Asset import rejected locally." };
  }
  const parts = command.path.split("/");
  let parent = root;
  for (const part of parts.slice(0, -1)) {
    parent = path.join(parent, part);
    try {
      const stat = await lstat(parent);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error("Asset parent paths must be regular directories.");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await mkdir(parent);
    }
  }
  const canonicalParent = await realpath(parent);
  if (canonicalParent !== root && !canonicalParent.startsWith(root + path.sep)) throw new Error("Asset path escaped the workspace.");
  const destination = path.join(canonicalParent, parts.at(-1));
  try {
    const existing = await lstat(destination);
    if (existing.isSymbolicLink() || !existing.isFile()) throw new Error("Only regular files may be replaced by asset imports.");
  } catch (error) { if (error.code !== "ENOENT") throw error; }
  const temp = path.join(canonicalParent, ".regen-asset-" + randomBytes(10).toString("hex") + ".tmp");
  const handle = await open(temp, "wx", 0o600);
  try { await handle.writeFile(downloaded.bytes); await handle.sync(); } finally { await handle.close(); }
  try { await rename(temp, destination); } catch (error) { await unlink(temp).catch(() => {}); throw error; }
  return { imported: true, path: command.path, bytes: downloaded.bytes.length, sha256: digest, content_type: downloaded.contentType, source_host: downloaded.finalHost };
}

async function createProjectFileBatch(command) {
  return await createProjectFiles({
    workspaceRoot: root,
    files: command.files,
    confirm: async preview => {
      if (!stdin.isTTY) return false;
      const rl = createInterface({ input: stdin, output: stdout });
      try {
        console.log("\nPROJECT FILE CREATION REQUEST");
        console.log("Files: " + preview.total_files);
        console.log("Total bytes: " + preview.total_bytes);
        console.log("Batch SHA-256: " + preview.sha256);
        for (const file of preview.files) console.log("  " + file.path + " (" + file.bytes + " bytes, " + file.sha256.slice(0, 12) + ")");
        const answer = await rl.question("Type CREATE to create these new files without overwriting existing files: ");
        return answer.trim() === "CREATE";
      } finally { rl.close(); }
    }
  });
}

async function applyPatchBatch(command) {
  return await applyProjectPatch({
    workspaceRoot: root,
    patches: command.patches,
    confirm: async preview => {
      if (!stdin.isTTY) return false;
      const rl = createInterface({ input: stdin, output: stdout });
      try {
        console.log("\nMULTI-FILE PROJECT PATCH REQUEST");
        console.log("Files: " + preview.total_files);
        console.log("Total bytes: " + preview.total_bytes);
        console.log("Transaction SHA-256: " + preview.transaction_sha256);
        for (const file of preview.files) {
          console.log("  " + file.action.toUpperCase() + " " + file.path + " (" + file.bytes + " bytes)");
          if (file.previous_sha256) console.log("    previous: " + file.previous_sha256);
          console.log("    next:     " + file.next_sha256);
        }
        console.log("Updated files receive recoverable backups under .regen-agent/backups/.");
        const answer = await rl.question("Type PATCH to apply this exact transaction, or anything else to reject: ");
        return answer.trim() === "PATCH";
      } finally {
        rl.close();
      }
    }
  });
}

async function publishReleaseTask(command) {
  return await publishGithubRelease({
    workspaceRoot: root,
    repository: process.env.REGEN_GITHUB_REPO,
    token: process.env.REGEN_GITHUB_TOKEN,
    tag: command.tag,
    title: command.title,
    notes: command.notes || "",
    artifactPath: command.artifact_path,
    confirm: async preview => {
      if (!stdin.isTTY) return false;
      const rl = createInterface({ input: stdin, output: stdout });
      try {
        console.log("\nGITHUB RELEASE PUBLISH REQUEST");
        console.log("Repository: " + preview.repository);
        console.log("Tag: " + preview.tag);
        console.log("Title: " + preview.title);
        console.log("Artifact: " + preview.artifact);
        console.log("Bytes: " + preview.bytes);
        console.log("SHA-256: " + preview.sha256);
        const answer = await rl.question("Type PUBLISH to upload the artifact and publish this GitHub Release: ");
        return answer.trim() === "PUBLISH";
      } finally { rl.close(); }
    }
  });
}

async function runBlenderOperation(command) {
  if (!stdin.isTTY) return { approved: false, message: "Blender operations require an interactive local terminal." };
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    console.log("\nBLENDER 3D PIPELINE REQUEST");
    console.log("Project: " + path.basename(root));
    console.log("Operation: " + command.operation);
    if (command.asset_path) console.log("Asset: " + command.asset_path);
    if (command.output_path) console.log("Output: " + command.output_path);
    if (command.frames) console.log("Animation frames: " + command.frames);
    const answer = await rl.question("Type BLENDER to execute this fixed Blender operation: ");
    if (answer.trim() !== "BLENDER") return { approved: false, message: "Blender operation rejected locally." };
  } finally { rl.close(); }
  return await runBlenderTask({
    projectRoot: root,
    operation: command.operation,
    assetPath: command.asset_path,
    outputPath: command.output_path,
    frames: command.frames
  });
}


const AI_ADDON_REVISION = "0ae9c6e7c4b3520d8714c80b3ba7051d42cf5674";

async function installAiAddon(command) {
  if (command.revision !== AI_ADDON_REVISION) throw new Error("Untrusted ReGen AI addon revision.");
  const projectPath = path.join(root, "project.godot");
  const projectStat = await lstat(projectPath);
  if (projectStat.isSymbolicLink() || !projectStat.isFile() || projectStat.size > 2 * 1024 * 1024) {
    throw new Error("A regular project.godot file up to 2 MiB is required.");
  }
  const projectBytes = await readFile(projectPath);
  if (projectBytes.includes(0)) throw new Error("project.godot is not UTF-8 text.");
  let projectText = new TextDecoder("utf-8", { fatal: true }).decode(projectBytes);
  const pluginPath = "res://addons/regen_ai/plugin.cfg";
  if (!/^\[editor_plugins\]\s*$/m.test(projectText)) {
    projectText = projectText.trimEnd() + "\n\n[editor_plugins]\nenabled=PackedStringArray(" + JSON.stringify(pluginPath) + ")\n";
  } else if (!projectText.includes(pluginPath)) {
    const sectionStart = projectText.search(/^\[editor_plugins\]\s*$/m);
    const nextSection = projectText.slice(sectionStart + 1).search(/^\[[^\]]+\]\s*$/m);
    const sectionEnd = nextSection < 0 ? projectText.length : sectionStart + 1 + nextSection;
    const section = projectText.slice(sectionStart, sectionEnd);
    const enabled = section.match(/^enabled\s*=\s*PackedStringArray\(([^)]*)\)\s*$/m);
    if (enabled) {
      const updated = "enabled=PackedStringArray(" + enabled[1].trim() + (enabled[1].trim() ? ", " : "") + JSON.stringify(pluginPath) + ")";
      projectText = projectText.slice(0, sectionStart) + section.replace(enabled[0], updated) + projectText.slice(sectionEnd);
    } else {
      const headerEnd = projectText.indexOf("\n", sectionStart);
      projectText = projectText.slice(0, headerEnd + 1) + "enabled=PackedStringArray(" + JSON.stringify(pluginPath) + ")\n" + projectText.slice(headerEnd + 1);
    }
  }

  const base = "https://raw.githubusercontent.com/cezii-pixel/ReGen-Godot-/" + AI_ADDON_REVISION + "/tools/regen-mcp/ai-addon/addons/regen_ai/";
  const downloads = [];
  for (const file of ["plugin.cfg", "plugin.gd", "local_runtime.gd", "model_manager.gd", "patch_guard.gd", "ziyu-icon.webp"]) {
    const response = await fetch(base + file, { redirect: "error" });
    if (!response.ok) throw new Error("Could not download pinned ReGen AI addon source (" + file + ").");
    const bytes = new Uint8Array(await response.arrayBuffer());
    if (bytes.length > 256 * 1024 || bytes.includes(0)) throw new Error("Invalid ReGen AI addon source size or encoding.");
    const content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    downloads.push({ path: "addons/regen_ai/" + file, bytes, content });
  }
  const changes = [
    ...downloads,
    { path: "project.godot", bytes: new TextEncoder().encode(projectText), content: projectText }
  ];
  if (!await confirmAiAddonInstall(changes)) return { installed: false, message: "ReGen AI installation rejected locally." };

  const timestamp = String(Date.now());
  for (const change of changes) {
    const parts = change.path.split("/");
    let parent = root;
    for (const part of parts.slice(0, -1)) {
      parent = path.join(parent, part);
      try {
        const stat = await lstat(parent);
        if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error("Addon path contains a non-directory or symbolic link.");
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
        await mkdir(parent);
      }
    }
    const destination = path.join(parent, parts.at(-1));
    try {
      const existing = await lstat(destination);
      if (existing.isSymbolicLink() || !existing.isFile()) throw new Error("Only regular files can be replaced by the addon installer.");
      const backup = path.join(root, ".regen-ai-backups", "install-" + timestamp, change.path);
      await mkdir(path.dirname(backup), { recursive: true, mode: 0o700 });
      await writeFile(backup, await readFile(destination), { mode: 0o600 });
    } catch (error) { if (error.code !== "ENOENT") throw error; }
    const temp = path.join(parent, ".regen-ai-" + randomBytes(10).toString("hex") + ".tmp");
    const handle = await open(temp, "wx", 0o600);
    try { await handle.writeFile(change.bytes); await handle.sync(); } finally { await handle.close(); }
    try { await rename(temp, destination); } catch (error) { await unlink(temp).catch(() => {}); throw error; }
  }
  return { installed: true, files: changes.map(change => change.path), revision: AI_ADDON_REVISION, backups: ".regen-ai-backups/install-" + timestamp };
}

async function confirmAiAddonInstall(changes) {
  if (!stdin.isTTY) return false;
  const rl = createInterface({ input: stdin, output: stdout });
  try {
    console.log("\nREGEN AI ADDON INSTALL REQUEST");
    console.log("Project: " + path.basename(root));
    for (const change of changes) console.log("  " + change.path + " (" + change.bytes.length + " bytes, " + sha256(change.bytes) + ")");
    console.log("Existing files will be backed up under .regen-ai-backups/.");
    const answer = await rl.question("Type INSTALL to add or update the ReGen AI editor panel: ");
    return answer.trim() === "INSTALL";
  } finally { rl.close(); }
}

async function execute(command) {
  if (command.type === "workspace") {
    return { workspace: path.basename(root), capabilities: ["workspace", "list", "read", "write-with-local-terminal-confirmation", "asset-import", "project-scaffold", "godot-import", "github-release-publish", "godot-validate", "godot-smoke-test", "godot-debug-cycle", "godot-export", "godot-android-apk-export", "godot-android-aab-export", "blender-scene-setup", "blender-model-import", "blender-animation", "blender-render", "blender-glb-export"], restrictions: ["workspace-scoped", "no-arbitrary-shell", "fixed-godot-operations-only", "local-confirmation-required"] };
  }
  if (command.type === "project_files") return await createProjectFileBatch(command);
  if (command.type === "apply_patch") return await applyPatchBatch(command);
  if (command.type === "search") return await searchWorkspace({ workspaceRoot: root, query: command.query, path: command.path, maxResults: command.max_results, caseSensitive: command.case_sensitive });
  if (command.type === "inspect") return await inspectWorkspace({ workspaceRoot: root });
  if (command.type === "install_ai_addon") return await installAiAddon(command);
  if (command.type === "publish_release") return await publishReleaseTask(command);
  if (command.type === "asset_import") return await importAsset(command);
  if (command.type === "blender_task") return await runBlenderOperation(command);
  if (command.type === "debug_cycle") return await runDebugCycle();
  if (command.type === "engine_task") {
    if (!await confirmEngineTask(command)) return { approved: false, message: "Engine task rejected locally." };
    const buildOperations = ["export_debug", "export_release", "export_apk", "export_aab"];
    if (buildOperations.includes(command.operation)) {
      return await runGodotBuild({
        projectRoot: root,
        operation: command.operation,
        preset: command.preset,
        output: command.output
      });
    }
    return await runGodotTask({ projectRoot: root, operation: command.operation, preset: command.preset, output: command.output });
  }
  const absolutePath = command.type === "list" && !command.path ? root : (await resolveWorkspacePath(root, command.path, { allowMissingLeaf: command.type === "write" })).absolutePath;
  if (command.type === "list") {
    const stat = await lstat(absolutePath);
    if (!stat.isDirectory()) throw new Error("Path is not a directory.");
    const entries = await readdir(absolutePath, { withFileTypes: true });
    return { path: command.path, entries: entries.filter((e) => e.name !== ".git" && !e.isSymbolicLink()).map((e) => ({ name: e.name, type: e.isDirectory() ? "directory" : e.isFile() ? "file" : "other" })) };
  }
  if (command.type === "read") {
    const stat = await lstat(absolutePath);
    if (!stat.isFile() || stat.size > 1024 * 1024) throw new Error("Only regular files up to 1 MiB can be read.");
    const bytes = await readFile(absolutePath);
    if (bytes.includes(0)) throw new Error("Binary files are not supported.");
    const content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    return { path: command.path, size: bytes.length, content };
  }
  if (command.type === "write") {
    const data = Buffer.from(command.content, "utf8");
    if (data.length > 512 * 1024 || data.includes(0)) throw new Error("Write must be UTF-8 text up to 512 KiB.");
    new TextDecoder("utf-8", { fatal: true }).decode(data);
    const parent = await realpath(path.dirname(absolutePath));
    if (parent !== root && !parent.startsWith(root + path.sep)) throw new Error("Write escaped the workspace.");
    try {
      const existing = await lstat(absolutePath);
      if (existing.isSymbolicLink() || !existing.isFile()) throw new Error("Only regular files may be replaced.");
    } catch (error) { if (error.code !== "ENOENT") throw error; }
    if (!await confirmWrite({ command })) return { approved: false, message: "Write rejected locally." };
    const temp = path.join(parent, ".regen-agent-" + randomBytes(10).toString("hex") + ".tmp");
    const handle = await open(temp, "wx", 0o600);
    try { await handle.writeFile(data); await handle.sync(); } finally { await handle.close(); }
    try { await rename(temp, absolutePath); } catch (error) { await unlink(temp).catch(() => {}); throw error; }
    return { approved: true, path: command.path, bytesWritten: data.length, sha256: sha256(data) };
  }
  throw new Error("Unsupported operation.");
}

const device = await loadOrPair();
console.log("ReGen Agent connected to relay: " + relay);
console.log("Workspace: " + root);
console.log("Arbitrary shell commands are disabled. Fixed Godot tasks require local RUN confirmation.");
console.log("Set REGEN_GODOT_BIN and REGEN_BLENDER_BIN if the editor executables are not available in PATH.");
let pairingWaitLogged = false;
while (true) {
  try {
    const poll = await api("/device/poll", { deviceId: device.deviceId, tokenHash: sha256(device.token) });
    if (!poll.job) {
      if (poll.pairingPending && !pairingWaitLogged) {
        console.log("Waiting for MCP pairing. Keep this Termux session running.");
        pairingWaitLogged = true;
      } else if (!poll.pairingPending) {
        pairingWaitLogged = false;
      }
      await sleep(1800);
      continue;
    }
    pairingWaitLogged = false;
    const { job } = poll;
    try {
      const result = await execute(job.command);
      await api("/device/result", { deviceId: device.deviceId, tokenHash: sha256(device.token), jobId: job.jobId, result });
      console.log("Completed " + job.command.type + " job " + job.jobId);
    } catch (error) {
      await api("/device/result", { deviceId: device.deviceId, tokenHash: sha256(device.token), jobId: job.jobId, error: error.message });
      console.error("Job failed: " + error.message);
    }
  } catch (error) {
    console.error("Relay unavailable: " + error.message);
    if (error.status === 401) { console.error("Device pairing is no longer valid. Remove ~/.regen-agent/device.json and restart to pair again."); process.exit(1); }
    await sleep(5000);
  }
}
