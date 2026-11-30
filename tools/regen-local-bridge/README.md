# ReGen Local Bridge

A first-stage local companion for ReGen Engine. Version 0.1.0 provides workspace-scoped text-file access over a loopback-only HTTP API.

## Current scope

Implemented:
- Read workspace metadata and list one directory at a time.
- Read UTF-8 text files up to 1 MiB.
- Write text content up to 1 MiB only with a one-time approval ticket.
- Bind the server to 127.0.0.1 only.
- Require a bearer access token for API routes.
- Require a separate local approval key and terminal confirmation before a write ticket is issued.
- Provide a local CLI that submits the exact approved file bytes after confirmation and reports the verified write result.
- Bind each ticket to one exact relative path and SHA-256 content hash; tickets expire after 120 seconds and are single-use.
- Reject traversal segments, absolute paths, symlinks, binary reads, and paths outside the configured workspace.

Not implemented:
- ChatGPT-to-device relay or automatic Cloudflare tunnel pairing.
- ReGen Editor automation, game execution/debugging, asset import, or Android APK builds.
- Arbitrary shell or command execution. There is intentionally no shell endpoint.

## Requirements

- Node.js 20 or newer.
- A local ReGen project directory.
- Do not run the bridge with elevated/root privileges.

## Run

From this directory:

    export REGEN_WORKSPACE_ROOT="$HOME/ReGenProjects/MyGame"
    export REGEN_BRIDGE_TOKEN="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))')"
    export REGEN_LOCAL_APPROVAL_KEY="$(node -e 'process.stdout.write(require("node:crypto").randomBytes(32).toString("hex"))')"
    npm test
    npm start

Keep both credentials private. The server listens on 127.0.0.1:8765 by default. To use another port, set REGEN_BRIDGE_PORT.

## API

All routes except GET /health require Authorization: Bearer $REGEN_BRIDGE_TOKEN.

- GET /health
- GET /v1/workspace
- GET /v1/list?path=scripts
- GET /v1/file?path=scripts/player.gd
- POST /v1/approvals with the separate X-Local-Approval-Key header. This endpoint is intended to be called only by the local approval CLI.
- PUT /v1/file?path=scripts/player.gd with X-ReGen-Approval and the exact approved request body.

## Approve a write locally

The source file is hashed before approval. The terminal shows the destination, byte count, and hash. Type exactly YES to mint a one-time ticket:

    REGEN_BRIDGE_URL="http://127.0.0.1:8765" REGEN_BRIDGE_TOKEN="$REGEN_BRIDGE_TOKEN" REGEN_LOCAL_APPROVAL_KEY="$REGEN_LOCAL_APPROVAL_KEY" node src/cli.mjs approve-write scripts/player.gd ./player.gd

The CLI displays the destination, source file, byte count, and SHA-256, then asks for the exact confirmation word `YES`. It requests a one-time ticket and immediately submits the same bytes. The ticket expires after 120 seconds and is bound to the approved path and content hash. A changed payload or replay is rejected. Parent directories must already exist.

## ChatGPT integration status

This local API is not yet connected to the public Cloudflare MCP endpoint. ChatGPT's hosted MCP service cannot directly reach a device's 127.0.0.1. A separate authenticated outbound relay and device-pairing flow is required before these file operations can be exposed as ChatGPT MCP tools. Do not expose this server directly to the public internet or create a port-forward for it.

The first phase deliberately ships the local security boundary before implementing the remote relay. Editor control, imports, and builds remain disabled until their own allowlists, approvals, and tests exist.
