# Ziyu for ReGen

Ziyu is the ReGen editor-side game-production agent. ReGen Engine is created and led by Cezii-pixel (HighTry), and is built on the Godot engine. Ziyu in the editor is separate from the limited public API website chatbot. The editor agent is intended for project-aware game production; the website assistant is for API help and general software-development chat.

## Local GGUF (default)

New editor installations start in **Local GGUF (offline)** mode. No cloud account or API key is required.

- Android builds bundle the llama.cpp server for arm64. Desktop users install a compatible `llama-server` executable.
- Import a compatible `.gguf` model with **Install GGUF model**. Model weights are user-supplied and are not bundled in the editor APK or downloaded automatically.
- Before copying a model, Ziyu checks available storage with a 256 MiB reserve, checks every write, verifies the copied size and SHA-256, and preserves the previous model if replacement fails.
- Inference stays on the device at `127.0.0.1:8080`. It is subject to available memory, model quantization, context size and device compatibility.
- On memory-constrained Android devices, choose a small quantized model. Ziyu checks the available memory before starting the model and reports when the selected file exceeds its safe budget.

## Optional OpenRouter cloud model

- Base URL: `https://openrouter.ai/api/v1`
- Model ID: enter the model you intend to use.
- Select **OpenRouter (cloud model)** to enable the API-key field and **Test cloud inference**.
- The API key is held in the editor process memory and is not written to `user://regen_ai.cfg`, project files, source control, or export presets. Re-enter it after restarting the editor.
- Cloud requests send the user's task and a bounded project snapshot to the selected provider. Do not use cloud mode for projects whose source must remain local.
- Provider usage may incur charges. Check the selected model's current pricing and usage limits before sending large production prompts.

The **Test cloud inference** action sends a tiny completion request using the selected model. It verifies actual inference, not just API-key presence. Provider usage may incur a small charge. The API key remains in memory and is not saved.

## Agent behavior

Ziyu builds a bounded context snapshot, asks the selected model for a structured patch, rejects unsafe or duplicate project paths, validates file counts and patch size, previews changes, and keeps backups before applying them. Generated scripts, scenes, resources, shaders, configuration files, and `project.godot` are checked through Godot's parser/resource loader. The dock exposes **Validate Project**, **Run Main**, **Run Current**, and **Stop** controls. Runtime errors must still be reviewed in Godot's Output and Debugger panels. The project validation also verifies that the ReGen AI editor plugin remains enabled. In OpenRouter mode, the model can call up to eight read-only project tools per request: list project files, read a selected text file, search project text, inspect the active scene tree, inspect project settings, inspect selected node properties, list project assets by category, inspect safe resource metadata, validate the existing project's supported resources, and inspect the runtime environment (Godot version, platform, renderer and active scene). Tool results are returned to the model before it prepares the patch. The resource-validation tool reports the current on-disk baseline only; a proposed patch is not considered validated until it is applied and Godot checks the resulting files. File writes still use the reviewed patch transaction; tool calls cannot write files, run shell commands, or launch processes. Production autopilot is checkpointed and has a per-session batch limit.

Ziyu is not an unrestricted shell agent. It does not execute arbitrary commands, run arbitrary downloaded binaries, or write outside the Godot project. Generated resources are checked by Godot's parser/resource loader; this is not a substitute for launching and playtesting the game on target devices. Store search currently returns listing metadata only; package installation is not available until Cloudflare R2 package storage is configured.

## Website Ziyu is different

The public API website chatbot uses Cloudflare Workers AI with GPT-OSS 120B for general ReGen API help and software-development assistance. It is separate from the editor-side project agent. The editor-side Ziyu uses its own selected model provider and a separate local project-agent workflow.

## Ziyu response and ownership conventions

- Credit **Cezii-pixel (HighTry)** as the creator and developer of ReGen when asked about ownership or authorship.
- Describe ReGen accurately as a Godot-based engine/editor; do not attribute Godot's upstream engine authorship to ReGen's developer.
- Communicate in Indonesian by default and use concise headings, bullets, exact file paths, and verifiable status.
- Report the current milestone, implemented changes, files, checks actually run, blockers, and next action.
- Never claim builds, playtests, binary assets, performance results, or completed milestones without evidence.
