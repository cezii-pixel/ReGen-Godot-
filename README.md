# ReGen Engine

<p align="center">
  <img src="misc/logo/regen-mark.svg" width="112" alt="ReGen Engine mark">
</p>

<h2 align="center">ReGen Engine</h2>
<p align="center">An open-source, cross-platform 2D and 3D engine built on a customized Godot foundation.</p>

ReGen is a customized downstream engine based on the [Godot Engine](https://github.com/godotengine/godot) source code. It retains the upstream engine's proven editor, scene system, rendering infrastructure, import pipeline, and platform support while ReGen-specific branding and engine improvements are developed on top.

## Project direction

- **Upstream foundation:** Godot Engine 4.8 development line.
- **Targets:** desktop and mobile, with platform support inherited from upstream where toolchains permit.
- **Approach:** preserve upstream capabilities, make focused ReGen changes, and keep upstream attribution and license notices intact.
- **Long-term work:** renderer improvements, engine architecture extensions, editor workflow refinements, and performance work.

## Build from source

This repository follows Godot's SCons-based build system. Use the upstream compilation guide as the baseline:

- [Compiling from source](https://docs.godotengine.org/en/latest/engine_details/development/compiling/)
- [Godot build options](https://docs.godotengine.org/en/latest/engine_details/development/compiling/introduction_to_the_buildsystem.html)

A typical editor build uses:

```sh
scons platform=<platform> target=editor
```

The exact toolchain and dependencies depend on the target platform. Android export templates require the Android SDK/NDK and Java toolchain described in the upstream documentation.

## Upstream and licensing

ReGen is derived from Godot Engine, which is distributed under the MIT License. The original copyright notices, license text, third-party notices, and applicable attribution requirements must remain with redistributed source and binaries. See [LICENSE](LICENSE), [COPYRIGHT.txt](COPYRIGHT.txt), and [THIRD_PARTY_LICENSES.md](THIRD_PARTY_LICENSES.md).

ReGen is an independent downstream project and is not the official Godot Engine project. Godot trademarks and project identity remain the property of their respective owners.

## Current customization status

- ReGen version identity and build metadata: initialized.
- Repository overview and upstream attribution: updated.
- Linux desktop launcher identity: updated.
- Primary editor icon: updated to the supplied bird mark; full platform packaging remains in progress.
- ReGen splash screen and complete platform branding: pending.
- First built-in ReGen module (`modules/regen_core`): integrated as a read-only runtime identity API.
- Linux editor build and runtime smoke-test workflow: added; awaiting its first successful run.
- ReGen-specific runtime architecture, renderer, and subsystem changes: planned as incremental milestones.

See [the ReGen core module](modules/regen_core/README.md), [the master work plan](docs/MASTER_WORK_PLAN.md), and [the branding checklist](BRANDING.md) for implementation scope and verification status.

## Contributing

Changes should be focused, buildable, and tested on the affected platforms. Keep upstream copyright headers and avoid removing license notices. When adapting upstream code, document the source and intent of substantial changes.
