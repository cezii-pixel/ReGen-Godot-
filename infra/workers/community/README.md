# ReGen Community

The official ReGen creator community, served by the existing Cloudflare Worker.

## Production service

- Worker name: `unity`
- Public URL: `https://unity.regen-engine.workers.dev`
- D1 database: `regen-store` (`f8dc3cdd-18ea-4a80-881e-7337ef4a7339`)
- Bindings: `DB` (D1), `AI` (Workers AI), `ZIYU_RATE_LIMIT` (20 requests per minute per IP)
- Ziyu model: `@cf/openai/gpt-oss-120b`. Community, API web chat, developer API, and API MCP use the same full Ziyu system prompt.

This Worker intentionally reuses the existing `community_topics` and `community_posts` tables. The migration in `schema.sql` adds comments, likes, and reports without replacing the existing topic list or deleting published community content.

## Community features

- Browse six seeded community spaces: Announcements, Game Showcase, Help & Support, Tutorials, Assets & Plugins, and Ideas & Feedback.
- Search discussions in the loaded feed and open a discussion detail view.
- Publish text discussions with a display name, title, and body. Posting is limited to three new posts per IP per UTC day.
- Read and publish replies. Reply posting is limited to 20 per IP per UTC day.
- Toggle a like on each discussion.
- Report a discussion for moderator review.
- Use Ziyu for game-system planning, software architecture, coding, debugging, ReGen API help, and learning. The assistant uses the same Workers AI model and full system prompt as the ReGen API site, developer API, and API MCP; it does not have access to a visitor's local files or paired editor unless that visitor separately connects the Engine MCP and pairs a local agent.

## Routes

- `GET /healthz`
- `GET /api/topics`
- `GET /api/posts?topic=showcase`
- `POST /api/posts`
- `GET /api/posts/:slug`
- `POST /api/posts/:slug/comments`
- `POST /api/posts/:slug/like`
- `POST /api/posts/:slug/report`
- `POST /ziyu/chat`

## D1 schema

Apply `schema.sql` to the existing `regen-store` database. It is an additive migration; do not create a second community database or drop the existing community tables.

## MCP connections

- Public API MCP: `https://api.regen-engine.workers.dev/mcp`. Requires a ReGen developer API key.
- Full Engine MCP: `https://regen-engine-mcp.regen-engine.workers.dev/mcp`. Requires the local ReGen Agent and one-time pairing before workspace access. Writes, imports, builds, and publishing require local confirmation.

The Community Ziyu widget does not claim direct Engine MCP access; it can explain how to connect it and help design/implement code, while actual local project operations go through a paired Engine MCP session.

## Current boundaries

This first public community version focuses on text discussions. Image/file attachments, member accounts, private messaging, threaded replies deeper than one level, and a moderator dashboard are not implemented. Reports are stored for future moderator review; they do not automatically hide content.
