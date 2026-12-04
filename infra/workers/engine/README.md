# ReGen Engine Portal

Production portal: https://engine.regen-engine.workers.dev/

## Runtime

- Worker entry: `infra/workers/engine/worker.js`
- Cloudflare Worker name: `engine`
- D1 binding: `DB`, database `regen-store`
- Wrangler entry: `tools/regen-download-portal/worker.js` re-exports the canonical Worker implementation.
- Wrangler config: `tools/regen-download-portal/wrangler.toml`

Keep the D1 binding and the `keep_vars = true` setting when deploying the Wrangler entry so dashboard-managed Worker variables are retained.

## Public endpoints

- `GET /healthz`: portal health and feature flags.
- `GET /api/releases`: reads the latest public GitHub Releases for `cezii-pixel/ReGen-Godot-`, including published asset names, direct download URLs, sizes and GitHub download counts.
- `GET /api/traffic?days=30`: returns aggregate page views for a bounded period of 1–90 days.

The portal only renders a package download link when GitHub provides a real release asset. It does not generate placeholder installers.

## Release countdown

Set the non-secret Worker variable `RELEASE_AT` to an ISO-8601 timestamp with timezone, for example `2027-03-20T10:00:00+07:00`, after the release date is approved. When the variable is missing or invalid, the portal displays “Not scheduled” and does not show a countdown.

The timestamp is a display schedule only. Publishing still requires an actual GitHub Release and uploaded build assets.

## Privacy-aware traffic metric

Apply migration `tools/regen-store/migrations/0005_portal_traffic.sql` to the shared D1 database.

The portal increments one daily counter for each successful homepage GET. It does not store IP addresses, cookies, device identifiers, account identifiers or unique-visitor profiles. The metric is page views, not unique visitors, and can include bots and refreshes.

## Website Ziyu

The embedded portal assistant sends only Q&A requests to `https://api.regen-engine.workers.dev/ziyu/chat`. Its server-side prompt restricts it to ReGen Engine, releases/downloads, Community, and API documentation. The portal assistant has no repository, shell, file, deployment, or write tools. This is separate from the authenticated full ReGen Agent/MCP workflow.

## Deploy

From this directory:

```sh
npx wrangler deploy
```

Before deployment, verify the Wrangler D1 binding points at the existing `regen-store` database and preserve `RELEASE_AT` or other dashboard-managed Worker variables. After deployment, verify `/healthz`, `/api/releases`, and `/api/traffic?days=30`.
