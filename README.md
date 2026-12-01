# ReGen Engine

<p align="center">
  <img src="misc/logo/regen-mark.svg" width="112" alt="ReGen Engine mark">
</p>

<h2 align="center">ReGen Engine</h2>
<p align="center">An open-source, cross-platform 2D and 3D engine built on a customized Godot foundation.</p>

ReGen Engine is a game development environment. Its official portal is [engine.regen-engine.workers.dev](https://engine.regen-engine.workers.dev). It is a customized downstream engine based on the [Godot Engine](https://github.com/godotengine/godot) source code. It retains the upstream engine's proven editor, scene system, rendering infrastructure, import pipeline, and platform support while ReGen-specific branding and engine improvements are developed on top.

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

The exact toolchain and dependencies depend on the target platform. Android editor builds use the Android SDK/NDK, JDK 17, SCons, and the repository Gradle task described in the upstream [Android compilation guide](https://docs.godotengine.org/en/latest/engine_details/development/compiling/compiling_for_android.html).

## Android editor APK

GitHub Actions builds the ReGen Android editor for ARM64 when relevant source files are pushed to `master` or a pull request is opened. The Android editor APK and its SHA-256 checksum are published as the `regen-android-editor-arm64` workflow artifact. The matching Android debug and release export templates are published separately as `regen-android-export-templates-arm64`. Open [Actions](https://github.com/cezii-pixel/ReGen-Godot-/actions/workflows/regen-android-build.yml), select a successful run, and download the required artifact. The APK is a debug-signed development build, not a Play Store release. It has not been declared device-verified until a physical installation and launch test is completed.

To build locally after configuring the Android SDK and JDK 17:

```sh
scons platform=android target=editor arch=arm64 production=yes generate_android_binaries=yes -j2
```

The editor APK is generated under `bin/android_editor_builds/`. The Android debug/release game export templates are generated as `bin/android_debug.apk` and `bin/android_release.apk`.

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
- Android editor APK workflow: added for ARM64; awaiting its first successful run and device validation.
- ReGen-specific runtime architecture, renderer, and subsystem changes: planned as incremental milestones.

See [the ReGen core module](modules/regen_core/README.md), [the master work plan](docs/MASTER_WORK_PLAN.md), and [the branding checklist](BRANDING.md) for implementation scope and verification status.

## Contributing

Contributions are welcome through focused pull requests. Before opening one, read [ReGen contribution guide](docs/REGEN_CONTRIBUTING.md) and the upstream [CONTRIBUTING.md](CONTRIBUTING.md) for the branch, testing, code-style, security, and review requirements.

At minimum:

- Keep changes scoped to one concern and explain the motivation and user-visible impact.
- Preserve Godot upstream copyright headers, MIT license notices, third-party attributions, and ReGen's downstream identity.
- Include or update automated tests for behavior changes; do not describe a change as verified unless the relevant checks actually pass.
- For engine changes, identify the affected platforms and provide build or runtime evidence where practical.
- For Local Bridge changes, never add secrets, personal access tokens, pairing credentials, or real project data to commits, logs, fixtures, or issue reports. Keep workspace access allowlisted and require explicit approval for writes and builds.
- Update the relevant documentation and clearly list limitations, migration notes, and known failures.
- Do not submit generated binaries, caches, editor temporary files, or unrelated formatting churn unless the change specifically requires them.

Pull requests should include a concise summary, implementation details, test commands and results, affected platforms, and screenshots or logs when they materially help reviewers.
