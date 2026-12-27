#!/usr/bin/env bash
set -euo pipefail

# ==============================================================================
# Paradiddle Studio — Automated Unreal Engine 5.4 Mod Builder & .pak Cooker
# Builds BOTH native .pak mods for Meta Quest 2/3/3S (Android_ASTC) & PCVR:
#   1. ParadiddleAcademy.pak     (Chunk 20 — 8-Week Drum & Sheet Course PT/EN)
#   2. ParadiddleMultiplayer.pak (Chunk 21 — Customizable VR Multiplayer Mod)
# ==============================================================================
#
# Usage:
#   UE5_ROOT="/Users/Shared/Epic Games/UE_5.4" \
#   WORKSHOP_DIR="$HOME/ParadiddleWorkshop" \
#   ./ue5_mods/build_mods.sh
#
# Or on Linux with Epic Official Docker image (ghcr.io/epicgames/unreal-engine:dev-5.4):
#   docker run --rm -v "$PWD:/workspace" ghcr.io/epicgames/unreal-engine:dev-5.4 \
#     /workspace/ue5_mods/build_mods.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
UE5_ROOT="${UE5_ROOT:-/home/ue4/UnrealEngine}"
WORKSHOP_DIR="${WORKSHOP_DIR:-$SCRIPT_DIR/.workshop_build}"
UPROJECT="$WORKSHOP_DIR/ParadiddleWorkshop.uproject"
OUT_PAKS="$SCRIPT_DIR/dist_paks"

echo "=== [1/5] Downloading & converting all 48 ElevenLabs WAVs (PT-BR + EN) ==="
node "$SCRIPT_DIR/scripts/download_wav_assets.mjs"

echo "=== [2/5] Ensuring ParadiddleWorkshop base project exists ==="
if [ ! -f "$UPROJECT" ]; then
  git clone --depth 1 https://github.com/kasapoli/ParadiddleWorkshop.git "$WORKSHOP_DIR"
fi

echo "=== [3/5] Running UE 5.4 Python Importer (Audio, Textures, Chunks 20 & 21, ManagerActors) ==="
if [ "$(uname)" = "Darwin" ]; then
  UE_EDITOR_CMD="$UE5_ROOT/Engine/Binaries/Mac/UnrealEditor-Cmd"
  RUN_UAT="$UE5_ROOT/Engine/Build/BatchFiles/RunUAT.sh"
else
  UE_EDITOR_CMD="$UE5_ROOT/Engine/Binaries/Linux/UnrealEditor-Cmd"
  RUN_UAT="$UE5_ROOT/Engine/Build/BatchFiles/RunUAT.sh"
fi

if [ ! -x "$UE_EDITOR_CMD" ]; then
  echo "ERROR: UnrealEditor-Cmd not found at $UE_EDITOR_CMD"
  echo "Install Unreal Engine 5.4 (or Meta Fork UE 5.4) and set UE5_ROOT=/path/to/UE_5.4"
  exit 1
fi

"$UE_EDITOR_CMD" "$UPROJECT" \
  -ExecutePythonScript="$SCRIPT_DIR/scripts/ue5_import_and_setup.py" \
  -unattended -nop4 -nosplash -NullRHI

mkdir -p "$OUT_PAKS"

echo "=== [4/5] Cooking & Packaging Android_ASTC (Meta Quest 2 / 3 / 3S) ==="
"$RUN_UAT" BuildCookRun \
  -project="$UPROJECT" \
  -noP4 -platform=Android -cookflavor=ASTC \
  -clientconfig=Shipping -cook -stage -pak -package -unattended

ANDROID_PAKS="$WORKSHOP_DIR/Saved/StagedBuilds/Android_ASTC/ParadiddleWorkshop/Content/Paks"
[ -f "$ANDROID_PAKS/pakchunk20-Android_ASTC.pak" ] && cp "$ANDROID_PAKS/pakchunk20-Android_ASTC.pak" "$OUT_PAKS/ParadiddleAcademy_Quest.pak"
[ -f "$ANDROID_PAKS/pakchunk21-Android_ASTC.pak" ] && cp "$ANDROID_PAKS/pakchunk21-Android_ASTC.pak" "$OUT_PAKS/ParadiddleMultiplayer_Quest.pak"

echo "=== [5/5] Cooking & Packaging Windows (PCVR) ==="
if [ -d "$UE5_ROOT/Engine/Binaries/Win64" ]; then
  "$RUN_UAT" BuildCookRun \
    -project="$UPROJECT" \
    -noP4 -platform=Win64 \
    -clientconfig=Shipping -cook -stage -pak -package -unattended
  WIN_PAKS="$WORKSHOP_DIR/Saved/StagedBuilds/Windows/ParadiddleWorkshop/Content/Paks"
  [ -f "$WIN_PAKS/pakchunk20-Windows.pak" ] && cp "$WIN_PAKS/pakchunk20-Windows.pak" "$OUT_PAKS/ParadiddleAcademy_PCVR.pak"
  [ -f "$WIN_PAKS/pakchunk21-Windows.pak" ] && cp "$WIN_PAKS/pakchunk21-Windows.pak" "$OUT_PAKS/ParadiddleMultiplayer_PCVR.pak"
fi

echo ""
echo "DONE! Output .pak files in $OUT_PAKS:"
ls -lh "$OUT_PAKS"
