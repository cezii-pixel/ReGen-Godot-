# Ziyu for ReGen

Ziyu is the Godot editor-side game-production agent. It is separate from the Ziyu chatbot embedded in the public ReGen API website.

## AI providers

### OpenRouter cloud model

- Base URL: `https://openrouter.ai/api/v1`
- Default model: `anthropic/claude-opus-5.5`
- Authentication: OpenRouter API key entered in the Ziyu dock.
- The key is held in the editor process memory and is not written to `user://regen_ai.cfg`, project files, source control, or export presets. Re-enter it after restarting the editor.
- Requests send the user's task and a bounded project snapshot to the selected provider. Do not use cloud mode for projects whose source must remain local.
- Provider usage may incur charges. Check the selected model's current pricing and usage limits before sending large production prompts.

The **Test cloud inference** action sends a tiny completion request using the selected model. It verifies actual inference, not just API-key presence. Provider usage may incur a small charge. The API key remains in memory and is not saved.

## Local GGUF

- Select **Local GGUF (offline)**.
- Install a compatible GGUF model and the bundled llama-server runtime for the current platform.
- Local mode keeps inference on the device, subject to available RAM/VRAM and model compatibility.

## Agent behavior

Ziyu builds a bounded context snapshot, asks the selected model for a structured patch, validates allowed project paths and file sizes, previews changes, and keeps backups before applying them. In OpenRouter mode, the model can also call up to eight read-only project tools per request: list project files, read a selected text file, search project text, inspect the active scene tree, inspect project settings, and inspect safe properties on a selected scene node. Tool results are returned to the model before it prepares the patch. File writes still use the reviewed patch transaction; tool calls cannot write files, run shell commands, or launch processes. Production autopilot is checkpointed and has a per-session batch limit.

Ziyu is not an unrestricted shell agent. It does not execute arbitrary commands, run arbitrary downloaded binaries, or write outside the Godot project. Generated resources are checked by Godot's resource loader; this is not a substitute for launching and playtesting the game on target devices.

## Website Ziyu is different

The public API website chatbot uses Cloudflare Workers AI with GPT-OSS 120B for general ReGen API help and software-development assistance. It is separate from the editor-side project agent. The editor-side Ziyu uses its own selected model provider and a separate local project-agent workflow.
