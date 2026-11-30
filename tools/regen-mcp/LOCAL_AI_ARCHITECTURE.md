# ReGen Local AI

## Non-negotiable behavior
- Local inference is the default and works without an account, API key, or network connection after runtime and model installation.
- Prompts, project context, and source files stay on the user's device during local inference.
- Online providers are not part of the local-AI requirement and must never be silently selected as fallback.
- If the local model is missing or the device cannot run it, show a clear unavailable state. Never silently send project data to a remote service.

## Runtime architecture
ReGen's editor agent uses a loopback-only llama.cpp runtime. The model is a GGUF file stored in the user's ReGen data directory. The runtime is launched as a child process with a fixed argument allowlist and must bind to 127.0.0.1.

Default paths:
- Runtime: user://regen_ai/runtime/llama-server[.exe]
- Model: user://regen_ai/models/regen-default.gguf
- Completion endpoint: http://127.0.0.1:8080/v1/chat/completions

## Offline and hardware policy
- Model download/install is a one-time setup step. Once installed, inference must not require internet.
- Runtime and model packages must be versioned, checksummed, and platform-specific.
- Device profiling selects a model tier before download: compact for low-memory/mobile, balanced for desktops, and larger only when memory/compute allows.
- Never download a large model automatically on metered mobile data. Ask for confirmation and show approximate size first.
- Android support requires an Android-native inference backend and device-specific validation. The current helper explicitly reports Android unsupported rather than pretending a desktop binary works there.

## Agent capabilities
The local model is the reasoning/planning layer. ReGen tools perform bounded project operations: inspect files and scenes; propose GDScript/C# changes; generate procedural meshes, materials, scenes, shaders, and AnimationPlayer resources; invoke fixed validation/build tasks; orchestrate Blender when installed locally; and run QA cycles with approval.

3D asset generation and animation are separate deterministic tool pipelines, not abilities magically contained in model weights. All writes require review, backups, and rollback.

## Security
- No API-key field in the local-only experience.
- Never expose the inference server beyond loopback.
- Never execute model-generated shell commands.
- Keep tool calls allowlisted and validate paths against the active project root.
- Destructive edits, exports, and publishing require explicit user approval.
- No remote fallback when offline or when the model fails.

## Delivery stages
1. Local runtime process manager and local endpoint.
2. ReGen-managed runtime/model installer with hashes, platform manifests, model license notices, and storage estimates.
3. Editor UI for model tier, memory estimate, download progress, offline status, and runtime lifecycle.
4. Native Android inference backend and Android-specific model quantization.
5. Agent planner/tool orchestration, asset pipelines, animation, debugging, and reproducible build QA.

A full AAA-scale game remains an iterative production workflow. ReGen AI can coordinate systems and tools, but cannot guarantee AAA quality from a single prompt.