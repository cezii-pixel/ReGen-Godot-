# ReGen Infrastructure

This document records the canonical service layout for the ReGen ecosystem.

## Canonical workers.dev addresses

The Cloudflare account workers.dev subdomain is `regen-engine`. Cloudflare Workers URLs use the form `<worker-name>.<account-subdomain>.workers.dev`; therefore the account subdomain alone does not provide a bare `regen-engine.workers.dev` hostname.

| Service | Canonical URL | Worker | Purpose |
| --- | --- | --- | --- |
| Engine home and downloads | https://engine.regen-engine.workers.dev | `engine` | Official landing page and verified engine release entry point |
| Asset Store | https://store.regen-engine.workers.dev | `store` | Catalog UI and Store read API |
| Public API gateway | https://api.regen-engine.workers.dev | `api` | Stable API-only hostname, forwarding to Store API v1 |
| Service status | https://status.regen-engine.workers.dev | `status` | Live health checks for Engine, Store and API |
| MCP relay | https://regen-engine-mcp.regen-engine.workers.dev | `regen-engine-mcp` | Existing MCP relay; keep its Durable Object binding intact |

## Worker source

Cloudflare Worker source is versioned in this repository:

- `infra/workers/engine/worker.js`
- `infra/workers/api/worker.js`
- `infra/workers/status/worker.js`
- `tools/regen-store/src/index.js`

## API routes

The API gateway forwards requests to the Store worker:

- `GET /` - API service metadata
- `GET /healthz` - gateway health metadata
- `GET /tags` - tags
- `GET /licenses` - published license types
- `GET /search/query?query=...` - catalog search
- `GET /assets/{slug}` - asset metadata
- `GET /releases/{slug}` - asset releases
- `GET /downloads/{key}` - package delivery (requires the Store R2 binding)

The Store API remains available under `https://store.regen-engine.workers.dev/api/v1/` for compatibility. New integrations should use `https://api.regen-engine.workers.dev`.

## Data and publishing

- D1 database: `regen-store`
- D1 database ID: stored in Cloudflare bindings, not in application documentation
- Store catalog reads use the D1 binding named `DB`.
- Package delivery requires the R2 bucket binding named `PACKAGES`. Until R2 is enabled and bound, download requests intentionally return HTTP 503.
- No public write/upload endpoint is enabled. Do not add anonymous publishing or moderation actions.
- The engine home page links to GitHub Releases. It must not advertise an installer until a real, tested release asset exists.

## Naming conventions for future services

Use the same account namespace for future services:

- `docs.regen-engine.workers.dev` - documentation portal
- `community.regen-engine.workers.dev` - community portal
- `mcp.regen-engine.workers.dev` - future short MCP alias, only after a safe migration of the existing relay and its Durable Object binding

Do not create empty placeholder services just to reserve names. Deploy each service when it has a working purpose and health check.

## Custom domain migration

If ReGen later owns a domain such as `regen-engine.dev`, attach it as a Cloudflare zone and map:

- `regen-engine.dev` to the engine home/download portal
- `store.regen-engine.dev` to Store
- `api.regen-engine.dev` to the API gateway
- `community.regen-engine.dev` to Community
- `docs.regen-engine.dev` to Documentation
- `status.regen-engine.dev` to the status page

The workers.dev addresses should remain available as service fallbacks during migration.
