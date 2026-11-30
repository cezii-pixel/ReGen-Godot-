# ReGen MCP Bridge

Cloudflare Worker endpoint for ReGen Engine. The remote service is currently a public, read-only planning bridge.

## ChatGPT connection settings

Use these exact values when adding the custom MCP server:

- Name: `ReGen Engine`
- Server URL: `https://regen-engine-mcp.regen-engine.workers.dev/mcp`
- Authentication: **No authentication**
- Do not select OAuth and do not enter OAuth client credentials. This Worker does not implement OAuth.
- If the UI insists on OAuth discovery, switch Authentication to **No authentication** before saving.

## Endpoint

- MCP URL: https://regen-engine-mcp.regen-engine.workers.dev/mcp
- Health URL: https://regen-engine-mcp.regen-engine.workers.dev/health
- Worker: `regen-engine-mcp`
- Transport: stateless MCP Streamable HTTP over JSON-RPC POST
- Protocol versions: `2025-11-25`, `2025-06-18`, and `2025-03-26`
- Current bridge version: `0.2.0`

## Tools

- `regen_engine_info`: repository and engine identity
- `regen_capabilities`: implemented and unavailable bridge capabilities
- `regen_project_blueprint`: text-only project plan

Each tool explicitly declares the `noauth` security scheme. No OAuth authorization server, client ID, client secret, or token endpoint is configured.

## Security and scope

The Worker has no filesystem, shell, local editor, asset storage, or APK build access. It does not create or modify project files. It validates browser Origin headers, requires the Streamable HTTP Accept headers, negotiates supported protocol versions, and returns JSON-RPC errors for invalid requests.

The endpoint is public and intentionally limited to non-destructive metadata and planning. Before adding project writes, editor control, imports, or builds, implement a separate authenticated ReGen Local Bridge with:
- explicit device pairing and revocable credentials;
- workspace allowlists and path traversal protection;
- explicit approval before every file write or build;
- audit logs and bounded command capabilities.

Do not describe local file creation, editor control, debugging, asset import, or APK builds as available until that component is implemented and independently tested.

## Deployment and validation

Source: `worker.js`
Cloudflare account subdomain: `regen-engine`
GitHub Actions workflow: `.github/workflows/regen-mcp-smoke.yml`

The workflow validates public endpoint health, MCP initialization, tool discovery, blueprint execution, HTTP method handling, and Origin rejection. A successful Cloudflare API upload alone does not prove that the public hostname is reachable; the smoke test must pass before the endpoint is considered ready for client installation.
