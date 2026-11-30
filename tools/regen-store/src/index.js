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
const escapeHtml = (value) => String(value ?? "").replace(/[&<>"]/g, (char) => {
  if (char === "&") return "&amp;";
  if (char === "<") return "&lt;";
  if (char === ">") return "&gt;";
  return "&quot;";
});
const page = (title, body) => new Response(`<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="theme-color" content="#111318"><title>${escapeHtml(title)} · ReGen Store</title><style>*{box-sizing:border-box}body{margin:0;background:#111318;color:#eceef2;font:15px/1.6 Inter,system-ui,sans-serif}a{color:#c7d2fe;text-decoration:none}a:hover{text-decoration:underline}.wrap{max-width:1040px;margin:auto;padding:36px 22px}.top{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid #30343d;padding-bottom:18px}.brand{font-weight:700;letter-spacing:-.04em;font-size:21px}.muted{color:#9ba3b4}.hero{padding:54px 0 30px}.hero h1{font-size:clamp(34px,6vw,58px);line-height:1.05;letter-spacing:-.055em;margin:0 0 14px}.search{display:flex;gap:8px;margin:24px 0}.search input{flex:1;min-width:0;background:#1a1e26;color:#fff;border:1px solid #383e49;border-radius:8px;padding:13px}.search button{background:#e7eaf1;color:#111318;border:0;border-radius:8px;padding:12px 18px;font-weight:650;cursor:pointer}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:12px}.item{display:block;border:1px solid #30343d;border-radius:10px;padding:18px;background:#171a21}.item h2{font-size:17px;margin:0 0 6px}.item p{margin:8px 0;color:#aeb5c2}.tag{font-size:12px;color:#aeb5c2}.detail{max-width:760px;padding-top:54px}.detail h1{font-size:42px;letter-spacing:-.04em;line-height:1.1}.footer{border-top:1px solid #30343d;margin-top:48px;padding-top:18px;color:#8992a2;font-size:13px}@media(max-width:560px){.wrap{padding:22px 16px}.hero{padding-top:38px}.search{flex-direction:column}}</style></head><body><main class="wrap"><header class="top"><a class="brand" href="/">ReGen Store</a><span class="muted">Curated tools for creators</span></header>${body}<footer class="footer">ReGen Store · ReGen-curated packages · Check each asset license before use.</footer></main></body></html>`, { headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=60" } });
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
  const path = url.pathname.replace(/\/+$/, "") || "/";
  if (request.method === "OPTIONS") return new Response(null, { status: 204 });
  if (request.method !== "GET" && request.method !== "HEAD") return json({ error: "Method not allowed" }, 405);

  if (path === "/") {
    const term = (url.searchParams.get("q") || "").trim().slice(0, 100);
    const rows = term
      ? await env.DB.prepare("SELECT a.*, p.name AS publisher_name, p.slug AS publisher_slug, p.verified AS publisher_verified FROM assets a JOIN publishers p ON p.id = a.publisher_id WHERE a.status = 'published' AND (a.name LIKE ? OR a.description LIKE ?) ORDER BY a.updated_at DESC LIMIT 30").bind("%" + term + "%", "%" + term + "%").all()
      : await env.DB.prepare("SELECT a.*, p.name AS publisher_name, p.slug AS publisher_slug, p.verified AS publisher_verified FROM assets a JOIN publishers p ON p.id = a.publisher_id WHERE a.status = 'published' ORDER BY a.updated_at DESC LIMIT 30").all();
    const cards = rows.results.map((row) => `<a class="item" href="/asset/${encodeURIComponent(row.publisher_slug)}/${encodeURIComponent(row.slug)}"><span class="tag">${escapeHtml(row.license_type)} · ${escapeHtml(row.asset_type)}</span><h2>${escapeHtml(row.name)}</h2><p>${escapeHtml(row.description).slice(0, 180)}</p><span class="tag">by ${escapeHtml(row.publisher_name)}</span></a>`).join("");
    return page("Home", `<section class="hero"><h1>Build something<br>worth sharing.</h1><p class="muted">Discover ReGen-tested tools, templates, shaders and project assets.</p><form class="search"><input name="q" value="${escapeHtml(term)}" placeholder="Search the catalog"><button>Search</button></form></section><section class="grid">${cards || '<p class="muted">No published assets yet. The catalog is ready for its first curated release.</p>'}</section>`);
  }
  if (path.startsWith("/asset/")) {
    const parts = path.split("/").filter(Boolean);
    const assetSlug = slug(parts[parts.length - 1]);
    const row = await env.DB.prepare("SELECT a.*, p.name AS publisher_name FROM assets a JOIN publishers p ON p.id = a.publisher_id WHERE a.slug = ? AND a.status = 'published' LIMIT 1").bind(assetSlug).first();
    if (!row) return page("Asset not found", '<section class="detail"><h1>Asset not found</h1><p class="muted">This package may be unpublished or its link is outdated.</p><a href="/">Back to Store</a></section>');
    return page(row.name, `<article class="detail"><p class="muted"><a href="/">Store</a> / ${escapeHtml(row.publisher_name)}</p><h1>${escapeHtml(row.name)}</h1><p class="muted">Published by ${escapeHtml(row.publisher_name)}</p><p>${escapeHtml(row.description)}</p><p><strong>License:</strong> ${escapeHtml(row.license_type)} · <a href="${escapeHtml(row.license_url)}" rel="noreferrer">View license</a></p><p><a href="${escapeHtml(row.source_url)}" rel="noreferrer">Source project</a></p><p class="muted">Install this package from the ReGen Editor Store. Verify compatibility and license terms before use.</p></article>`);
  }
  if (path === "/api/v1" || path === "/api/v1/") {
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
    const licenses = url.searchParams.getAll("licenses").slice(0, 12);
    if (licenses.length) {
      conditions.push("a.license_type IN (" + licenses.map(() => "?").join(",") + ")");
      params.push(...licenses);
    }
    const where = conditions.join(" AND ");
    const countRow = await env.DB.prepare("SELECT COUNT(*) AS count FROM assets a WHERE " + where).bind(...params).first();
    const rows = await env.DB.prepare(
      "SELECT a.*, p.name AS publisher_name, p.slug AS publisher_slug, p.verified AS publisher_verified FROM assets a JOIN publishers p ON p.id = a.publisher_id WHERE " + where + " ORDER BY a.updated_at DESC LIMIT ? OFFSET ?"
    ).bind(...params, limit, offset).all();
    return json({ count: Number(countRow?.count || 0), hits: rows.results.map((row) => ({ asset: publicAsset(row, url.origin) })) });
  }
  if (apiPath.startsWith("/releases/")) {
    const parts = apiPath.split("/").filter(Boolean);
    const assetSlug = slug(parts[parts.length - 1]);
    const rows = await env.DB.prepare(
      "SELECT r.version, r.changes AS changes_bbcode, r.compat_min AS min_godot_version, r.compat_max AS max_godot_version, r.download_key, r.sha256, r.stable FROM releases r JOIN assets a ON a.id = r.asset_id WHERE a.slug = ? AND a.status = 'published' ORDER BY r.created_at DESC"
    ).bind(assetSlug).all();
    return json(rows.results.map((release) => ({
      version: release.version,
      changes_bbcode: release.changes_bbcode || "",
      min_godot_version: release.min_godot_version || null,
      max_godot_version: release.max_godot_version || null,
      stable: Boolean(release.stable),
      download_url: url.origin + "/api/v1/downloads/" + encodeURIComponent(release.download_key),
      sha256: release.sha256 || "",
    })));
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
    if (!env.PACKAGES) return json({ error: "Package delivery is not enabled yet. R2 storage must be activated for this account." }, 503);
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
