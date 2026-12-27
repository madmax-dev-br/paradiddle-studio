#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Paradiddle Studio — Automated Unreal Engine 5.4 Mod Builder & .pak Cooker
# Builds BOTH native compiled .pak mods for Meta Quest 2/3/3S (Android_ASTC) & PCVR:
#   1. ParadiddleAcademy.pak     (Chunk 20 — 8-Week Drum & Sheet Course PT/EN)
#   2. ParadiddleMultiplayer.pak (Chunk 21 — 6-Player & 10-Arena 3D VR Multiplayer)
# ==============================================================================
#
# Usage (macOS Apple Silicon / Intel):
#   UE5_ROOT="/Users/Shared/Epic Games/UE_5.4" ./ue5_mods/build_mods.sh
#
# Or Linux Docker:
#   docker run --rm -v "$PWD:/workspace" ghcr.io/epicgames/unreal-engine:dev-5.4 \
#     /workspace/ue5_mods/build_mods.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
UE5_ROOT="${UE5_ROOT:-/Users/Shared/Epic Games/UE_5.4}"
WORKSHOP_DIR="${WORKSHOP_DIR:-$SCRIPT_DIR/.workshop_build/ParadiddleWorkshop}"
UPROJECT="$WORKSHOP_DIR/ParadiddleWorkshop.uproject"
OUT_PAKS="$SCRIPT_DIR/dist_paks"

# Configure Android SDK / NDK r25b automatically on macOS if present
if [ "$(uname)" = "Darwin" ] && [ -d "$HOME/Library/Android/sdk" ]; then
  export ANDROID_HOME="${ANDROID_HOME:-$HOME/Library/Android/sdk}"
  if [ -d "$ANDROID_HOME/ndk/25.1.8937393" ]; then
    export NDKROOT="${NDKROOT:-$ANDROID_HOME/ndk/25.1.8937393}"
    export NDK_ROOT="$NDKROOT"
  fi
fi

echo "=== [1/6] Ensuring all 48 ElevenLabs WAVs (PT-BR + EN) exist ==="
node "$SCRIPT_DIR/scripts/download_wav_assets.mjs"

echo "=== [2/6] Ensuring ParadiddleWorkshop base project exists ==="
if [ ! -f "$UPROJECT" ]; then
  mkdir -p "$(dirname "$WORKSHOP_DIR")"
  git clone --depth 1 https://github.com/kasapoli/ParadiddleWorkshop.git "$WORKSHOP_DIR"
fi

echo "=== [3/6] Patching DefaultGame.ini (+DirectoriesToAlwaysCook) & enabling PythonScriptPlugin ==="
DEFAULT_GAME_INI="$WORKSHOP_DIR/Config/DefaultGame.ini"
for mod_path in "/Game/ParadiddleAcademy" "/Game/ParadiddleMultiplayer"; do
  if ! grep -q "$mod_path" "$DEFAULT_GAME_INI"; then
    node -e '
      const fs = require("fs");
      const ini = fs.readFileSync(process.argv[1], "utf8");
      const target = "+DirectoriesToAlwaysCook=(Path=\"/Game/TestMod\")";
      const line = `+DirectoriesToAlwaysCook=(Path="${process.argv[2]}")`;
      const out = ini.includes(target) ? ini.replace(target, `${target}\n${line}`) : `${ini}\n${line}\n`;
      fs.writeFileSync(process.argv[1], out);
    ' "$DEFAULT_GAME_INI" "$mod_path"
  fi
done

# Ensure PythonScriptPlugin & EditorScriptingUtilities are enabled in uproject for headless import
node -e '
  const fs = require("fs");
  const uproj = JSON.parse(fs.readFileSync(process.argv[1], "utf8"));
  uproj.Plugins = uproj.Plugins || [];
  for (const name of ["PythonScriptPlugin", "EditorScriptingUtilities"]) {
    if (!uproj.Plugins.some((p) => p.Name === name)) {
      uproj.Plugins.push({ Name: name, Enabled: true });
    }
  }
  fs.writeFileSync(process.argv[1], JSON.stringify(uproj, null, 2));
' "$UPROJECT"

