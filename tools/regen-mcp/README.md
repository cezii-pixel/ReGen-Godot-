# ReGen MCP Bridge (Cloudflare Worker)

Initial remote MCP endpoint for ReGen Engine.

## Deployed endpoint

- MCP URL: `https://regen-engine-mcp.regen-engine.workers.dev/mcp`
- Health URL: `https://regen-engine-mcp.regen-engine.workers.dev/health`
- Cloudflare Worker: `regen-engine-mcp`
- Transport: stateless JSON-RPC over HTTP POST
- Current mode: read-only metadata and project planning

## Tools

- `regen_engine_info`
- `regen_capabilities`
- `regen_project_blueprint`

## Safety and current limitations

This first deployment does not have access to a user's filesystem, does not execute shell commands, and does not create or modify game files. Actual local editor control requires a separate authenticated ReGen Local Bridge, workspace-scoped permissions, and approval gates before file writes/builds.

Do not advertise local project creation, game execution, debugging, asset import, or APK building as available until that bridge is implemented and tested.

## Protocol

Implements stateless MCP JSON-RPC methods for initialization, tool discovery, and tool calls over HTTP POST. A GitHub Actions smoke test checks health, initialization, tool discovery, and blueprint generation on every relevant push.

## Deployment

Worker script name: `regen-engine-mcp`
Source: `worker.js`
