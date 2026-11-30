import test from "node:test";
import assert from "node:assert/strict";
import os from "node:os";
import path from "node:path";
import { mkdtemp, mkdir, writeFile, readFile, rm } from "node:fs/promises";
import { spawn } from "node:child_process";
import { createBridgeServer } from "../src/server.mjs";

test("local CLI asks for confirmation and completes a one-time approved write", async (t) => {
  const root = await mkdtemp(path.join(os.tmpdir(), "regen-bridge-cli-"));
  const source = path.join(root, "new-content.gd");
  const workspace = path.join(root, "workspace");
  await mkdir(path.join(workspace, "scripts"), { recursive: true });
  await writeFile(source, "extends Node\n");
  await writeFile(path.join(workspace, "project.godot"), "config_version=5\n");

  const token = "cli-test-token-".padEnd(40, "t");
  const approvalKey = "cli-test-approval-".padEnd(40, "a");
  const bridge = createBridgeServer({ workspaceRoot: workspace, accessToken: token, approvalKey, port: 0 });
  const address = await bridge.listen();
  t.after(async () => {
    await bridge.close();
    await rm(root, { recursive: true, force: true });
  });

  const child = spawn(process.execPath, ["src/cli.mjs", "approve-write", "scripts/new-content.gd", source], {
    cwd: new URL("..", import.meta.url).pathname,
    env: {
      ...process.env,
      REGEN_BRIDGE_URL: "http://127.0.0.1:" + address.port,
      REGEN_BRIDGE_TOKEN: token,
      REGEN_LOCAL_APPROVAL_KEY: approvalKey
    },
    stdio: ["pipe", "pipe", "pipe"]
  });
  let stdout = "";
  let stderr = "";
  child.stdout.setEncoding("utf8").on("data", (chunk) => { stdout += chunk; });
  child.stderr.setEncoding("utf8").on("data", (chunk) => { stderr += chunk; });
  child.stdin.end("YES\n");
  const exitCode = await new Promise((resolve, reject) => {
    child.once("error", reject);
    child.once("close", resolve);
  });

  assert.equal(exitCode, 0, stderr + stdout);
  assert.match(stdout, /Write completed\./);
  assert.equal(await readFile(path.join(workspace, "scripts", "new-content.gd"), "utf8"), "extends Node\n");
});
