import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const source = await readFile(new URL("./src/index.js", import.meta.url), "utf8");
const moduleUrl = "data:text/javascript;base64," + Buffer.from(source).toString("base64");
const workerModule = await import(moduleUrl);
const worker = workerModule.default;

const samplePlugin = {
  id: 1,
  publisher_id: 1,
  publisher_name: "ReGen Team",
  publisher_slug: "regen-team",
  publisher_verified: 1,
  slug: "mesh-tools",
  name: "Mesh Tools",
  description: "Procedural mesh utilities",
  thumbnail: "",
  license_type: "MIT",
  license_url: "https://opensource.org/license/mit",
  reviews_score: 0,
  source_url: "https://github.com/cezii-pixel/ReGen-Godot-",
  asset_type: "asset",
  item_kind: "plugin",
  category: "AI",
};

function createEnv(row = samplePlugin) {
  const calls = [];
  const env = {
    DB: {
      prepare(sql) {
        let params = [];
        return {
          bind(...values) {
            params = values;
            return this;
          },
          async first() {
            calls.push({ sql, params });
            return { count: 1 };
          },
          async all() {
            calls.push({ sql, params });
            if (sql.includes("SELECT a.*, p.name AS publisher_name")) {
              return { results: [row] };
            }
            if (sql.includes("SELECT category AS slug")) {
              return { results: [{ slug: "AI", display_name: "AI", count: 1 }] };
            }
            return { results: [] };
          },
        };
      },
    },
  };
  return { env, calls };
}

async function request(path, row = samplePlugin) {
  const { env, calls } = createEnv(row);
  const response = await worker.fetch(new Request("https://store.test" + path), env);
  return { response, calls };
}

test("plugin search applies item kind and category filters", async () => {
  const { response, calls } = await request("/api/v1/search/query?query=mesh&kind=plugin&category=AI");
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.count, 1);
  assert.equal(payload.package_delivery_enabled, false);
  assert.equal(payload.hits[0].asset.kind, "plugin");
  assert.equal(payload.hits[0].asset.category, "AI");
  const countQuery = calls.find((call) => call.sql.includes("SELECT COUNT(*)"));
  assert.match(countQuery.sql, /a\.item_kind = 'plugin'/);
  assert.match(countQuery.sql, /lower\(a\.category\) = lower\(\?\)/);
  assert.deepEqual(countQuery.params, ["%mesh%", "%mesh%", "AI"]);
});

test("asset search excludes plugin and template listings", async () => {
  const asset = { ...samplePlugin, item_kind: "asset", category: "3D" };
  const { response, calls } = await request("/api/v1/search/query?query=mesh&kind=asset&category=3D", asset);
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.hits[0].asset.kind, "asset");
  const query = calls.find((call) => call.sql.includes("SELECT COUNT(*)"));
  assert.match(query.sql, /a\.item_kind = 'asset' AND a\.asset_type != 'template'/);
});

test("template search uses the template asset type", async () => {
  const template = { ...samplePlugin, item_kind: "asset", asset_type: "template", category: "Templates" };
  const { response, calls } = await request("/api/v1/search/query?query=mesh&kind=template", template);
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.equal(payload.hits[0].asset.kind, "template");
  const query = calls.find((call) => call.sql.includes("SELECT COUNT(*)"));
  assert.match(query.sql, /a\.asset_type = 'template'/);
});

test("category endpoint returns category counts for the requested kind", async () => {
  const { response, calls } = await request("/api/v1/categories?kind=plugin");
  assert.equal(response.status, 200);
  const payload = await response.json();
  assert.deepEqual(payload, [{ slug: "AI", display_name: "AI", count: 1 }]);
  assert.match(calls[0].sql, /item_kind = 'plugin'/);
});

test("Store category navigation preserves the selected plugin filter", async () => {
  const { response } = await request("/?kind=plugin&category=AI");
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /Plugins/);
  assert.match(html, /\?category=3D&amp;kind=plugin/);
  assert.match(html, /class="asset-kind">Plugin</);
});

test("Store exposes production categories while preserving package kind filters", async () => {
  const { response } = await request("/?kind=plugin&category=AI");
  assert.equal(response.status, 200);
  const html = await response.text();
  for (const category of ["3D", "Animation", "Audio", "Characters", "Environments", "Materials", "Shaders", "VFX", "Gameplay", "Physics", "Networking", "Terrain", "World Building"]) {
    assert.ok(html.includes(">" + category + "</a>"), "missing category link: " + category);
  }
  assert.ok(html.includes('href="/?category=3D&amp;kind=plugin"'));
  assert.ok(html.includes('href="/?kind=asset&amp;category=AI"'));
});

test("Store home page distinguishes plugins, runtime assets and templates", async () => {
  const { response } = await request("/");
  const html = await response.text();
  assert.match(html, /Package type/);
  assert.match(html, /Plugins/);
  assert.match(html, /Assets/);
  assert.match(html, /Project templates/);
  assert.match(html, /editor plugins, production tools, templates and game-ready assets/);
});
