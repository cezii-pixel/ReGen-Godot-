# ReGen MCP Bridge

Cloudflare-hosted MCP endpoint with an authenticated, paired ReGen device agent. The relay exposes workspace-scoped text-file operations and a fixed, locally approved Godot CLI and Blender task sets. It does not expose an arbitrary shell or user-supplied Python.

## ChatGPT MCP connection

- Name: `ReGen Engine`
- URL: `https://regen-engine-mcp.regen-engine.workers.dev/mcp`
- Authentication: **No authentication**
- Do not configure OAuth. Device pairing is performed by a one-time code and an MCP session.

## Public API MCP for third-party clients

The API website exposes a separate public MCP server at `https://api.regen-engine.workers.dev/mcp`. It uses a ReGen developer API key in the HTTP Authorization bearer header and exposes public Store search, package metadata lookup, and the limited Ziyu coding assistant. Create a free key from the Developer access section at `https://api.regen-engine.workers.dev/`. The free tier currently allows 30 Ziyu calls per key per UTC day.

This public API MCP is intentionally not the paired engine bridge below. It cannot read or modify local projects, execute Godot, build APK/AAB files, or control the ReGen editor. Use the paired ReGen Engine MCP endpoint for those operations.

## Available MCP tools

- `regen_engine_info`: repository and engine metadata.
- `regen_capabilities`: implemented and unavailable features.
- `regen_project_blueprint`: text-only project plan.
- `regen_pair_device`: pair the current MCP session with a local agent.
- `regen_device_workspace`: inspect the paired project root.
- `regen_device_list`: list a directory in the project.
- `regen_device_project_inspect`: inspect project name, main scene, renderer, autoloads, input actions, file counts and extension inventory.
- `regen_device_search`: search project text and return file paths, line numbers and short excerpts.
- `regen_device_read`: read UTF-8 text files up to 1 MiB.
- `regen_device_write`: queue a text-file write up to 512 KiB.
- `regen_device_apply_patch`: apply a reviewed transaction of up to 40 create/update operations across scripts, scenes, resources and configuration. Existing files are backed up; stale edits, duplicate paths, symlinks and internal directories are rejected.
- `regen_device_create_game_project`: generate a 2D or 3D starter project with a runnable scene, controller, README, and bundled ReGen AI editor dock.
- `regen_device_install_ai_addon`: install or update the ReGen AI dock in an existing project after local confirmation.
- `regen_device_create_project_files`: create a reviewed batch of up to 40 new Godot project files (scenes, scripts, resources, and config), without overwriting existing files.
- `regen_device_publish_github_release`: upload a build from `builds/` to a GitHub Release and publish it after local confirmation.
- `regen_device_blender_task`: use fixed Blender operations for scene setup, model import, animation, rendering, and GLB export.
- `regen_device_build`: build a project with an existing export preset in `debug`, `release`, `apk`, or `aab` mode. It imports resources and validates the project before export; it stops instead of building when preflight fails.
- `regen_device_test_project`: run editor validation followed by a 120-frame headless smoke test, returning structured errors and warnings.
- `regen_device_engine_task`: run a fixed Godot operation (`version`, `import`, `validate`, `smoke_test`, `export_debug`, `export_release`, `export_apk`, `export_aab`) after local terminal confirmation.
- `regen_device_debug_cycle`: run validation followed by a headless smoke test and return parsed Godot errors/warnings. The assistant can then propose an approved patch and rerun the cycle.
- `regen_device_asset_import`: download GLB/GLTF/FBX/OBJ models, animated GLB/GLTF/FBX files, textures, or audio into a project asset folder after host allowlisting and local confirmation.
- `regen_device_job_status`: retrieve the result of an operation.
- `regen_unpair_device`: revoke the device pairing for the current MCP session.

## Run the agent on Android / Termux

Requirements: Node.js 20 or newer and a local project folder. The agent uses a small set of adjacent modules. Install them with the supplied Termux installer; a full Godot repository clone is not required.

In Termux, check `node -v` first. Then run:

