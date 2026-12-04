# ReGen Store Worker

Production Store: https://store.regen-engine.workers.dev/

## Runtime
- Worker: `store`
- Source: `infra/workers/store/worker.js`
- Database: existing Cloudflare D1 database `regen-store`
- Package persistence: D1 `store_package_files` table; R2 is optional, not required for the initial plugin delivery path.

## Catalog
- `/`: Store landing page
- `/explore`: searchable library with package type filters and categories including Agent Skills, Editor Plugins, AI, tools, templates, and game assets
- `/asset/:publisher/:slug`: published package detail
- `GET /api/v1/categories`: category counts
- `GET /api/v1/search/query?query=...&kind=plugin&page=1`: paginated search
- `GET /api/v1/assets/:slug`: package metadata and releases
- `GET /api/v1/releases/:slug`: release list
- `GET /api/v1/downloads/:key`: ZIP package download with SHA-256 response header

## D1 package delivery
Migration: `schema.sql`. Each release stores immutable text files in `store_package_files`. Download builds a UTF-8 ZIP archive in the Worker, verifies SHA-256 against the release record, then returns it. Current limits: 32 files and 160 KiB uncompressed text per package. Binary assets and large media require a separate object-storage path.

## Security
The Worker redirects HTTP to HTTPS, emits CSP, HSTS, X-Frame-Options, nosniff, Referrer-Policy and Permissions-Policy headers, only exposes published metadata, validates download keys, escapes catalog data, and serves only immutable release files. Public catalog CORS is read-only.

## Publishing
Owner-side Ziyu prepares a plugin package draft. An authenticated Owner must inspect the file list and preview, then explicitly approve publication. The Owner path creates the asset, release and package-file rows in D1 and stores the ZIP checksum. Store itself does not expose anonymous write routes.
