# ReGen service hostnames

All services use the Cloudflare Workers subdomain namespace `regen-engine`.

## Canonical service map

| Service | Public hostname | Worker script | Responsibility |
|---|---|---|---|
| Engine downloads and product home | https://engine.regen-engine.workers.dev | `engine` | Official entry point for editor downloads and release information |
| Private Owner control panel | https://owner.regen-engine.workers.dev | `owner` | Private operations dashboard for Engine, API, Community, and upload settings |
| Community network | https://unity.regen-engine.workers.dev | `unity` | Member profiles, posts, community rooms, direct messages, and moderation |
| Asset Store | https://store.regen-engine.workers.dev | `store` | Storefront and asset catalog UI |
| Public API | https://api.regen-engine.workers.dev/api/v1/ | `api` | Catalog API for the Store and ReGen Editor |
| MCP bridge | https://regen-engine-mcp.regen-engine.workers.dev/mcp | `regen-engine-mcp` | Remote MCP endpoint for ChatGPT and paired local agents |
| Service status | Not publicly enabled | source: `infra/workers/status/worker.js` | Keep unlinked until a dedicated Worker deployment is configured and verified |
| Legacy Store API | https://regen-store-api.regen-engine.workers.dev | `regen-store-api` | Compatibility only; do not use for new integrations |

## Reserved names

- `community.regen-engine.workers.dev`: reserved alias only. The active Community Worker is `unity.regen-engine.workers.dev`.
- `docs.regen-engine.workers.dev`: future documentation portal. Source documentation remains in this repository until then.
- `status.regen-engine.workers.dev`: reserved only; do not publish links until the status Worker is configured, deployed, and health-checked.

## Workers.dev limitation

The account Workers.dev subdomain is `regen-engine`. Worker URLs follow `<worker-script-name>.regen-engine.workers.dev`. The bare hostname `regen-engine.workers.dev` is the namespace root, not a deployable root Worker route. Therefore the official engine download home is `engine.regen-engine.workers.dev`. A branded apex/root hostname such as `regen-engine.dev` requires a separately owned custom domain and DNS configuration.

## Release policy

The download portal links to GitHub Releases. It must not advertise an installer until a verified build has been published as a release asset. GitHub Actions artifacts are CI outputs, not stable public release downloads. At setup time, the repository has no published GitHub Releases, so the portal explicitly reports that no public installer is available yet.

## Store and API

The Store and API are separate Worker scripts with the same D1 catalog binding. Use `https://store.regen-engine.workers.dev/` for the storefront and `https://api.regen-engine.workers.dev/api/v1/` as the canonical API base for editor integrations. The root API URL is a service descriptor, not the catalog base. The legacy `regen-store-api` hostname is compatibility-only. Package delivery remains unavailable until Cloudflare R2 is enabled, bound as `PACKAGES`, and verified with an end-to-end package upload/download test.

## URL rules

- Use HTTPS for every public endpoint.
- Use the canonical hostnames in this table for all new links, docs, clients, and integrations.
- Keep API paths versioned under `/api/v1/`; do not point clients at a Worker root when they need catalog data.
- Treat CI artifacts as temporary build outputs. Use GitHub Releases for stable public download links.
- Do not link reserved or source-only hostnames as if they were live services.

## Private Owner and media storage

The Owner control panel is served by `owner.regen-engine.workers.dev`. It is an operations surface, not a public sign-up service. Login requires the `OWNER_EMAIL` and `OWNER_CODE` Worker Secrets and the `DB` D1 binding. Never publish those values in this repository.

Community media and Owner object storage are not active until R2 is enabled, the bucket is created, the required `MEDIA` binding is attached, and upload/delete is verified end to end. The existing Community upload endpoint must not be advertised as available before that verification.
