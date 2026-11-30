# Upstream baseline

ReGen is based on the Godot Engine source repository:

- Upstream: https://github.com/godotengine/godot
- Upstream branch at fork baseline: `master`
- Baseline commit: `7c97c297793ce4711679491d34693a5719a79ebe`
- Baseline version: Godot 4.8-rc (version metadata customized downstream to ReGen 4.8.0-dev)

## Keeping the fork synchronized

Configure the official repository as the upstream remote in a local clone:

```sh
git remote add upstream https://github.com/godotengine/godot.git
git fetch upstream
```

Do not blindly merge upstream changes into ReGen. Review release notes and breaking changes, then merge or rebase in a dedicated integration branch and run the platform build/test matrix.

## Attribution

Preserve all upstream copyright notices, the MIT license, third-party license files, and component-specific notices. ReGen branding does not transfer ownership of Godot trademarks or third-party assets.
