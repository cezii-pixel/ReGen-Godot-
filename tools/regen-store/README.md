# ReGen Store API

A first-party catalog API for ReGen-curated Godot/ReGen packages. It is designed for Cloudflare Workers, D1, and R2 and implements the read endpoints expected by the current ReGen editor Asset Store client.

## What is implemented

- API health endpoint at `/api/v1/`.
- Featured category/tag list at `/api/v1/tags/?featured_only=true`.
- License list at `/api/v1/licenses/`.
- Search with pagination, text, tag, asset/template type, and license filters.
- Asset details and release metadata at `/api/v1/assets/{publisher}/{slug}/`.
- ZIP package delivery from a private-by-default R2 bucket binding.
- CORS for editor clients.

## Deploy

1. Create a Cloudflare D1 database named `regen-store` and an R2 bucket named `regen-store-packages`.
2. Put the generated D1 database ID in `wrangler.toml`.
3. Run `npx wrangler d1 execute regen-store --file=./migrations/0001_init.sql`.
4. Run `npx wrangler deploy`.
5. Verify `https://<worker-name>.<account>.workers.dev/api/v1/` returns the ReGen Store API health document.
6. Only after deployment and smoke tests, add that exact API URL to ReGen Editor Settings under `asset_store/available_urls`.

## Package publishing

The initial commit intentionally exposes read-only public endpoints. Do not publish arbitrary ZIPs or enable public write endpoints. Package ingestion must be added behind authenticated moderation, archive inspection, checksum verification, license review, and a signed release manifest before accepting third-party uploads.

## Compatibility

This service is a separate ReGen-curated provider. The official Godot Community catalog remains a distinct source, preserving original publisher and license attribution. The API does not proxy or mirror Godot assets.
