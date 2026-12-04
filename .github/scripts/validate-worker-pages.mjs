import { readFile } from "node:fs/promises";
import { resolve } from "node:path";

const workerFiles = [
  {
    path: "infra/workers/owner/worker.js",
    url: "https://owner.regen-engine.workers.dev/",
    env: {},
  },
  {
    path: "infra/workers/community/worker.js",
    url: "https://unity.regen-engine.workers.dev/",
    env: {
      DB: {
        prepare() {
          return {
            bind() {
              return {
                async run() {
                  return { success: true, meta: { changes: 1 } };
                },
              };
            },
          };
        },
      },
    },
  },
];

let errors = 0;

for (const item of workerFiles) {
  const source = await readFile(resolve(process.cwd(), item.path), "utf8");

  try {
    new Function(source);
  } catch (error) {
    errors += 1;
    console.error("[worker syntax] " + item.path + ": " + error.message);
    continue;
  }

  try {
    const encoded = Buffer.from(source).toString("base64");
    const moduleUrl = "data:text/javascript;base64," + encoded;
    const workerModule = await import(moduleUrl);
    if (!workerModule.default || typeof workerModule.default.fetch !== "function") {
      throw new Error("Worker does not export a fetch handler.");
    }

    const response = await workerModule.default.fetch(
      new Request(item.url, { method: "GET" }),
      item.env,
    );
    if (!response || !response.ok) {
      throw new Error("Worker homepage returned HTTP " + (response?.status ?? "unknown"));
    }

    const html = await response.text();
    const scripts = [...html.matchAll(/<script\\b[^>]*>([\\s\\S]*?)<\\/script>/gi)];
    if (!scripts.length) {
      throw new Error("Homepage contains no inline JavaScript block.");
    }

    for (let index = 0; index < scripts.length; index += 1) {
      const code = scripts[index][1].trim();
      if (code) new Function(code);
    }

    console.log("[page syntax] " + item.path + ": " + scripts.length + " script block(s) passed.");
  } catch (error) {
    errors += 1;
    console.error("[page validation] " + item.path + ": " + error.stack);
  }
}

if (errors > 0) {
  console.error("Worker page validation failed in " + errors + " file(s).");
  process.exit(1);
}

console.log("All ReGen Worker backends and rendered page scripts passed.");
