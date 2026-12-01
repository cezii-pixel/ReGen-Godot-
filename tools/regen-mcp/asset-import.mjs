import path from "node:path";
import { isIP } from "node:net";

const EXTENSIONS = {
  models: new Set([".glb", ".gltf", ".fbx", ".obj", ".mtl"]),
  animations: new Set([".glb", ".gltf", ".fbx"]),
  textures: new Set([".png", ".jpg", ".jpeg", ".webp", ".tga", ".exr"]),
  audio: new Set([".wav", ".ogg", ".mp3", ".flac"])
};
const MAX_ASSET_BYTES = 50 * 1024 * 1024;
const REDIRECTS = new Set([301, 302, 303, 307, 308]);

export function validateAssetImport({ url, relativePath, allowedHosts = [] }) {
  if (typeof relativePath !== "string" || relativePath.length > 512 || relativePath.startsWith("/") || relativePath.includes("\\") || relativePath.includes("\0")) {
    throw new Error("Asset path must be a safe relative workspace path.");
  }
  const parts = relativePath.split("/");
  if (parts.some(part => !part || part === "." || part === "..")) throw new Error("Asset path must be a safe relative workspace path.");
  if (parts.length < 3 || parts[0] !== "assets" || !EXTENSIONS[parts[1]]) {
    throw new Error("Asset path must be under assets/models, assets/animations, assets/textures, or assets/audio.");
  }
  const extension = path.extname(parts.at(-1)).toLowerCase();
  if (!EXTENSIONS[parts[1]].has(extension)) throw new Error("File extension is not supported for this asset category.");
  let parsed;
  if (typeof url !== "string" || url.length > 8192) throw new Error("Asset URL is invalid or too long.");
  try { parsed = new URL(url); } catch { throw new Error("Asset URL is invalid."); }
  if (parsed.protocol !== "https:" || (parsed.port && parsed.port !== "443") || parsed.username || parsed.password || isIP(parsed.hostname) || parsed.hostname === "localhost" || parsed.hostname.endsWith(".localhost") || parsed.hostname.endsWith(".local") || parsed.hostname.endsWith(".internal")) {
    throw new Error("Only public HTTPS asset URLs without embedded credentials are accepted.");
  }
  const host = parsed.hostname.toLowerCase();
  const allowed = allowedHosts.map(value => String(value).trim().toLowerCase()).filter(Boolean);
  if (!allowed.length || !allowed.some(value => host === value || host.endsWith("." + value))) {
    throw new Error("Asset URL host is not in REGEN_ASSET_HOSTS.");
  }
  return { url: parsed, relativePath, category: parts[1], extension, host };
}

export async function downloadAssetBytes(url, allowedHosts, fetchImpl = fetch) {
  let current = new URL(url);
  for (let redirects = 0; redirects <= 3; redirects += 1) {
    validateAssetImport({ url: current.href, relativePath: "assets/models/asset.glb", allowedHosts });
    const response = await fetchImpl(current, { redirect: "manual", signal: AbortSignal.timeout(120_000) });
    if (REDIRECTS.has(response.status)) {
      if (redirects === 3) throw new Error("Asset URL exceeded the redirect limit.");
      const location = response.headers.get("location");
      if (!location) throw new Error("Asset redirect did not include a location.");
      current = new URL(location, current);
      continue;
    }
    if (!response.ok) throw new Error("Asset download failed with HTTP " + response.status + ".");
    const declared = Number(response.headers.get("content-length") || 0);
    if (declared > MAX_ASSET_BYTES) throw new Error("Asset exceeds the 50 MiB download limit.");
    if (!response.body) throw new Error("Asset response has no body.");
    const reader = response.body.getReader();
    const chunks = [];
    let total = 0;
    try {
      while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.byteLength;
        if (total > MAX_ASSET_BYTES) {
          await reader.cancel();
          throw new Error("Asset exceeds the 50 MiB download limit.");
        }
        chunks.push(Buffer.from(value));
      }
    } finally { reader.releaseLock(); }
    return { bytes: Buffer.concat(chunks, total), contentType: response.headers.get("content-type") || "application/octet-stream", finalHost: current.hostname };
  }
  throw new Error("Asset download failed.");
}

const MAX_ADDON_FILE_BYTES = 256 * 1024;
const PNG_SIGNATURE = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);

export function decodePinnedAddonPayload(fileName, bytes) {
  if (typeof fileName !== "string" || !fileName || !(bytes instanceof Uint8Array)) {
    throw new Error("Pinned addon payload must include a file name and byte array.");
  }
  if (bytes.byteLength === 0 || bytes.byteLength > MAX_ADDON_FILE_BYTES) {
    throw new Error("Invalid ReGen AI addon source size.");
  }

  if (fileName.toLowerCase().endsWith(".png")) {
    if (bytes.byteLength < 24 || !PNG_SIGNATURE.every((value, index) => bytes[index] === value)) {
      throw new Error("Invalid PNG signature in pinned addon icon.");
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
    const width = view.getUint32(16, false);
    const height = view.getUint32(20, false);
    if (width < 1 || height < 1 || width > 4096 || height > 4096) {
      throw new Error("Pinned addon PNG dimensions are outside the supported range.");
    }
    return { bytes, content: null, binary: true, width, height };
  }

  if (bytes.includes(0)) throw new Error("Pinned ReGen AI addon text contains binary data.");
  let content;
  try {
    content = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw new Error("Pinned ReGen AI addon source is not valid UTF-8 text.");
  }
  return { bytes, content, binary: false };
}