if [ "$(uname)" = "Darwin" ]; then
  UE_EDITOR_CMD="$UE5_ROOT/Engine/Binaries/Mac/UnrealEditor-Cmd"
  RUN_UAT="$UE5_ROOT/Engine/Build/BatchFiles/RunUAT.sh"
  BUILD_SH="$UE5_ROOT/Engine/Build/BatchFiles/Mac/Build.sh"
  HOST_PLATFORM="Mac"
else
  UE_EDITOR_CMD="$UE5_ROOT/Engine/Binaries/Linux/UnrealEditor-Cmd"
  RUN_UAT="$UE5_ROOT/Engine/Build/BatchFiles/RunUAT.sh"
  BUILD_SH="$UE5_ROOT/Engine/Build/BatchFiles/Linux/Build.sh"
  HOST_PLATFORM="Linux"
fi

if [ ! -x "$UE_EDITOR_CMD" ]; then
  echo "ERROR: UnrealEditor-Cmd not found at $UE_EDITOR_CMD"
  echo "Install Unreal Engine 5.4 via Epic Games Launcher and set UE5_ROOT=\"/Users/Shared/Epic Games/UE_5.4\""
  exit 1
fi

echo "=== [4/6] Building ParadiddleWorkshopEditor C++ module ($HOST_PLATFORM) ==="
"$BUILD_SH" ParadiddleWorkshopEditor "$HOST_PLATFORM" Development -Project="$UPROJECT" -WaitMutex -FromMsBuild || \
  "$RUN_UAT" BuildEditor -project="$UPROJECT"

echo "=== [5/6] Running UE 5.4 Python Importer (48 WAVs, 10 3D .umap Arenas, Chunks 20 & 21) ==="
"$UE_EDITOR_CMD" "$UPROJECT" \
  -ExecutePythonScript="$SCRIPT_DIR/scripts/ue5_import_and_setup.py" \
  -unattended -nop4 -nosplash -NullRHI

mkdir -p "$OUT_PAKS"

echo "=== [6/6] Cooking & Packaging Android_ASTC (Meta Quest 2 / 3 / 3S) ==="
"$RUN_UAT" BuildCookRun \
  -project="$UPROJECT" \
  -noP4 -platform=Android -cookflavor=ASTC \
  -clientconfig=Shipping -cook -stage -pak -package -unattended -skipbuildeditor

ANDROID_PAKS="$WORKSHOP_DIR/Saved/StagedBuilds/Android_ASTC/ParadiddleWorkshop/Content/Paks"
[ -f "$ANDROID_PAKS/pakchunk20-Android_ASTC.pak" ] && cp "$ANDROID_PAKS/pakchunk20-Android_ASTC.pak" "$OUT_PAKS/ParadiddleAcademy_Quest.pak"
[ -f "$ANDROID_PAKS/pakchunk21-Android_ASTC.pak" ] && cp "$ANDROID_PAKS/pakchunk21-Android_ASTC.pak" "$OUT_PAKS/ParadiddleMultiplayer_Quest.pak"

if [ -d "$UE5_ROOT/Engine/Binaries/Win64" ]; then
  echo "=== Cooking & Packaging Windows (PCVR) ==="
  "$RUN_UAT" BuildCookRun \
    -project="$UPROJECT" \
    -noP4 -platform=Win64 \
    -clientconfig=Shipping -cook -stage -pak -package -unattended -skipbuildeditor
  WIN_PAKS="$WORKSHOP_DIR/Saved/StagedBuilds/Windows/ParadiddleWorkshop/Content/Paks"
  [ -f "$WIN_PAKS/pakchunk20-Windows.pak" ] && cp "$WIN_PAKS/pakchunk20-Windows.pak" "$OUT_PAKS/ParadiddleAcademy_PCVR.pak"
  [ -f "$WIN_PAKS/pakchunk21-Windows.pak" ] && cp "$WIN_PAKS/pakchunk21-Windows.pak" "$OUT_PAKS/ParadiddleMultiplayer_PCVR.pak"
fi

echo ""
echo "DONE! Compiled .pak mods in $OUT_PAKS:"
ls -lh "$OUT_PAKS"
