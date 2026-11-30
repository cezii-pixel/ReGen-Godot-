# ReGen Initial Engineering Audit

## Scope

This audit records the source/build integration points inspected before adding the first ReGen-native module. It is an implementation note, not a claim that the engine has already been built or validated.

## Repository baseline

- Repository: `cezii-pixel/ReGen-Godot-`
- Working branch: `master`
- Upstream project: [Godot Engine](https://github.com/godotengine/godot)
- Recorded upstream baseline: `7c97c297793ce4711679491d34693a5719a79ebe`
- Recorded upstream version: Godot `4.8-rc`
- ReGen version metadata: `4.8.0-dev`

See [UPSTREAM.md](../UPSTREAM.md) for the recorded provenance and synchronization notes.

## Build-system findings

The inspected Godot 4.8 SCons source confirms the built-in module contract:

1. The root `SConstruct` scans the built-in `modules/` directory.
2. A module is detected when its directory contains `config.py`, `SCsub`, and `register_types.h`.
3. Built-in modules are enabled by default unless their configuration explicitly disables them or the build is configured otherwise.
4. `modules/SCsub` invokes each enabled module's `SCsub`, compiles its registered source list, and generates module registration source.
5. Generated registration code includes each module's `register_types.h` and calls `initialize_<module>_module` / `uninitialize_<module>_module` at the corresponding initialization levels.

This confirms that `modules/regen_core` is integrated through the intended native module mechanism. It does not require replacing upstream core registration or modifying the root SCons build scripts.

## First ReGen-native module

Path: `modules/regen_core/`

- `config.py`: declares module build eligibility and API documentation class.
- `SCsub`: adds the module's C++ sources to the SCons module build.
- `register_types.h/.cpp`: registers `ReGenRuntimeInfo` at the scene initialization level.
- `regen_runtime_info.h/.cpp`: exposes product and upstream identity methods through ClassDB.
- `doc_classes/ReGenRuntimeInfo.xml`: documents the public API.
- `tests/`: contains a minimal headless project and a GDScript smoke test.

The API reads the product name and version from generated engine version macros, avoiding a second hard-coded copy of the ReGen version. The upstream identity is recorded as Godot 4.8-rc, matching the documented fork baseline.

This module is intentionally small. It does not replace SceneTree, ObjectDB, RefCounted, Resource, WorkerThreadPool, or any other upstream runtime subsystem.

## CI validation path

Workflow: [ReGen Linux editor build](../.github/workflows/regen-linux-build.yml)

The workflow is configured to:

1. Check out the source.
2. Install the Linux editor build dependencies and SCons.
3. Build the `linuxbsd` editor target.
4. Locate the ReGen editor executable.
5. Run the `ReGenRuntimeInfo` headless smoke test.
6. Upload the editor binary as a short-retention artifact.

## Verification state

- [x] Confirm the upstream module discovery contract from SCons source.
- [x] Add a native module using the discovered contract.
- [x] Add a runtime smoke-test project.
- [x] Add a Linux editor build and smoke-test workflow.
- [ ] Observe a successful CI editor build.
- [ ] Observe a successful runtime smoke test in CI.
- [ ] Build and visually inspect the editor branding.
- [ ] Audit Android build and application branding paths.

**Important:** source files and workflow configuration have been committed, but no successful binary build or smoke-test result has been observed yet. The module must remain marked unverified until CI completes successfully.
