import path from "node:path";
import { spawn } from "node:child_process";
import { access, lstat, mkdir, realpath } from "node:fs/promises";

const MAX_OUTPUT = 64 * 1024;
const DEFAULT_TIMEOUT = 10 * 60 * 1000;

export function buildGodotArgs({ operation, projectRoot, preset, output }) {
  if (!path.isAbsolute(projectRoot)) throw new Error("Project root must be an absolute path.");
  if (operation === "version") return { args: ["--version"], outputPath: null };
  if (operation === "import") return { args: ["--headless", "--path", projectRoot, "--import"], outputPath: null };
  if (operation === "validate") return { args: ["--headless", "--path", projectRoot, "--editor", "--quit"], outputPath: null };
  if (operation === "smoke_test") return { args: ["--headless", "--path", projectRoot, "--quit-after", "120"], outputPath: null };
  if (["export_debug", "export_release", "export_apk", "export_aab"].includes(operation)) {
    if (typeof preset !== "string" || !preset.trim() || preset.length > 80) throw new Error("A valid export preset name is required.");
    if (typeof output !== "string" || output.length > 240 || output.startsWith("/") || output.includes("\\") || output.split("/").some(p => !p || p === "." || p === "..")) {
      throw new Error("Output must be a safe relative path under builds/.");
    }
    if (!output.startsWith("builds/")) throw new Error("Exports are restricted to the builds/ directory.");
    if (operation === "export_apk" && !output.toLowerCase().endsWith(".apk")) throw new Error("Android APK export output must end in .apk.");
    if (operation === "export_aab" && !output.toLowerCase().endsWith(".aab")) throw new Error("Android App Bundle export output must end in .aab.");
    const outputPath = path.resolve(projectRoot, output);
    if (!outputPath.startsWith(path.resolve(projectRoot) + path.sep)) throw new Error("Export path escaped project root.");
    return { args: ["--headless", "--path", projectRoot, operation === "export_debug" ? "--export-debug" : "--export-release", preset.trim(), outputPath], outputPath };
  }
  throw new Error("Unsupported Godot operation.");
}

async function prepareExportTarget(projectRoot, outputPath) {
  const root = await realpath(projectRoot);
  const relative = path.relative(root, outputPath);
  if (!relative.startsWith("builds" + path.sep)) throw new Error("Export path escaped the builds directory.");
  const parts = relative.split(path.sep);
  let current = root;
  for (const part of parts.slice(0, -1)) {
    current = path.join(current, part);
    try {
      const stat = await lstat(current);
      if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error("Export parent directories must be regular directories, not symlinks.");
    } catch (error) {
      if (error.code !== "ENOENT") throw error;
      await mkdir(current);
    }
  }
  try {
    const stat = await lstat(outputPath);
    if (stat.isSymbolicLink() || !stat.isFile()) throw new Error("Export target must be a regular file, not a symlink or directory.");
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  const parent = await realpath(path.dirname(outputPath));
  if (parent !== root && !parent.startsWith(root + path.sep)) throw new Error("Export parent escaped project root.");
}

export function parseGodotDiagnostics(stdout = "", stderr = "") {
  const lines = (String(stdout) + "\n" + String(stderr)).split(/\r?\n/);
  const diagnostics = [];
  const seen = new Set();
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    if (!/(?:SCRIPT ERROR|ERROR|WARNING):/i.test(line)) continue;
    const context = lines.slice(index, index + 3).join(" ");
    const location = context.match(/(res:\/\/[^:\s]+):(\d+)/);
    const severity = /WARNING:/i.test(line) ? "warning" : "error";
    const item = {
      severity,
      message: line.trim().slice(0, 2000),
      path: location?.[1] || null,
      line: location ? Number(location[2]) : null
    };
    const key = item.severity + "|" + item.message;
    if (seen.has(key)) continue;
    seen.add(key);
    diagnostics.push(item);
    if (diagnostics.length >= 100) break;
  }
  return diagnostics;
}

