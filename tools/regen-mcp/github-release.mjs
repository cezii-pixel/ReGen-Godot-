import path from "node:path";
import { createHash } from "node:crypto";
import { createReadStream } from "node:fs";
import { lstat, realpath } from "node:fs/promises";

const MAX_RELEASE_ASSET_BYTES = 500 * 1024 * 1024;
const MIME = {
  ".apk": "application/vnd.android.package-archive",
  ".aab": "application/octet-stream",
  ".exe": "application/vnd.microsoft.portable-executable",
  ".zip": "application/zip",
  ".dmg": "application/x-apple-diskimage",
  ".pck": "application/octet-stream",
  ".wasm": "application/wasm"
};

export function validateReleaseRequest({ repository, tag, title, notes, artifactPath }) {
  if (typeof repository !== "string" || !/^[A-Za-z0-9_.-]+\/[A-Za-z0-9_.-]+$/.test(repository)) throw new Error("REGEN_GITHUB_REPO must be owner/repository.");
  if (typeof tag !== "string" || !/^[A-Za-z0-9][A-Za-z0-9._-]{0,79}$/.test(tag)) throw new Error("Release tag is invalid.");
  if (typeof title !== "string" || !title.trim() || title.length > 120) throw new Error("Release title must contain 1 to 120 characters.");
  if (typeof notes !== "string" || notes.length > 5000) throw new Error("Release notes must be 5000 characters or fewer.");
  if (typeof artifactPath !== "string" || artifactPath.length > 240 || artifactPath.startsWith("/") || artifactPath.includes("\\") || artifactPath.split("/").some(part => !part || part === "." || part === "..") || !artifactPath.startsWith("builds/")) {
    throw new Error("Release artifact must be a safe relative path under builds/.");
  }
  return { repository, tag, title: title.trim(), notes, artifactPath };
}

async function githubJson(fetchImpl, url, options) {
  const response = await fetchImpl(url, options);
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error("GitHub API returned HTTP " + response.status + ": " + String(data.message || "request failed").slice(0, 300));
  return data;
}

export async function publishGithubRelease({ workspaceRoot, repository, tag, title, notes = "", artifactPath, token, confirm, fetchImpl = fetch }) {
  const request = validateReleaseRequest({ repository, tag, title, notes, artifactPath });
  if (typeof token !== "string" || token.length < 20) throw new Error("Set a valid REGEN_GITHUB_TOKEN on the local device.");
  const root = await realpath(workspaceRoot);
  const parts = artifactPath.split("/");
  let current = root;
  for (const part of parts.slice(0, -1)) {
    current = path.join(current, part);
    const stat = await lstat(current);
    if (stat.isSymbolicLink() || !stat.isDirectory()) throw new Error("Release artifact parent must be a regular directory.");
  }
  const parent = await realpath(current);
  if (parent !== root && !parent.startsWith(root + path.sep)) throw new Error("Release artifact escaped the project root.");
  const file = path.join(parent, parts.at(-1));
  const stat = await lstat(file);
  if (stat.isSymbolicLink() || !stat.isFile()) throw new Error("Release artifact must be a regular file.");
  if (stat.size < 1 || stat.size > MAX_RELEASE_ASSET_BYTES) throw new Error("Release artifact must be between 1 byte and 500 MiB.");
  const hash = createHash("sha256");
  for await (const chunk of createReadStream(file)) hash.update(chunk);
  const digest = hash.digest("hex");
  const preview = { repository, tag, title: request.title, artifact: artifactPath, bytes: stat.size, sha256: digest };
  if (typeof confirm !== "function" || !await confirm(preview)) return { published: false, approved: false, preview };
  const headers = {
    accept: "application/vnd.github+json",
    authorization: "Bearer " + token,
    "x-github-api-version": "2022-11-28",
    "user-agent": "ReGen-MCP-Release-Publisher"
  };
  const base = "https://api.github.com/repos/" + repository;
  const existing = await fetchImpl(base + "/releases/tags/" + encodeURIComponent(tag), { headers });
  if (existing.status !== 404) {
    if (existing.ok) throw new Error("A release with this tag already exists. Choose a new tag.");
    throw new Error("Could not check existing release tag (HTTP " + existing.status + ").");
  }
  const release = await githubJson(fetchImpl, base + "/releases", {
    method: "POST", headers: { ...headers, "content-type": "application/json" },
    body: JSON.stringify({ tag_name: tag, name: request.title, body: notes, draft: true, prerelease: false })
  });
  const uploadBase = String(release.upload_url || "").replace(/\{\?name,label\}$/, "");
  if (!uploadBase || !release.id) throw new Error("GitHub created a draft release but returned no upload endpoint.");
  const uploadUrl = new URL(uploadBase);
  uploadUrl.searchParams.set("name", path.basename(file));
  const uploadResponse = await fetchImpl(uploadUrl, {
    method: "POST",
    headers: { ...headers, "content-type": MIME[path.extname(file).toLowerCase()] || "application/octet-stream", "content-length": String(stat.size) },
    body: createReadStream(file),
    duplex: "half",
    signal: AbortSignal.timeout(10 * 60 * 1000)
  });
  const uploaded = await uploadResponse.json().catch(() => ({}));
  if (!uploadResponse.ok) throw new Error("Artifact upload failed (HTTP " + uploadResponse.status + "); the draft release remains at " + release.html_url + ".");
  const published = await githubJson(fetchImpl, base + "/releases/" + release.id, {
    method: "PATCH", headers: { ...headers, "content-type": "application/json" }, body: JSON.stringify({ draft: false })
  });
  return { published: true, url: published.html_url, tag, artifact: uploaded.name || path.basename(file), bytes: stat.size, sha256: digest };
}
