#!/usr/bin/env node
import { createHash } from "node:crypto";
import { readFile } from "node:fs/promises";
import { createInterface } from "node:readline/promises";
import { stdin, stdout } from "node:process";

const base = process.env.REGEN_BRIDGE_URL || "http://127.0.0.1:8765";
const bridgeUrl = new URL(base);
if (bridgeUrl.protocol !== "http:" || !["127.0.0.1", "localhost", "[::1]"].includes(bridgeUrl.hostname) || bridgeUrl.username || bridgeUrl.password) {
  console.error("Approval credentials may only be sent to a local loopback bridge URL.");
  process.exit(2);
}
const token = process.env.REGEN_BRIDGE_TOKEN;
const approvalKey = process.env.REGEN_LOCAL_APPROVAL_KEY;

function usage() {
  console.log("Usage: node src/cli.mjs approve-write <workspace-relative-path> <local-file>");
  console.log("Shows the exact destination and content hash, asks for local confirmation, then writes once.");
}
if (process.argv[2] !== "approve-write" || process.argv.length !== 5) {
  usage();
  process.exit(process.argv.length === 2 ? 0 : 2);
}
if (!token || !approvalKey) {
  console.error("Set REGEN_BRIDGE_TOKEN and REGEN_LOCAL_APPROVAL_KEY in this local terminal.");
  process.exit(2);
}

const relativePath = process.argv[3];
const localFile = process.argv[4];
const data = await readFile(localFile);
const sha256 = createHash("sha256").update(data).digest("hex");
console.log("ReGen Local Bridge write approval");
console.log("Workspace destination: " + relativePath);
console.log("Source file: " + localFile);
console.log("Bytes: " + data.length);
console.log("SHA-256: " + sha256);
console.log("Approval expires after 120 seconds and can be used once.");

const rl = createInterface({ input: stdin, output: stdout });
const answer = await rl.question("Approve this exact file content and destination? Type YES: ");
rl.close();
if (answer !== "YES") {
  console.log("Approval cancelled.");
  process.exit(1);
}

const headers = {
  authorization: "Bearer " + token,
  "content-type": "application/json"
};
const issueResponse = await fetch(base + "/v1/approvals", {
  method: "POST",
  headers: { ...headers, "x-local-approval-key": approvalKey },
  body: JSON.stringify({ operation: "file.write", path: relativePath, sha256 })
});
const issue = await issueResponse.json();
if (!issueResponse.ok) {
  console.error(issue.error || "Could not issue approval ticket.");
  process.exit(1);
}

const writeResponse = await fetch(base + "/v1/file?path=" + encodeURIComponent(relativePath), {
  method: "PUT",
  headers: { ...headers, "x-regen-approval": issue.approval_ticket, "content-type": "application/octet-stream" },
  body: data
});
const result = await writeResponse.json();
if (!writeResponse.ok) {
  console.error(result.error || "The approved write failed.");
  process.exit(1);
}
console.log("Write completed.");
console.log("Workspace path: " + result.path);
console.log("Bytes written: " + result.bytes_written);
console.log("SHA-256: " + result.sha256);
