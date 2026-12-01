set -eu
BASE="https://raw.githubusercontent.com/cezii-pixel/ReGen-Godot-/feature/game-pipeline-v1/tools/regen-mcp"
DEST="${REGEN_AGENT_INSTALL_DIR:-$HOME/.local/share/regen-agent}"
mkdir -p "$DEST"
for file in agent.mjs engine-runner.mjs asset-import.mjs project-writer.mjs project-patch.mjs workspace-tools.mjs github-release.mjs blender-runner.mjs; do
  echo "Downloading $file"
  curl -fL --retry 3 "$BASE/$file" -o "$DEST/$file"
done
chmod 700 "$DEST"
echo
echo "ReGen agent modules installed in: $DEST"
echo "Run with:"
printf 'REGEN_WORKSPACE_ROOT="$HOME/ReGenProjects/MyGame" node "%s/agent.mjs"\n' "$DEST"
