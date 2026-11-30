# ReGen Engine — Master Work Plan

> ReGen is a downstream customization of the Godot Engine source tree. Godot remains the upstream foundation; this plan does not describe a from-scratch engine rewrite.

## 1. Product and engineering principles

1. Preserve working Godot capabilities unless a measured ReGen requirement justifies changing them.
2. Keep upstream attribution, MIT license text, third-party notices, and trademark distinctions intact.
3. Make changes in small, reviewable commits with clear scope.
4. Every subsystem change needs tests or a documented manual validation procedure.
5. Do not claim a feature is complete until it builds and passes its acceptance checks on the target platform.
6. Prefer capability tiers over forcing desktop-grade effects onto low-power mobile GPUs.
7. Keep upstream synchronization explicit. Never merge upstream blindly.

## 2. Delivery phases

### Phase 0 — Repository and upstream baseline audit

**Priority: P0 · Gate before broad customization**

- [ ] Record the exact Godot upstream URL, fork point, branch, and commit.
- [ ] Inspect repository layout, SCons build targets, modules, platform backends, and third-party dependencies.
- [ ] Inventory existing Godot branding references across editor, core, platform packaging, Android, and export templates.
- [ ] Review LICENSE, COPYRIGHT.txt, AUTHORS.md, and third-party license notices.
- [ ] Identify current local ReGen commits and separate branding changes from future engine changes.
- [ ] Establish a clean baseline build on at least one supported CI runner.

**Exit criteria:** baseline provenance is documented; license audit is complete; a clean upstream-derived build can be reproduced by CI.

### Phase 1 — ReGen identity and product branding

**Priority: P0**

- [x] Set version metadata to ReGen 4.8.0-dev.
- [x] Replace repository overview and disclose the Godot upstream relationship.
- [x] Add initial ReGen logo artwork and update shared logo assets.
- [x] Update Linux desktop entry display name and launcher metadata.
- [x] Replace the primary editor icon asset with the user-supplied ReGen bird mark.
- [ ] Audit and replace remaining editor icon variants, splash artwork, welcome screen, and project manager identity.
- [ ] Verify Linux icon packaging and desktop installation.
- [ ] Update Windows application metadata, icon, executable naming, and installer references.
- [ ] Update macOS bundle identity, icon, and signing/build metadata.
- [x] Update Android editor app label, application ID, and launcher icon.
- [ ] Rebrand Android splash screen and export-template/application branding.
- [ ] Update iOS bundle display name, icon assets, and signing metadata.
- [ ] Search for user-visible Godot naming that should become ReGen; preserve legal attribution and upstream credits.

**Exit criteria:** editor and exported applications consistently display ReGen identity on each supported platform, with no accidental removal of required legal notices.

### Phase 2 — Build, CI, and developer infrastructure

**Priority: P0 · Must precede major subsystem work**

- [x] Add Linux editor build and runtime smoke-test workflow.
- [x] Add Android ARM64 editor APK build and artifact workflow.
- [x] Add Android ARM64 debug/release export-template build and artifact workflow.
- [ ] Add formatting/static checks and Windows build workflow.
- [ ] Add Windows build workflow and expand Android CI to additional architectures.
- [ ] Cache SCons and dependency artifacts safely to reduce build time.
- [x] Configure Linux editor and Android APK/export-template artifact uploads on successful CI runs.
- [ ] Publish structured test reports and build diagnostics.
- [ ] Define version scheme: major.minor.patch-channel plus upstream base reference.
- [ ] Add regression smoke tests for startup, project loading, scene loading, resource import, and rendering.
- [ ] Document reproducible local build commands and pinned toolchain versions.

**Exit criteria:** a clean commit triggers CI; failures are visible; at least one editor binary is produced and smoke-tested.

### Phase 3 — Core runtime and architecture

**Priority: P1**

- [ ] Map Godot ObjectDB, RefCounted, Resource, Node, SceneTree, servers, and main loop before changing them.
- [ ] Define ReGen runtime extension boundaries so upstream APIs remain usable.
- [ ] Evaluate the existing ReGen ECS prototype against Godot's Node/Scene architecture.
- [ ] Integrate ECS incrementally as an optional data-oriented layer; do not replace SceneTree prematurely.
- [ ] Design a job scheduler with bounded worker lifecycle, task cancellation/shutdown rules, and deterministic tests.
- [ ] Design resource lifetime, dependency tracking, cache invalidation, and asynchronous loading.
- [ ] Add serialization/version migration tests before changing scene or resource formats.
- [ ] Profile memory allocation and frame-time hotspots before introducing a custom allocator.

**Exit criteria:** runtime extensions coexist with ordinary Godot projects; lifecycle, concurrency, and serialization tests pass; no unmeasured replacement of core systems.

### Phase 4 — Rendering and graphics

**Priority: P1 · Build on the inherited renderer**

- [ ] Document current RenderingDevice, renderer backends, shader pipeline, and material workflow.
- [ ] Establish visual and performance baselines on desktop and representative Android hardware.
- [ ] Improve PBR material consistency, texture import/compression, and shader variant management.
- [ ] Improve clustered/forward lighting and shadow quality with measurable GPU budgets.
- [ ] Evaluate screen-space effects and ambient occlusion as optional quality features.
- [ ] Evaluate global illumination improvements without promising hardware ray tracing on unsupported devices.
- [ ] Improve post-processing, temporal stability, anti-aliasing, and dynamic resolution.
- [ ] Add LOD, occlusion, instancing, and mesh/texture streaming improvements.
- [ ] Define Mobile, Advanced Mobile, and Desktop quality profiles.
- [ ] Add repeatable GPU benchmarks and image regression captures.

