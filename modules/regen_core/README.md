# ReGen Core Module

This is the first built-in ReGen module integrated into the Godot-derived source tree.

## Current scope

The module currently exposes `ReGenRuntimeInfo`, a small read-only runtime API that reports:

- ReGen product name and version.
- Upstream engine name and baseline version.

It is intentionally limited. It does not replace Godot's Object model, SceneTree, resource system, scheduler, or memory manager.

## Build integration

Godot's SCons module discovery detects this directory through `config.py`, compiles its sources through `SCsub`, and includes `register_types.h` in generated module registration code.

The module is enabled by the normal built-in module configuration. No custom-module path or third-party dependency is required.

## Smoke test

After building the editor, set `REGEN_EDITOR` to the resulting editor executable and run:

```sh
"$REGEN_EDITOR" --headless --path modules/regen_core/tests --script res://runtime_info_smoke.gd
```

Expected output includes:

```
ReGenRuntimeInfo smoke test passed.
```

The test is not considered passed until it is run against a successfully built ReGen editor.
