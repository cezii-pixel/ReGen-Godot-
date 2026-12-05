# ReGen Local AI Packaging

## Distribution target
ReGen may ship with a local inference runtime and one compact quantized model. The engine must not require an API key or remote inference. A user can optionally install a larger compatible GGUF model, up to 3 GiB, when device memory and storage allow.

## Package layout
- Desktop runtime: `user://regen_ai/runtime/llama-server[.exe]`.
- Android runtime: arm64 native server is compiled from pinned llama.cpp sources and packaged as `lib/arm64-v8a/libregen_llama_server.so`; CI verifies the library is inside the APK. Device-level startup/inference tests remain required.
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
The editor addon can import a local GGUF file, validate its magic header, copy it in a background thread, and verify an optional SHA-256 while preserving an existing model on replacement. The runtime manager has desktop process launching and an Android Java bridge. Android CI compiles and packages the pinned llama.cpp server; the APK build must pass before a release can be distributed. Desktop users can install a compatible `llama-server` executable through the dock, which checks the binary format and executable permissions. A GGUF model remains a separate user-selected install. Android device-level launch, memory and inference tests are still required.