**Exit criteria:** each graphics feature has visual evidence, target-device performance measurements, fallback behavior, and regression coverage.

### Phase 5 — Engine subsystem extensions

**Priority: P2 · Deliver independently testable modules**

- [ ] Physics: integration boundaries, deterministic behavior where feasible, profiling, and collision test scenes.
- [ ] Animation: blending, retargeting workflow, animation graph usability, and runtime profiling.
- [ ] Audio: spatial audio workflow, streaming, mixer profiling, and platform checks.
- [ ] AI: navigation, behavior tooling, and optional runtime helpers; avoid hard-coupling to one game genre.
- [ ] World: large-scene streaming, terrain/foliage workflows, LOD, and environment systems.
- [ ] Networking: transport abstraction, replication primitives, prediction/interpolation experiments, and security review.
- [ ] VFX: GPU particle workflows, profiling, and graceful fallback on mobile.

**Exit criteria:** each module has a defined API, sample project, automated or repeatable tests, and documented platform limitations.

### Phase 6 — ReGen Editor and creator workflow

**Priority: P2**

- [ ] ReGen project manager and first-run experience.
- [ ] Editor theme, icons, typography, menus, and consistent product identity.
- [ ] Asset browser improvements, import presets, and asset validation.
- [ ] Material/shader editing workflow improvements.
- [ ] Animation and world-authoring workflow improvements.
- [ ] Profiler views for CPU, GPU, memory, and resource loading.
- [ ] Preserve existing Godot editor workflows and project compatibility.

**Exit criteria:** common project creation, editing, importing, debugging, and export workflows work without regressions.

### Phase 7 — Platform engineering

**Priority: P1/P2 · Continuous across the project**

- [ ] Windows: editor build, export templates, packaging, input, graphics backends, and smoke tests.
- [ ] Linux: editor build, desktop integration, packaging, graphics backends, and smoke tests.
- [ ] Android: editor/runtime feasibility, export templates, touch/input, storage permissions, GPU compatibility, and low-memory tests.
- [ ] iOS: toolchain/signing workflow, runtime/export checks, and device validation.
- [ ] Define minimum OS, CPU, GPU/API, RAM, and storage requirements for each target.
- [ ] Add capability detection and quality fallback rather than assuming feature support.

**Exit criteria:** each platform has a reproducible build path, declared minimum requirements, and a tested release checklist.

### Phase 8 — QA, performance, and release

**Priority: P0 at every release milestone**

- [ ] Run unit, integration, import, editor-startup, project-open, and export tests.
- [ ] Run regression projects covering 2D, 3D, animation, physics, audio, UI, and networking.
- [ ] Benchmark representative desktop and Android hardware.
- [ ] Test low-memory behavior, long sessions, device rotation/resume, and graphics fallback.
- [ ] Review crash logs, warnings, third-party licenses, and known issues.
- [ ] Publish release notes with upstream base commit and ReGen-specific changes.
- [ ] Produce signed/reproducible artifacts where platform requirements permit.

**Exit criteria:** release candidate passes the defined test matrix; known limitations are published; source and binary provenance are traceable.

## 3. Priority order

| Priority | Workstream | Reason |
|---|---|---|
| P0 | Upstream audit, branding completion, build/CI | Establishes a safe, reproducible product baseline |
| P1 | Runtime architecture, renderer foundations, platform baselines | Core technical differentiation |
| P2 | Subsystems and editor workflow | Expands capability after core stability |
| P3 | Advanced graphics, specialized tools, optimization experiments | Only after benchmarks identify value and budget |

## 4. Definition of done

A task is not complete merely because code was committed. It is complete only when:

- the intended source changes are present in the repository;
- the relevant build target succeeds;
- automated tests or a documented manual test pass;
- platform limitations and performance impact are recorded;
- documentation and release notes are updated where needed;
- no required upstream attribution or third-party notice was removed.

## 5. Immediate next sprint

1. Finish Phase 0 audit and pin the baseline commit.
2. Inventory all remaining user-visible Godot branding references before editing more assets.
3. Correct any asset path/packaging references affected by the first ReGen logo changes.
4. Establish Linux CI editor build and a minimal startup smoke test.
5. Finish the first consistent desktop branding pass.
6. Start Android identity work only after verifying the Android Gradle/resource layout and build prerequisites.

## 6. Explicit non-goals for the first milestone

- Do not rewrite Godot from scratch.
- Do not replace SceneTree with ECS in one step.
- Do not promise Nanite/Lumen or hardware ray tracing parity without implementation and benchmarks.
- Do not remove upstream names from legal notices, copyright headers, or third-party licenses.
- Do not claim desktop/mobile support is complete based only on source edits; each platform requires a real build and test.

## 7. Current status note

This plan is a work breakdown, not a claim that all phases are implemented. The repository contains initial ReGen branding changes and the first native module, `modules/regen_core`, on top of a Godot 4.8-rc-derived source baseline. The module and Linux build workflow are documented in [ENGINEERING_AUDIT.md](ENGINEERING_AUDIT.md). Windows/macOS/iOS branding, successful CI build verification, Android export-template packaging, renderer changes, broader subsystem extensions, and release validation remain future work.