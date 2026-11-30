# ReGen service hostnames

All services use the Cloudflare Workers subdomain namespace `regen-engine`.

## Canonical service map

| Service | Public hostname | Worker script | Responsibility |
|---|---|---|---|
| Engine downloads and product home | https://engine.regen-engine.workers.dev | `engine` | Official entry point for editor downloads and release information |
| Asset Store | https://store.regen-engine.workers.dev | `store` | Storefront and asset catalog UI |
| Public API | https://api.regen-engine.workers.dev/api/v1/ | `api` | Catalog API for the Store and ReGen Editor |
| MCP bridge | https://regen-engine-mcp.regen-engine.workers.dev/mcp | `regen-engine-mcp` | Existing agent bridge, retained for compatibility |
| Legacy Store endpoint | https://regen-store-api.regen-engine.workers.dev | `regen-store-api` | Compatibility endpoint retained during migration |

## Reserved names

- `community.regen-engine.workers.dev`: future community surface. Deploy only when identity, moderation and community features are ready.
- `docs.regen-engine.workers.dev`: future documentation portal. Source documentation remains in this repository until then.
- `status.regen-engine.workers.dev`: future public service status page.

## Workers.dev limitation

The account Workers.dev subdomain is `regen-engine`. Worker URLs follow `<worker-script-name>.regen-engine.workers.dev`. The bare hostname `regen-engine.workers.dev` is the namespace root, not a deployable root Worker route. Therefore the official engine download home is `engine.regen-engine.workers.dev`. A branded apex/root hostname such as `regen-engine.dev` requires a separately owned custom domain and DNS configuration.

## Release policy

The download portal links to GitHub Releases. It must not advertise an installer until a verified build has been published as a release asset. GitHub Actions artifacts are CI outputs, not stable public release downloads. At setup time, the repository has no published GitHub Releases, so the portal explicitly reports that no public installer is available yet.

## Store and API

The Store and API are separate Worker scripts with the same D1 catalog binding. The API hostname returns a JSON service descriptor at `/` and serves the versioned catalog under `/api/v1/`. Package delivery remains unavailable until Cloudflare R2 is enabled, bound as `PACKAGES`, and verified with an end-to-end package upload/download test.