export async function runGodotTask({ projectRoot, operation, preset, output, binary = process.env.REGEN_GODOT_BIN || "godot", timeoutMs = DEFAULT_TIMEOUT }) {
  await access(path.join(projectRoot, "project.godot"));
  const plan = buildGodotArgs({ operation, projectRoot, preset, output });
  if (plan.outputPath) await prepareExportTarget(projectRoot, plan.outputPath);
  const startedAt = Date.now();
  const child = spawn(binary, plan.args, { cwd: projectRoot, shell: false, windowsHide: true, stdio: ["ignore", "pipe", "pipe"] });
  let stdout = "";
  let stderr = "";
  let overflow = false;
  const append = (current, chunk) => {
    const next = current + chunk.toString("utf8");
    if (Buffer.byteLength(next, "utf8") > MAX_OUTPUT) { overflow = true; return next.slice(-MAX_OUTPUT); }
    return next;
  };
  child.stdout.on("data", chunk => { stdout = append(stdout, chunk); });
  child.stderr.on("data", chunk => { stderr = append(stderr, chunk); });
  let timer;
  const result = await new Promise((resolve, reject) => {
    timer = setTimeout(() => { child.kill("SIGTERM"); resolve({ code: null, signal: "TIMEOUT" }); }, Math.min(Math.max(timeoutMs, 1000), DEFAULT_TIMEOUT));
    child.once("error", reject);
    child.once("close", (code, signal) => resolve({ code, signal }));
  }).finally(() => clearTimeout(timer));
  return {
    operation,
    executable: binary,
    args: plan.args,
    exit_code: result.code,
    signal: result.signal,
    success: result.code === 0,
    timed_out: result.signal === "TIMEOUT",
    output_truncated: overflow,
    stdout,
    stderr,
    diagnostics: parseGodotDiagnostics(stdout, stderr),
    duration_ms: Date.now() - startedAt,
    artifact: plan.outputPath && result.code === 0 ? plan.outputPath : null
  };
}


export async function runGodotBuild({
  projectRoot,
  operation,
  preset,
  output,
  binary = process.env.REGEN_GODOT_BIN || "godot",
  timeoutMs = DEFAULT_TIMEOUT,
  runTask = runGodotTask
}) {
  if (!["export_debug", "export_release", "export_apk", "export_aab"].includes(operation)) {
    throw new Error("A build operation must be an export_debug, export_release, export_apk, or export_aab task.");
  }
  const preflight = [];
  for (const stage of ["import", "validate"]) {
    const result = await runTask({ projectRoot, operation: stage, binary, timeoutMs });
    preflight.push(result);
    if (!result.success) {
      return {
        success: false,
        stopped_at: stage,
        preflight,
        build: null,
        artifact: null,
        diagnostics: preflight.flatMap(item => item.diagnostics || []).slice(0, 100)
      };
    }
  }
  const build = await runTask({ projectRoot, operation, preset, output, binary, timeoutMs });
  return {
    success: build.success,
    stopped_at: build.success ? null : "build",
    preflight,
    build,
    artifact: build.success ? build.artifact : null,
    diagnostics: [...preflight.flatMap(item => item.diagnostics || []), ...(build.diagnostics || [])].slice(0, 100)
  };
}

export async function runGodotDebugCycle({ projectRoot, binary = process.env.REGEN_GODOT_BIN || "godot" }) {
  const validation = await runGodotTask({ projectRoot, operation: "validate", binary });
  if (!validation.success) return { success: false, stopped_at: "validate", validation, smoke_test: null, diagnostics: validation.diagnostics };
  const smokeTest = await runGodotTask({ projectRoot, operation: "smoke_test", binary });
  const diagnostics = [...validation.diagnostics, ...smokeTest.diagnostics].slice(0, 100);
  return { success: smokeTest.success, stopped_at: smokeTest.success ? null : "smoke_test", validation, smoke_test: smokeTest, diagnostics };
}
