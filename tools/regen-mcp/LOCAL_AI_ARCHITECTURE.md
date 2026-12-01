# ReGen Local AI

## Product contract
- Local inference is the default. No account, API key, or hosted inference endpoint is required.
- After the model and platform runtime are installed, prompts, source code, and project context remain on-device and work offline.
- No remote fallback is permitted. If the runtime/model is unavailable, the UI must report that clearly.
- The model is a separate optional package so users choose the storage footprint. ReGen supports GGUF packages up to 3 GiB.

## Runtime
- Inference engine: llama.cpp `llama-server`, pinned in the Android build workflow.
- API surface: OpenAI-compatible HTTP endpoint bound only to `127.0.0.1:8080`.
- Model alias: `local-model`.
- Desktop runtime path: `user://regen_ai/runtime/llama-server[.exe]`.
- Model path: `user://regen_ai/models/regen-default.gguf`.
- Android runtime: arm64 executable packaged as `lib/arm64-v8a/libregen_llama_server.so`; ReGen's Kotlin process bridge launches it from the app native-library directory.
- Android model path is the same Godot user-data path and is not embedded in the APK.

## Model installation
The ReGen AI dock imports a user-selected `.gguf` model asynchronously, validates the GGUF magic header and file size, computes SHA-256, and replaces the installed model with rollback protection. The installer accepts files from 1 MiB through 3 GiB. Model weights are not downloaded automatically and are not bundled into the source repository.

## Offline and privacy behavior
- Model acquisition is a one-time user-controlled step; inference itself requires no network.
- The server binds to loopback only. Never bind to `0.0.0.0`.
- No API-key field or external-provider fallback exists in the local-only dock.
- Do not send project files to third-party endpoints.
- Do not download a multi-gigabyte model without explicit user action and a storage-size warning.

## Agent capabilities
The local model provides reasoning and code generation. ReGen's project tools provide bounded file/scene inspection, patch previews, transactional backup-and-rollback writes, procedural scene/mesh/material/shader generation, AnimationPlayer/AnimationTree resources, debugging, and resource validation. Production mode runs a checkpointed eight-stage workflow and can iterate in bounded batches until the model reports the current milestone complete. Store lookups add catalog metadata to the model context; they do not download or install packages until the account's R2 package storage is enabled and populated. Blender automation and external asset import are available through the separate paired MCP agent only when Blender is installed locally and the source host is explicitly allowlisted.

## End-to-end production workflow
1. The user gives one natural-language brief in the ReGen AI dock and selects **Build a complete game**.
2. The local model receives a bounded project snapshot, the original brief, the current milestone, validation errors from the previous batch, and any ReGen Store search metadata.
3. It returns strict JSON containing a summary, complete project file contents, Store package requests, quality gates and next steps.
4. ReGen validates every path and patch size, creates backups before replacing existing files, applies each batch transactionally with rollback on write failure, asks Godot to rescan, and loads generated GDScript/scene/resource/shader files to catch parse/load failures.
5. When validation fails, the error report is fed into the next local repair batch. When it passes, the production checkpoint advances only when the model explicitly marks the current milestone complete.
6. Autopilot is bounded to 48 generation batches per session. It can be paused, resumed and reviewed. It is not an unlimited background agent.
7. Final Android APK/AAB export is a separate build-and-device-validation step. A completed generation checklist does not prove a signed, installable or performant release.

## Store taxonomy
The Store separates **Plugins** (editor extensions, importers, build tools and workflow tooling), **Assets** (runtime content such as models, textures, audio, shaders and VFX) and **Project templates**. Categories include 3D, 2D, Animation, Audio, Characters, Environments, Materials, Shaders, VFX, UI, AI, Tools, Gameplay, Physics, Networking, Terrain, Vegetation, Fonts, Editor Tools, Importers, Navigation, Multiplayer, Procedural Generation, Particles, Lighting and World Building.

The agent must distinguish catalog discovery from package installation. It must never mark a package as installed merely because a search result exists. If the package delivery pipeline is unavailable or a package is not listed, the agent should create a procedural fallback where technically feasible and record the missing dependency in its production manifest.

## Quality and capability boundaries
- The local model can author GDScript, C#, scenes, materials, shaders, procedural geometry and animation logic within its context and output limits.
- It can create code-driven audio and particle systems, but that is not equivalent to professionally authored voice, music, Foley or motion-captured animation.
- It cannot autonomously invent and attach binary GLB/FBX/PNG/WAV files through a text-only JSON patch response. Those require a real asset-generation/import pipeline or reviewed Store package delivery.
- AAA-scale production is a long iterative process. The agent should build a playable vertical slice first, then implement systems and verify them incrementally rather than claiming one prompt guarantees a finished AAA game.

3D asset creation and animation are tool pipelines, not abilities inherently contained in the model. Binary GLB/FBX output must only be claimed when the asset pipeline actually generated it. Destructive edits, builds, and publishing require explicit approval and rollback.

## Android build
The `.github/workflows/regen-android-build.yml` and `.github/workflows/regen-android-apk.yml` workflows compile llama.cpp for `arm64-v8a`, package the local server executable into the Android editor APK, and verify that the executable is present. CI completion and a successful on-device inference test are separate gates. The Android Kotlin bridge starts/stops that process. Device-level runtime tests are still required to validate executable launch permissions, memory behavior, and model compatibility across Android devices.

## Known delivery boundaries
- The Android server is built and packaged by CI; the model remains a separate user-installed file.
- Desktop builds need a user-supplied compatible llama-server executable, selected through the dock's local runtime installer; desktop runtime binaries are not bundled.
- A full AAA-scale game is an iterative production workflow, not a guaranteed single-prompt result.
