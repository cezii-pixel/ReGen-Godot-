# ReGen Owner Control Panel

Production URL: https://owner.regen-engine.workers.dev/

This private Worker manages the ReGen Engine, API, Community, and upload settings stored in the shared `regen-store` D1 database.

## Required bindings and secrets

- D1 binding: `DB` -> database `regen-store`.
- Worker Secrets (required for login): `OWNER_EMAIL` and `OWNER_CODE`.
- Never place owner credentials in this repository, browser JavaScript, plain Worker variables, or D1 configuration rows.

Set the two required secrets in Cloudflare Dashboard:

1. Open **Workers & Pages** and select the `owner` Worker.
2. Open **Settings -> Variables and Secrets**.
3. Add `OWNER_EMAIL` and `OWNER_CODE` as **Secret** values.
4. Save and deploy the Worker.

The Worker intentionally fails closed until both secrets exist. The login flow uses hashed server-side session records, CSRF protection, a Secure HttpOnly session cookie, expiry, login throttling, and an audit log.

## Managed areas

- Engine: maintenance mode, announcement, download availability, stable/beta release channel.
- API: maintenance mode, public key issuance, and the free daily quota (10, 20, 30, 50, or 100).
- Community: maintenance mode, signup, posting, and media-upload controls.
- Uploads: maintenance mode, maximum size, content-type allowlist, and file-library metadata.

Settings are persisted in D1 and are consumed by the corresponding production Workers.

## File storage status

Cloudflare R2 is not enabled for this account yet. The Owner UI can manage upload policy and file metadata, but actual object upload/delete requires an R2 bucket and a `MEDIA` R2 binding. Community media upload is not active until its R2 binding and upload handler are configured. Do not advertise file uploads as available before that work is completed.

## Deploy

The canonical entrypoint is `worker.js`. Keep the D1 binding and `keep_vars = true` when deploying so dashboard-managed configuration is retained. Do not add credentials to `wrangler.toml`.
