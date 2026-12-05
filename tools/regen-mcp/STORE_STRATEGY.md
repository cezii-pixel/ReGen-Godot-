# ReGen Store

## Product decision
Keep the existing Godot Asset Library client and its install/update pipeline. Rebrand the editor-facing surface as **ReGen Store**, but do not remove upstream attribution or imply that community uploads are owned, reviewed, or maintained by ReGen.

## Catalogs
- **Godot Community Store (Official):** retain the official `https://store.godotengine.org/api/v1` catalog as a clearly named external community source.
- **ReGen Catalog (implementation started):** a first-party Cloudflare Worker + D1 + R2 service now exists in `tools/regen-store/`. It serves a minimal ReGen Store website and a Godot Asset Library-compatible read API. It is not live until deployed to an authorized Cloudflare account and populated with reviewed packages.
- **Local Library (planned):** assets already installed, imported, or downloaded remain discoverable without a network connection.

## UX rules
- The main editor tab and shortcut identify the feature as ReGen Store.
- Clearly distinguish first-party ReGen items from third-party community items.
- Show engine compatibility, supported platforms, license, publisher, version, package size, checksum, and last-updated date before installation.
- Warn when a plugin runs editor scripts or requests capabilities beyond asset import.
- Never silently replace project files. Preview file conflicts and require confirmation.
- Cache catalog metadata and installed packages. Browsing a cached catalog and using installed assets must work offline; new searches and downloads require internet.
- Preserve original author, license, and source links for upstream Godot community assets.

## Integration plan
1. Keep the upstream catalog provider and its existing network/security behavior.
2. Deploy and smoke-test the ReGen Store API, then add its exact deployed URL as a second editor provider. The official Godot Community source remains available separately.
3. Add local package inventory and offline cache.
4. Add verified model packages with explicit model-card/license links and SHA-256 manifests.
5. Add ratings/reviews only after authenticated accounts and moderation exist.

## Current implementation boundary
The existing editor asset-library client is still the upstream-compatible implementation. The current branch renames the visible editor entry to ReGen Store and labels the upstream source as Godot Community Store (Official). A ReGen-owned catalog backend, offline package browser, and moderation service are not implemented yet.
