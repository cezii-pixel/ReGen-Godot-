/**
 * ReGen Store API
 * Godot Asset Library-compatible read API for ReGen-curated packages.
 * Runtime: Cloudflare Workers + D1 + R2.
 */
const json = (data, status = 200) => new Response(JSON.stringify(data), {
  status,
  headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=60" },
});
const cors = (response) => {
  const headers = new Headers(response.headers);
  headers.set("access-control-allow-origin", "*");
  headers.set("access-control-allow-methods", "GET, HEAD, OPTIONS");
  headers.set("access-control-allow-headers", "content-type");
  return new Response(response.body, { status: response.status, headers });
};
const slug = (value) => String(value || "").toLowerCase().replace(/[^a-z0-9-]/g, "");
const parseTags = (value) => {
  try { return JSON.parse(value || "[]"); } catch { return []; }
};
const publicAsset = (row, origin) => ({
  name: row.name,
  slug: row.slug,
  description: row.description || "",
  thumbnail: row.thumbnail || "",
  store_url: origin + "/asset/" + encodeURIComponent(row.publisher_slug) + "/" + encodeURIComponent(row.slug),
  license_type: row.license_type,
  license_url: row.license_url,
  reviews_score: Number(row.reviews_score || 0),
  publisher: { name: row.publisher_name, slug: row.publisher_slug, verified: Boolean(row.publisher_verified) },
});
async function route(request, env) {
  const url = new URL(request.url);
  const path = url.pathname.replace(/\\/+$/, "") || "/";
  if (request.method === "OPTIONS") return new Response(null, { status: 204 });
  if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "Method not allowed" }, 405);

  if (path === "/" || path === "/api/v1" || path === "/api/v1/") {
    return json({ name: "ReGen Store", service: "ReGen Store Catalog API", api_version: "1", status: "online", catalog: "ReGen Curated" });
  }
  if (!path.startsWith("/api/v1/")) return json({ error: "Not found" }, 404);
  const apiPath = path.slice("/api/v1".length);

  if (apiPath === "/tags" || apiPath === "/tags/") {
    const { results } = await env.DB.prepare("SELECT slug, display_name FROM tags ORDER BY display_name").all();
    return json(results.map((tag) => ({ ...tag, featured: true })));
  }
  if (apiPath === "/licenses" || apiPath === "/licenses/") {
    const { results } = await env.DB.prepare("SELECT DISTINCT license_type AS type FROM assets WHERE status = 'published' ORDER BY type").all();
    return json(results);
  }
  if (apiPath.startsWith("/search/query")) {
    const query = (url.searchParams.get("query") || "").trim().slice(0, 120);
    const page = Math.max(1, Math.min(1000, Number(url.searchParams.get("page") || 1)));
    const limit = 24;
    const offset = (page - 1) * limit;
    const type = url.searchParams.get("type");
    const tag = query.match(/#([a-z0-9_-]+)/i)?.[1] || "";
    const textQuery = query.replace(/#[a-z0-9_-]+/ig, "").trim();
    const terms = "%" + textQuery.replace(/[\\%_]/g, "\\$&") + "%";
    const conditions = ["a.status = 'published'"];
    const params = [];
    if (textQuery) {
      conditions.push("(a.name LIKE ? ESCAPE '\\' OR a.description LIKE ? ESCAPE '\\')");
      params.push(terms, terms);
    }
    if (tag) {
      conditions.push("EXISTS (SELECT 1 FROM asset_tags at JOIN tags t ON t.id = at.tag_id WHERE at.asset_id = a.id AND t.slug = ?)");
      params.push(slug(tag));
    }
    if (type === "1") conditions.push("a.asset_type = 'template'");
    if (type === "0") conditions.push("a.asset_type != 'template'");
    const licenses = url.searchParams.getAll("licenses");
    for (const license of licenses.slice(0, 12)) { conditions.push("a.license_type = ?"); params.push(license); }
    const where = conditions.join(" AND ");
    const countRow = await env.DB.prepare("SELECT COUNT(*) AS count FROM assets a WHERE " + where).bind(...params).first();
    const rows = await env.DB.prepare(
      "SELECT a.*, p.name AS publisher_name, p.slug AS publisher_slug, p.verified AS publisher_verified FROM assets a JOIN publishers p ON p.id = a.publisher_id WHERE " + where + " ORDER BY a.updated_at DESC LIMIT ? OFFSET ?"
    ).bind(...params, limit, offset).all();
    return json({ count: Number(countRow?.count || 0), hits: rows.results.map((row) => ({ asset: publicAsset(row, url.origin) })) });
  }
  if (apiPath.startsWith("/assets/")) {
    const parts = apiPath.split("/").filter(Boolean);
    const assetSlug = slug(parts[parts.length - 1]);
    if (!assetSlug) return json({ error: "Asset not found" }, 404);
    const row = await env.DB.prepare(
      "SELECT a.*, p.name AS publisher_name, p.slug AS publisher_slug, p.verified AS publisher_verified FROM assets a JOIN publishers p ON p.id = a.publisher_id WHERE a.slug = ? AND a.status = 'published' LIMIT 1"
    ).bind(assetSlug).first();
    if (!row) return json({ error: "Asset not found" }, 404);
    const releases = await env.DB.prepare(
      "SELECT version, changes, compat_min, compat_max, download_key, sha256, stable FROM releases WHERE asset_id = ? ORDER BY created_at DESC"
    ).bind(row.id).all();
    const tags = await env.DB.prepare(
      "SELECT t.slug, t.display_name FROM tags t JOIN asset_tags at ON at.tag_id = t.id WHERE at.asset_id = ? ORDER BY t.display_name"
    ).bind(row.id).all();
    const asset = publicAsset(row, url.origin);
    return json({
      ...asset,
      body_bbcode: row.description || "",
      source: row.source_url || "",
      tags: tags.results,
      media: [],
      releases: releases.results.map((release) => ({
        version: release.version,
        changes_bbcode: release.changes || "",
        min_godot_version: release.compat_min || "4.3",
        max_godot_version: release.compat_max || "5.0",
        stable: Boolean(release.stable),
        download_url: url.origin + "/api/v1/downloads/" + encodeURIComponent(release.download_key),
        sha256: release.sha256 || "",
      })),
    });
  }
  if (apiPath.startsWith("/downloads/")) {
    const key = decodeURIComponent(apiPath.slice("/downloads/".length));
    if (!key || key.includes("..") || key.includes("/")) return json({ error: "Invalid package key" }, 400);
    const object = await env.PACKAGES.get(key);
    if (!object) return json({ error: "Package not found" }, 404);
    const headers = new Headers();
    object.writeHttpMetadata(headers);
    headers.set("etag", object.httpEtag);
    headers.set("content-type", "application/zip");
    headers.set("content-disposition", 'attachment; filename="' + key.replace(/[^a-zA-Z0-9._-]/g, "_") + '"');
    return new Response(object.body, { headers });
  }
  return json({ error: "Not found" }, 404);
}
export default {
  async fetch(request, env) {
    try { return cors(await route(request, env)); }
    catch (error) {
      console.error("ReGen Store API failure", error);
      return cors(json({ error: "Internal Store error" }, 500));
    }
  },
};
