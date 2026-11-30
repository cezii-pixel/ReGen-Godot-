# ReGen Local AI Packaging

## Distribution target
ReGen may ship with a local inference runtime and one compact quantized model. The engine must not require an API key or remote inference. A user can optionally install a larger compatible GGUF model, up to 3 GiB, when device memory and storage allow.

## Package layout
- Desktop runtime: `user://regen_ai/runtime/llama-server[.exe]`.
- Android runtime: native library packaged per ABI; it must be built from pinned llama.cpp sources and tested on-device before being advertised as supported.
- Model: `user://regen_ai/models/regen-default.gguf`.
- Model metadata: `user://regen_ai/models/regen-default.json` with model ID, quantization, parameter count, context limit, SHA-256, source URL, license URL, and minimum RAM/storage guidance.

## Hardware tiers
- Compact: target low-memory devices; short context and conservative thread count.
- Balanced: recommended desktop/mobile tier when memory permits.
- Large: optional, user-selected, and never downloaded automatically.
- ReGen must profile available memory and architecture before suggesting a model. Do not infer that a 3 GiB model will run on a device with 4 GiB RAM; inference also needs runtime, KV cache, editor, OS, and project memory.

## Offline contract
- First-time model acquisition may require internet or manual file import.
- Once runtime and model are installed, prompting, project context, and inference must work with networking disabled.
- The agent must never fall back to a remote provider if local inference is unavailable.
- Catalog browsing may show cached metadata offline; new downloads require internet.

## Integrity and licensing
- Pin runtime source revisions and record build flags.
- Verify model SHA-256 before activation; preserve the previous model until the new one passes verification.
- Ship license and model-card notices beside each model.
- Never redistribute a model until its license explicitly permits redistribution.
- Keep the model optional in app bundles when platform store size limits or ABI splits make a single universal package impractical.

## Current implementation boundary
The editor addon can import a local GGUF file, validate its magic header, copy it in a background thread, and verify an optional SHA-256 while preserving an existing model on replacement. The runtime manager has desktop process launching and an Android Java bridge hook. However, this repository snapshot does not yet contain a built llama.cpp runtime binary for desktop or Android, so a fresh build cannot run inference until the platform runtime is compiled and packaged. The Android bridge must not be considered production-ready until a real native runtime is linked, installed, and smoke-tested on target devices.
