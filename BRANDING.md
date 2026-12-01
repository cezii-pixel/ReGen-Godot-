# ReGen branding implementation

## Identity
- Product name: ReGen Engine
- Official portal: `https://engine.regen-engine.workers.dev`
- Official Store API: `https://store.regen-engine.workers.dev/api/v1`
- Build short name: `regen`
- Version line: 4.8.0-dev (Godot 4.8 development base)
- Mark: `misc/logo/regen-mark.svg` (user-supplied bird artwork, converted to a scalable monochrome SVG silhouette)
- Linux desktop icon assets: `misc/dist/linux/regen.svg` and `misc/dist/linux/hicolor/scalable/apps/regen.svg` (Freedesktop hicolor scalable-app icon path)

## Upstream relationship
This repository is a downstream fork of Godot Engine. Keep upstream copyright headers, MIT license text, third-party license notices, and required attribution. Do not present ReGen as an official Godot release.

## Branding rollout
- [x] Version metadata and engine display name.
- [x] Repository README identity and upstream disclosure.
- [x] Linux desktop entry display name and launcher command.
- [x] Replace the editor's Godot mark asset with the supplied ReGen bird mark.
- [x] Add the supplied bird mark as the shared ReGen icon and Linux SVG icon asset.
- [x] Add the icon under the Freedesktop hicolor scalable-app icon path.
- [ ] Verify Linux package installation and desktop integration on a real desktop environment.
- [ ] Complete Windows, macOS, and iOS application icon and packaging references.
- [x] Set Android editor application ID to `com.regen.engine.editor` and display name to `ReGen Engine`.
- [x] Add a ReGen Android editor launcher vector and wire it into the editor manifest.
- [x] Add a GitHub Actions workflow to build the Android editor APK and Android export templates as artifacts.
- [x] Verify Android editor package ID, launcher vector reference, and ReGen app-label placeholder in CI before compilation.
- [ ] Verify Android APK installation and launch on a physical device.
- [x] Add CI build steps for Android debug/release export templates with the ReGen native modules.
- [ ] Verify Android export-template builds complete successfully in CI and test an exported sample game.
- [x] Replace the shared engine logo artwork with the supplied bird mark.
- [ ] Verify startup splash and editor welcome screens in a built editor.
- [x] Update Android editor launcher icon and app label.
- [x] Add a ReGen-specific graphite/mint editor theme preset and apply it by default.
- [x] Replace Godot funding/community destinations in ReGen UI with ReGen portal and repository links.
- [x] Prevent active Android builds from being cancelled by a newer commit on the same branch.
- [ ] Update Android export-template branding and verify exported sample games.
- [ ] Build and visually verify editor on desktop and Android.

## Build verification
No ReGen binary has yet been confirmed as successfully built or run. The Android workflow now builds the ARM64 editor APK plus debug/release export templates, validates APK signatures and package identity, and uploads SHA-256 checksums. Its first completed run and physical-device installation test are still pending. The supplied bird artwork is represented as SVG for the shared mark, editor icon, and Linux icon asset. Verify SVG import, SCons build output names, and platform packaging paths before distributing binaries. The Android editor workflow compiles the ARM64 native editor library with SCons and packages the APK through the repository's Gradle `generateGodotEditor` task. The Linux desktop entry references the `regen` icon name and the repository now contains the matching Freedesktop hicolor scalable-app asset. Installation by a package or desktop installer and visual verification on a real desktop environment remain pending.
