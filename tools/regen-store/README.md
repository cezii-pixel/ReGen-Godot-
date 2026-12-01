# ReGen Store API

A first-party creator store for ReGen-curated plugins, project templates and game assets, backed by a catalog API for the ReGen editor. It is designed for Cloudflare Workers, D1, and R2 and implements the read endpoints expected by the current ReGen editor Asset Store client.

## What is implemented

- API health endpoint at `/api/v1/`.
- Featured category/tag list at `/api/v1/tags/?featured_only=true`.
- License list at `/api/v1/licenses/`.
- Search with pagination, text, tag, package kind (plugin, asset, template), category, and license filters.
- A creator-facing Store website with separate package-type navigation and production categories: 3D, 2D, Animation, Audio, Characters, Environments, Materials, Shaders, VFX, UI, AI, Tools, Gameplay, Physics, Networking, Terrain, Vegetation, Fonts, Editor Tools, Importers, Navigation, Multiplayer, Procedural Generation, Particles, Lighting and World Building.
- Asset details and release metadata at `/api/v1/assets/{publisher}/{slug}/`.
- ZIP package delivery from a private-by-default R2 bucket binding.
- CORS for editor clients.

## Deployment status

- Website: https://regen-store-api.regen-engine.workers.dev/
- API base: https://regen-store-api.regen-engine.workers.dev/api/v1/
- Cloudflare Worker `regen-store-api` is deployed and bound to the `regen-store` D1 database in APAC.
- The D1 schema and initial ReGen Team publisher/category records are installed.
- R2 package storage is not yet active on this Cloudflare account. Package downloads return HTTP 503 until R2 is enabled and the `PACKAGES` binding is attached.

## Deploy / maintain

1. Enable R2 in the Cloudflare Dashboard for the connected account and create a bucket named `regen-store-packages`.
2. Add the `PACKAGES` R2 binding to the Worker and `wrangler.toml`.
3. Run `npx wrangler deploy` when changing the Worker source.
4. Verify `/api/v1/` returns the ReGen Store API health document.
5. Add the API base URL to ReGen Editor Settings under `asset_store/available_urls` if it is not already present. The ReGen Editor default provider list now includes this URL and the official Godot Community Store.

## Package publishing

The initial commit intentionally exposes read-only public endpoints. Do not publish arbitrary ZIPs or enable public write endpoints. Package ingestion must be added behind authenticated moderation, archive inspection, checksum verification, license review, and a signed release manifest before accepting third-party uploads.

## Compatibility

This service is a separate ReGen-curated provider. The official Godot Community catalog remains a distinct source, preserving original publisher and license attribution. The API does not proxy or mirror Godot assets.
