# ReGen branding implementation

## Identity
- Product name: ReGen Engine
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
- [ ] Complete Windows, macOS, Android, and iOS application icon and packaging references.
- [x] Replace the shared engine logo artwork with the supplied bird mark.
- [ ] Verify startup splash and editor welcome screens in a built editor.
- [ ] Update Android launcher icon, app label, and export-template branding.
- [ ] Build and visually verify editor on desktop and Android.

## Build verification
No ReGen binary has been built or run as part of the current branding changes. The supplied bird artwork is represented as SVG for the shared mark, editor icon, and Linux icon asset. Verify SVG import, SCons build output names, and platform packaging paths before distributing binaries. The Linux desktop entry references the `regen` icon name and the repository now contains the matching Freedesktop hicolor scalable-app asset. Installation by a package or desktop installer and visual verification on a real desktop environment remain pending.