```sh
mkdir -p "$HOME/ReGenProjects/MyGame"
curl -fL "https://raw.githubusercontent.com/cezii-pixel/ReGen-Godot-/feature/game-pipeline-v1/tools/regen-mcp/install-termux.sh" -o "$HOME/regen-install.sh"
sh "$HOME/regen-install.sh"
REGEN_WORKSPACE_ROOT="$HOME/ReGenProjects/MyGame" REGEN_DEVICE_LABEL="Android Termux" node "$HOME/.local/share/regen-agent/agent.mjs"
```

Replace the example project folder with the actual folder you want ReGen MCP to access. If `curl` is not installed, install it with `pkg install curl`. The agent prints a one-time 24-character pairing code. Keep Termux running and enter that code with the `regen_pair_device` MCP tool in the same ChatGPT MCP session. After pairing, use workspace/list/inspect/search/read tools to understand an existing project; `regen_device_write` for one file or `regen_device_apply_patch` for a reviewed multi-file update/create transaction; `regen_device_create_project_files` for initial scaffolding; `regen_device_asset_import` for approved model, animation, texture and audio imports; `regen_device_test_project` for validation and smoke testing; `regen_device_build` for guarded desktop or Android builds; and `regen_device_blender_task` for Blender scene setup, model import, turntable animation, preview rendering and GLB export.

The agent polls the relay over outbound HTTPS, so the device does not need a public IP address, inbound port forwarding, or a domain of its own. After registration, the relay returns a pending state to valid device credentials until the MCP client redeems the one-time code; the agent remains running and prints a waiting message instead of treating this expected state as an authentication failure. It stores its local device credential in `~/.regen-agent/device.json` with restrictive file permissions. Keep that file private. If pairing has been revoked or the one-time code expired, remove that file and restart the agent to create a new pairing.


## ReGen AI project agent

New starter projects include a bottom-panel editor addon named **ReGen AI**. Existing projects can install it with `regen_device_install_ai_addon`.

The dock now supports an end-to-end, checkpointed production mode:
- One natural-language game brief starts an eight-stage workflow: playable vertical slice, gameplay/combat systems, world/quests/NPCs, character progression and forms, animation/VFX/audio, UI/save/economy, mobile optimization, then QA and Android export readiness.
- A local GGUF model generates complete Godot scripts, scenes, resources, shaders, procedural geometry, gameplay logic and AnimationPlayer/AnimationTree data in bounded patches.
- The optional Autopilot applies batches, backs up existing files, rolls back a failed file transaction, validates generated Godot resources, feeds parse/load errors into a repair batch, and continues only after the current milestone passes its checks. It is capped at 48 batches per session.
- The dock can search ReGen Store by package kind and category. Store results are fed back into the next AI prompt with publisher, category, license and delivery status.
- Desktop users can select a compatible local `llama-server` executable; Android builds bundle the arm64 llama.cpp server. A GGUF model is still selected and installed separately.

The Store separates **Plugins**, **Assets** and **Project templates**, with categories such as 3D, 2D, Animation, Audio, Characters, Environments, Materials, Shaders, VFX, UI, AI, Tools, Gameplay, Physics, Networking, Terrain, Vegetation, Fonts, Importers, Navigation, Multiplayer, Procedural Generation, Particles, Lighting and World Building.

**Important boundaries:** Store search currently returns catalog metadata only. Package download/install is unavailable until the account's R2 package storage is enabled and populated. If no suitable package exists, ReGen AI can create procedural Godot alternatives where feasible. The local text model does not independently create professional binary GLB/FBX/WAV/PNG files; the paired MCP agent has separate Blender and asset-import tools that require the relevant local software, allowlisted sources and operator confirmation. APK/AAB export also requires a working Godot export runner, Android export templates and release signing configuration for a distributable AAB. Generation completion is not proof of a tested release build.

## Blender 3D and animation tasks

Set `REGEN_BLENDER_BIN` if Blender is not available as `blender` in `PATH`. The Blender task runner uses `spawn()` with `shell: false` and a fixed operation map. It does not accept user-supplied Python or arbitrary commands. Supported operations:

