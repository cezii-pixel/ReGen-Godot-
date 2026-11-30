# ReGen Store

## Current implementation
The built-in Godot Asset Store browser is retained and branded as ReGen Store in the editor. Its initial provider is explicitly labeled `Godot Community Store (Official)` and continues to use the official `https://store.godotengine.org/api/v1` service. Publisher pages and downloads remain on the official service; this avoids inventing a non-existent ReGen backend and preserves compatibility with the current store API.

## Product direction
ReGen Store should become a two-source catalog:
1. **Godot Community**: existing compatible community assets, with their original publisher and license metadata preserved.
2. **ReGen Curated**: ReGen-tested templates, editor plugins, materials, shaders, procedural tools, AI workflows, and sample projects.

## Compatibility and trust
- Show the tested ReGen version and minimum/maximum engine version.
- Keep license and original publisher visible on every asset detail page.
- Label official ReGen packages separately from community submissions.
- Scan archives for path traversal, oversized files, unexpected executables, and symlinks before installation.
- Install through the existing package installer so users can inspect and deselect files before writing to a project.
- Offline mode should show cached metadata and installed assets, but must not pretend a fresh remote search is available.

## Commercial policy
The Godot community catalog is not a paid marketplace. Do not silently introduce paid listings into it. If ReGen later adds paid assets, they must live in a separate provider/backend with explicit licensing, payment, refund, and publisher terms. Keep Godot attribution and original license obligations intact.

## Planned ReGen-only features
- ReGen Verified publisher badge and signed release manifests.
- Filters for ReGen version, asset type, license, platform, and tested status.
- AI-ready tags for assets that expose documented prompts, procedural parameters, or agent tools.
- Download checksums and safe archive inspection before install.
- Curated starter kits for 2D, 3D, animation, shaders, UI, and mobile projects.