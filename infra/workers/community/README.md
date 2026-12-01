# ReGen Community

Production worker name: `unity`
Public URL: `https://unity.regen-engine.workers.dev`

## Features

- Community spaces: Announcements, Game Showcase, Help & Support, Tutorials, Assets & Plugins, and Ideas & Feedback.
- Browse discussions by category.
- Publish a discussion with a display name, title and body.
- Per-IP posting cap: three new discussions per UTC day.
- Ziyu chat assistant, using the same public scope as ReGen API: chat and code assistance for HTML, CSS, Java and Next.js.
- Shared ReGen bird mark and links to Engine, Store and API.

## Runtime

Cloudflare Workers + D1 + Workers AI. The worker shares the existing `regen-store` D1 database and uses the `@cf/openai/gpt-oss-120b` Workers AI model. Ziyu has a per-IP rate limiter.

## Routes

- `GET /healthz`
- `GET /api/topics`
- `GET /api/posts?topic=showcase`
- `POST /api/posts`
- `POST /ziyu/chat`

Posts are plain text and are rendered using DOM text nodes, not HTML injection. New accounts and private messaging are not implemented in this first public community release.