- `version`: report Blender version.
- `setup_scene`: create a ground plane, camera, three area lights, and a world setup.
- `import_asset`: import a regular GLB/GLTF/FBX/OBJ file from `assets/models/`.
- `animate_turntable`: keyframe the selected object through a looping Z-axis turntable animation (24 to 600 frames).
- `render_preview`: render a PNG to `builds/` (requires `setup_scene` first).
- `export_glb`: export the current Blender scene to GLB under `builds/`.

Each operation requires the operator to type `BLENDER` in the local terminal. The task runner reports process output and exit code. Blender must be installed locally; the MCP service does not install it or generate custom character meshes by itself.

## GitHub Release publishing

Set `REGEN_GITHUB_REPO` to `owner/repository` and set `REGEN_GITHUB_TOKEN` only in the local agent environment. Use a fine-grained token scoped to that one repository with Contents read/write permission. Do not paste the token into ChatGPT, the project, or logs. The agent reads it locally and never sends it through the MCP relay. The publisher accepts a regular file under `builds/` up to 500 MiB, creates a draft release, uploads the artifact, then publishes it. The local terminal displays the repository, tag, artifact size, and SHA-256 and requires the exact word `PUBLISH`. This supports GitHub Releases only, not app stores or Steam.

## Starter game project

`regen_device_create_game_project` creates a minimal Godot 4 starter in the paired workspace: `project.godot`, a 2D or 3D main scene, a GDScript controller, a README, and the ReGen AI editor addon (enabled by default). The 2D starter draws a bounded player marker controlled by the built-in arrow-key actions. The 3D starter creates a collision-backed floor, a capsule player using `CharacterBody3D`, a follow camera with mouse orbit, basic lighting, WASD/arrow movement, and jump input. Android/iOS targets also receive an on-screen D-pad and jump button; drag the right side of the 3D view to orbit the camera. On desktop, right-click to capture the mouse for camera orbit and press Esc to release it. Choose an empty workspace folder because the operation refuses to overwrite any existing file. After local confirmation, run `regen_device_engine_task` with `operation=validate` and `operation=smoke_test`.

## Reviewed project patches

`regen_device_apply_patch` accepts 1 to 40 create/update operations, with a 500 KiB per-file limit and a 1 MiB transaction limit. The local terminal prints the operation, file path, old and new SHA-256 values, and exact byte count before requiring `PATCH`. Updated files are copied to `.regen-agent/backups/patch-*/`; the transaction refuses to overwrite a file that changed after preview and restores already-applied files if a later write fails. The patch writer rejects traversal paths, symlinks, duplicate paths, and ReGen/Git/Godot internal directories. Run `regen_device_test_project` after an approved patch to validate the project.

## Project scaffolding

`regen_device_create_project_files` creates 1 to 40 new UTF-8 text files in one reviewed batch, with a 1 MiB total limit. It creates parent directories safely, refuses duplicate paths and existing files, and rolls back files created by a failed batch. Use it for `project.godot`, `.tscn` scenes, `.gd` scripts, `.tres` resources, and other text-based Godot project files. Existing files are not overwritten; use `regen_device_write` for a single-file edit.

## Asset import

Set `REGEN_ASSET_HOSTS` to a comma-separated list of trusted asset download hostnames (hostnames only, without scheme or path). The agent accepts public HTTPS hosts only, checks every redirect against the same host allowlist, rejects embedded URL credentials and IP-literal/local hosts, and limits downloads to 50 MiB. Supported destinations are `assets/models/`, `assets/animations/`, `assets/textures/`, and `assets/audio/`. Supported model/animation formats include GLB, GLTF, and FBX; OBJ is supported for static geometry. The agent displays the source hostname, destination, byte count, and SHA-256 digest, then writes only after the operator types `IMPORT`.

After an asset import completes, call `regen_device_engine_task` with `operation=import` so Godot imports the new resource. Asset generation itself is performed by a connected 3D creation service or an external artist tool; this MCP tool securely transfers the resulting file into the project.

## Godot tasks

