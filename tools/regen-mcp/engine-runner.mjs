import path from "node:path";
import { spawn } from "node:child_process";
import { access, mkdir } from "node:fs/promises";

const MAX_OUTPUT = 64 * 1024;
const DEFAULT_TIMEOUT = 10 * 60 * 1000;

export function buildGodotArgs({ operation, projectRoot, preset, output }) {
  if (!path.isAbsolute(projectRoot)) throw new Error("Project root must be an absolute path.");
  const projectFile = path.join(projectRoot, "project.godot");
  if (operation === "version") return { args: ["--version"], outputPath: null };
  if (operation === "import") return { args: ["--headless", "--path", projectRoot, "--import"], outputPath: null };
  if (operation === "validate") return { args: ["--headless", "--path", projectRoot, "--editor", "--quit"], outputPath: null };
  if (operation === "smoke_test") return { args: ["--headless", "--path", projectRoot, "--quit-after", "120"], outputPath: null };
  if (operation === "export_debug" || operation === "export_release") {
    if (typeof preset !== "string" || !preset.trim() || preset.length > 80) throw new Error("A valid export preset name is required.");
    if (typeof output !== "string" || output.length > 240 || output.startsWith("/") || output.includes("\\") || output.split("/").some(p => !p || p === "." || p === "..")) {
      throw new Error("Output must be a safe relative path under builds/.");
    }
    if (!output.startsWith("builds/")) throw new Error("Exports are restricted to the builds/ directory.");
    const outputPath = path.resolve(projectRoot, output);
    if (!outputPath.startsWith(path.resolve(projectRoot) + path.sep)) throw new Error("Export path escaped project root.");
    return { args: ["--headless", "--path", projectRoot, operation === "export_debug" ? "--export-debug" : "--export-release", preset.trim(), outputPath], outputPath };
  }
  throw new Error("Unsupported Godot operation.");
}

export async function runGodotTask({ projectRoot, operation, preset, output, binary = process.env.REGEN_GODOT_BIN || "godot", timeoutMs = DEFAULT_TIMEOUT }) {
  await access(path.join(projectRoot, "project.godot"));
  const plan = buildGodotArgs({ operation, projectRoot, preset, output });
  if (plan.outputPath) await mkdir(path.dirname(plan.outputPath), { recursive: true });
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
    duration_ms: Date.now() - startedAt,
    artifact: plan.outputPath && result.code === 0 ? plan.outputPath : null
  };
}
