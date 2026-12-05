# ReGen Community

Official creator network for ReGen Engine.

## Production

- Worker: `unity`
- URL: `https://unity.regen-engine.workers.dev`
- D1: existing `regen-store` database
- Bindings: `DB`, `AI`, `ZIYU_RATE_LIMIT`, and (when configured) `BROWSER`
- Ziyu model: `@cf/openai/gpt-oss-120b`

The Community Worker reuses `community_topics` and `community_posts`. The social schema is additive and retains the original six topics and existing welcome post.

## Member features

- Register and sign in using a username and password.
- PBKDF2-SHA-256 password hashes, 30-day hashed server sessions, Secure HttpOnly SameSite cookies, and authentication rate limits.
- Member profiles, public verified badge, bio, follow/unfollow and block/unblock.
- Create posts, like posts, nested comment replies and comment reactions.
- Public room chat with replies and reactions.
- Private direct-message threads, message replies and reactions. Only the two participants can read a thread.
- Notifications for follows, replies, reactions and new messages.

## Moderation

- Roles: member, moderator, admin.
- The first account can claim the initial owner role through a one-time setup code. The code hash is stored in D1 and is removed after use.
- Admins can grant/revoke verification, change roles and suspend/restore members.
- Moderators can review reports, reply to reports, set status and record a resolution. Reporters receive a notification and can review moderator replies under My reports.
- Moderation changes are written to `community_moderation_events`.
- Members cannot grant themselves verified status or elevate their role.

## Media status

Media metadata and post-media tables are prepared, but upload is **not active**. Cloudflare R2 is not enabled on the account yet. `POST /api/media` therefore returns HTTP 503 until R2 is enabled, a bucket is created, the Worker is bound to it, and the upload handler is deployed. No file upload is claimed as working.

## Ziyu browser tools

Community Ziyu has public `web_search` and `web_open` tool definitions and uses the shared ReGen Ziyu system prompt. Browser access is restricted to public HTTP/HTTPS pages. It does not accept users' passwords, raw cookie strings, or session tokens. Authenticated browser sessions and external write actions are not enabled in this release; a future release should use per-user isolated browser sessions where a user signs in manually and explicitly confirms actions.

## Routes

- `GET /healthz`, `GET /api/me`
- `POST /api/auth/register`, `POST /api/auth/login`, `POST /api/auth/logout`
- `GET /api/topics`, `GET /api/posts`, `POST /api/posts`, `GET /api/posts/:slug`
- `POST /api/posts/:slug/comments`, `POST /api/posts/:slug/like`
- `POST /api/comments/:id/react`
- `GET /api/users/:username`, `POST /api/users/:username/follow`, `POST /api/users/:username/block`
- `GET /api/community/chat`, `POST /api/community/chat`, `POST /api/community/chat/:id/react`
- `GET /api/messages`, `GET /api/messages/:username`, `POST /api/messages/:username`, `POST /api/messages/:id/react`
- `POST /api/report`, `GET /api/my-reports`, `GET /api/notifications`, `POST /api/notifications/read`
- `PATCH /api/profile`, `GET /api/admin/summary`, `GET /api/admin/reports`, `PATCH /api/admin/reports/:id`
- `GET /api/admin/users`, `PATCH /api/admin/users/:id`, `GET /api/admin/audit`
- `POST /api/ziyu/chat`
- `POST /api/media` (503 until R2 is enabled)

## Development and deployment

The Worker source is `infra/workers/community/worker.js`. Apply `schema.sql` only to an empty D1 database; existing production data should be migrated incrementally, not dropped or recreated.
