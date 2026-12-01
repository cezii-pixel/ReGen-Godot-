import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { validateAssetImport, downloadAssetBytes, decodePinnedAddonPayload } from "./asset-import.mjs";

test("accepts GLB models and animated GLTF from allowlisted HTTPS hosts", () => {
  assert.equal(validateAssetImport({ url: "https://cdn.example.org/model.glb?sig=x", relativePath: "assets/models/hero.glb", allowedHosts: ["example.org"] }).category, "models");
  assert.equal(validateAssetImport({ url: "https://cdn.example.org/walk.glb", relativePath: "assets/animations/walk.glb", allowedHosts: ["example.org"] }).extension, ".glb");
});

test("rejects unsafe paths, extensions, credentials and unapproved hosts", () => {
  const base = { url: "https://cdn.example.org/model.glb", allowedHosts: ["example.org"] };
  assert.throws(() => validateAssetImport({ ...base, relativePath: "../model.glb" }), /safe relative/);
  assert.throws(() => validateAssetImport({ ...base, relativePath: "assets/models/../../escape.glb" }), /safe relative/);
  assert.throws(() => validateAssetImport({ ...base, relativePath: "assets/animations/model.obj" }), /extension/);
  assert.throws(() => validateAssetImport({ ...base, url: "http://cdn.example.org/model.glb", relativePath: "assets/models/model.glb" }), /HTTPS/);
  assert.throws(() => validateAssetImport({ ...base, url: "https://127.0.0.1/model.glb", relativePath: "assets/models/model.glb" }), /HTTPS/);
  assert.throws(() => validateAssetImport({ ...base, url: "https://user:pass@cdn.example.org/model.glb", relativePath: "assets/models/model.glb" }), /HTTPS/);
  assert.throws(() => validateAssetImport({ ...base, allowedHosts: ["other.example"] , relativePath: "assets/models/model.glb" }), /REGEN_ASSET_HOSTS/);
});

test("downloads a bounded asset and validates redirect hosts", async () => {
  const fakeFetch = async () => new Response(new Uint8Array([1, 2, 3]), { status: 200, headers: { "content-type": "model/gltf-binary", "content-length": "3" } });
  const result = await downloadAssetBytes("https://cdn.example.org/model.glb", ["example.org"], fakeFetch);
  assert.equal(result.bytes.length, 3);
  assert.equal(result.finalHost, "cdn.example.org");
  const redirect = async () => new Response(null, { status: 302, headers: { location: "https://evil.test/file.glb" } });
  await assert.rejects(() => downloadAssetBytes("https://cdn.example.org/model.glb", ["example.org"], redirect), /REGEN_ASSET_HOSTS/);
});

test("keeps the pinned Ziyu PNG binary intact instead of decoding it as UTF-8", async () => {
  const png = new Uint8Array(await readFile(new URL("./ai-addon/addons/regen_ai/ziyu-icon.png", import.meta.url)));
  const decoded = decodePinnedAddonPayload("ziyu-icon.png", png);
  assert.equal(decoded.binary, true);
  assert.equal(decoded.width, 256);
  assert.equal(decoded.height, 256);
  assert.equal(decoded.content, null);
  assert.deepEqual(decoded.bytes, png);
});

test("rejects malformed or oversized pinned addon PNG files", () => {
  assert.throws(() => decodePinnedAddonPayload("ziyu-icon.png", new Uint8Array([1, 2, 3, 4])), /PNG signature/);
  assert.throws(() => decodePinnedAddonPayload("ziyu-icon.png", new Uint8Array(256 * 1024 + 1)), /source size/);
});