`regen_device_debug_cycle` runs headless editor validation first and stops if it fails; otherwise it runs the 120-frame smoke test. It parses up to 100 unique ERROR/WARNING lines and extracts `res://` file paths and line numbers when present. It never edits source files. For a repair loop, review the diagnostics, use the separately confirmed file-write tool for the exact patch, and rerun the cycle.

Set `REGEN_GODOT_BIN` if the Godot editor executable is not available as `godot` in `PATH`. Set `REGEN_BLENDER_BIN` if Blender is not available as `blender` in `PATH`. The project root must contain `project.godot`. Each task displays its operation and export details in the local terminal and runs only after the operator types `RUN`. The runner uses `spawn()` with `shell: false` and a fixed operation-to-argument map.

Supported tasks:

- `version`: report the local Godot editor version.
- `import`: import project resources in headless mode.
- `validate`: start the headless editor and quit after loading the project.
- `smoke_test`: run the main project headlessly for 120 frames.
- `export_debug` / `export_release`: export using a named preset to a path under `builds/`. The preset must already exist in `export_presets.cfg`, and export templates must be installed.
- `export_apk` / `export_aab`: create an Android release APK or Android App Bundle using the named Android preset. Use matching output names such as `builds/game-release.apk` and `builds/game-release.aab`. Android export templates, a valid Android preset, and any required signing configuration must already be set up. Each output is a separate locally approved export.

Exports are limited to `builds/`. The build path runs three ordered stages: resource import, headless editor validation, then the selected export. If import or validation fails, export is not started and the result includes the failed stage and diagnostics. The runner captures bounded stdout/stderr, enforces a 10-minute timeout per stage, and reports the exit code and artifact path. A successful export is not a substitute for installing and testing the resulting package on target hardware.

## Write approval

A call to `regen_device_write` only queues a request. The local agent prints the destination path, byte count, and SHA-256 digest in the device terminal. It writes only after the person at that terminal types the exact word `APPLY`. Without an interactive terminal, writes are rejected. The result can then be retrieved with `regen_device_job_status`.

## Security boundaries

- One-time pairing code has 96 bits of random entropy and expires after 10 minutes.
- The Cloudflare Durable Object stores a hash of the device token, not the token itself.
- Pairing is bound to the MCP session that performed it.
- The agent is restricted to the configured project root and rejects traversal paths and symlinks.
- Reads are limited to UTF-8 text files up to 1 MiB.
- Writes are limited to UTF-8 text up to 512 KiB and require local terminal confirmation.
- No arbitrary shell commands are exposed. Fixed Godot CLI tasks are separately allowlisted and require local terminal confirmation.
- Automated asset generation inside the engine, Blender integration, live GUI scene manipulation, interactive visual playtesting, automated repair loops, and publishing/signing integrations are not yet implemented.
- Unpairing revokes the device credential server-side.

Do not expose a local bridge port to the public internet. Do not run the agent with elevated privileges.

## Source and deployment

- Worker: `worker.js`
- Durable Object relay: `relay-do.js`
- Device agent: `agent.mjs`
- Reviewed project file writer: `project-writer.mjs`
- Project writer tests: `project-writer.test.mjs`
- GitHub release publisher: `github-release.mjs`
- Release publisher tests: `github-release.test.mjs`
- Fixed Godot CLI runner: `engine-runner.mjs`
- Godot CLI runner tests: `engine-runner.test.mjs`
- Worker configuration: `wrangler.toml`
- Local relay tests: `test/relay-do.test.mjs`
- CI smoke test: `.github/workflows/regen-mcp-smoke.yml`

The paired agent also provides read-only project inspection and source search. Search skips hidden/cache/build directories, binary files, and text files larger than 256 KiB; it returns at most 50 matching lines. Project inspection reads `project.godot` metadata and a bounded file inventory. Both operations stay inside the configured workspace and reject symlink/path traversal.

The relay uses a SQLite-backed Durable Object migration named `v1`. The GitHub relay test workflow validates syntax, one-time pairing, device authentication, path restrictions, queue delivery, and MCP session isolation. The live smoke workflow also exercises a complete synthetic pairing and job roundtrip. A passing unit test alone does not prove the live Worker deployment is correct; the live smoke test must pass.
