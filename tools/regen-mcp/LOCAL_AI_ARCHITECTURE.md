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
The local model provides reasoning and code generation. ReGen's project tools provide bounded file/scene inspection, patch previews, reviewed writes, procedural scene/mesh/material/shader generation, AnimationPlayer resources, debugging, and validation. Blender automation is available only when Blender is installed locally.

3D asset creation and animation are tool pipelines, not abilities inherently contained in the model. Binary GLB/FBX output must only be claimed when the asset pipeline actually generated it. Destructive edits, builds, and publishing require explicit approval and rollback.

## Android build
The `regen-android-apk.yml` and `regen-android-build.yml` workflows build llama.cpp for `arm64-v8a`, package the local server executable into the Android editor APK, and verify that the executable is present. The Android Kotlin bridge starts/stops that process. Device-level runtime tests are still required to validate executable launch permissions, memory behavior, and model compatibility across Android devices.

## Known delivery boundaries
- The Android server is built and packaged by CI; the model remains a separate user-installed file.
- Desktop llama-server packaging must be added to the Windows, Linux, and macOS release pipelines before desktop builds can be described as self-contained.
- A full AAA-scale game is an iterative production workflow, not a guaranteed single-prompt result.
