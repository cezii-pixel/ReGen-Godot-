# ReGen MCP Bridge

Cloudflare-hosted MCP endpoint with an authenticated, paired ReGen device agent. The remote relay exposes only workspace-scoped text-file operations. It does not expose a shell.

## ChatGPT MCP connection

- Name: `ReGen Engine`
- URL: `https://regen-engine-mcp.regen-engine.workers.dev/mcp`
- Authentication: **No authentication**
- Do not configure OAuth. Device pairing is performed by a one-time code and an MCP session.

## Available MCP tools

- `regen_engine_info`: repository and engine metadata.
- `regen_capabilities`: implemented and unavailable features.
- `regen_project_blueprint`: text-only project plan.
- `regen_pair_device`: pair the current MCP session with a local agent.
- `regen_device_workspace`: inspect the paired project root.
- `regen_device_list`: list a directory in the project.
- `regen_device_read`: read UTF-8 text files up to 1 MiB.
- `regen_device_write`: queue a text-file write up to 512 KiB.
- `regen_device_job_status`: retrieve the result of an operation.
- `regen_unpair_device`: revoke the device pairing for the current MCP session.

## Run the agent on Android / Termux

Requirements: Node.js 20 or newer and a local project folder. The agent is a standalone file, so a full Godot repository clone is not required.

In Termux, check `node -v` first. Then run:

```sh
mkdir -p "$HOME/ReGenProjects/MyGame"
curl -fL "https://raw.githubusercontent.com/cezii-pixel/ReGen-Godot-/feature/local-bridge-v1/tools/regen-mcp/agent.mjs" -o "$HOME/regen-agent.mjs"
REGEN_WORKSPACE_ROOT="$HOME/ReGenProjects/MyGame" REGEN_DEVICE_LABEL="Android Termux" node "$HOME/regen-agent.mjs"
```

Replace the example project folder with the actual folder you want ReGen MCP to access. If `curl` is not installed, install it with `pkg install curl`. The agent prints a one-time 24-character pairing code. Keep Termux running and enter that code with the `regen_pair_device` MCP tool in the same ChatGPT MCP session. After pairing, use the workspace/list/read tools.

The agent polls the relay over outbound HTTPS, so the device does not need a public IP address, inbound port forwarding, or a domain of its own. It stores its local device credential in `~/.regen-agent/device.json` with restrictive file permissions. Keep that file private. If pairing has been revoked, remove that file and restart the agent to create a new pairing.

## Write approval

A call to `regen_device_write` only queues a request. The local agent prints the destination path, byte count, and SHA-256 digest in the device terminal. It writes only after the person at that terminal types the exact word `APPLY`. Without an interactive terminal, writes are rejected. The result can then be retrieved with `regen_device_job_status`.

## Security boundaries

- One-time pairing code has 96 bits of random entropy and expires after 10 minutes.
- The Cloudflare Durable Object stores a hash of the device token, not the token itself.
- Pairing is bound to the MCP session that performed it.
- The agent is restricted to the configured project root and rejects traversal paths and symlinks.
- Reads are limited to UTF-8 text files up to 1 MiB.
- Writes are limited to UTF-8 text up to 512 KiB and require local terminal confirmation.
- No arbitrary shell commands, editor automation, asset import, game execution, or local APK builds are exposed.
- Unpairing revokes the device credential server-side.

Do not expose a local bridge port to the public internet. Do not run the agent with elevated privileges.

## Source and deployment

- Worker: `worker.js`
- Durable Object relay: `relay-do.js`
- Device agent: `agent.mjs`
- Worker configuration: `wrangler.toml`
- Local relay tests: `test/relay-do.test.mjs`
- CI smoke test: `.github/workflows/regen-mcp-smoke.yml`

The relay uses a SQLite-backed Durable Object migration named `v1`. The GitHub relay test workflow validates syntax, one-time pairing, device authentication, path restrictions, queue delivery, and MCP session isolation. The live smoke workflow also exercises a complete synthetic pairing and job roundtrip. A passing unit test alone does not prove the live Worker deployment is correct; the live smoke test must pass.
