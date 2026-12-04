# ReGen Public API

Base URL: `https://api.regen-engine.workers.dev`

## Free developer keys

Create a key from the API website's **Developer access** section, or:

```http
POST /v1/keys
Content-Type: application/json

{"label":"My game agent"}
```

The response includes the raw `rg_live_` key exactly once. Store it in a secret manager or environment variable. Never commit it to source control or expose it in browser code. Use `GET /v1/keys/status` with the same bearer key to view its prefix, plan, daily usage, remaining quota, and last-use metadata; the full key is never returned by the status endpoint.

- Free allowance: owner-configurable at 10, 20, 30, 50, or 100 Ziyu requests per key per UTC day.
- Key issuance: at most two keys per client IP per day.
- Each key is revocable with `POST /v1/keys/revoke`.
- Only `regen-ziyu-free` is available to public keys.
- Ziyu's public API scope is chat and code assistance for HTML, CSS, Java and Next.js. It cannot inspect local files, run commands, deploy, access GitHub, or operate ReGen Engine.
- Limits protect a shared free service and may be adjusted to preserve availability.

## Chat completions

OpenAI-compatible request:

```http
POST /v1/chat/completions
Authorization: Bearer rg_live_YOUR_KEY
Content-Type: application/json

{
  "model": "regen-ziyu-free",
  "messages": [
    {"role": "user", "content": "Create a responsive Next.js landing page."}
  ]
}
```

The response follows the Chat Completions envelope and includes a `quota` object with `daily_limit`, `daily_used`, and `daily_remaining`.

List the supported model:

```http
GET /v1/models
```

## Public MCP server

Endpoint: `https://api.regen-engine.workers.dev/mcp`

Use Streamable HTTP JSON-RPC over POST. Configure your MCP client with an Authorization bearer header containing your ReGen API key.

Tools:
- `regen_store_search`: search public Store assets, plugins and templates.
- `regen_store_get_asset`: read public package metadata by slug.
- `ziyu_chat`: use Ziyu within the public API's supported coding scope.

The public API MCP is separate from the full ReGen Engine MCP bridge. The full bridge requires a paired local agent and provides project workspace, Godot testing and build operations.

## Store proxy routes

- `GET /tags`
- `GET /licenses`
- `GET /search/query?query=shader&page=1&type=plugin`
- `GET /assets/{slug}`
- `GET /releases/{slug}`
- `GET /downloads/{key}` (package delivery depends on configured R2 objects)

## Security

API keys are random, stored as SHA-256 hashes, shown only once, and can be revoked. Do not place keys in public client-side JavaScript. For browser applications, call your own backend and keep the key server-side.
