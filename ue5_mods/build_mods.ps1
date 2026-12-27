#Requires -Version 5.1
param(
  [string]$Ue5Root = "C:\Program Files\Epic Games\UE_5.4",
  [string]$WorkshopDir = "$PSScriptRoot\.workshop_build"
)

$ErrorActionPreference = "Stop"
$ScriptDir = $PSScriptRoot
$UProject = Join-Path $WorkshopDir "ParadiddleWorkshop.uproject"
$OutPaks = Join-Path $ScriptDir "dist_paks"

Write-Host "=== [1/5] Downloading & converting all 48 ElevenLabs WAVs (PT-BR + EN) ==="
node "$ScriptDir\scripts\download_wav_assets.mjs"

Write-Host "=== [2/5] Ensuring ParadiddleWorkshop base project exists ==="
if (!(Test-Path $UProject)) {
  git clone --depth 1 https://github.com/kasapoli/ParadiddleWorkshop.git $WorkshopDir
}

$EditorCmd = Join-Path $Ue5Root "Engine\Binaries\Win64\UnrealEditor-Cmd.exe"
$RunUAT = Join-Path $Ue5Root "Engine\Build\BatchFiles\RunUAT.bat"
if (!(Test-Path $EditorCmd)) {
  throw "UnrealEditor-Cmd.exe not found at $EditorCmd. Pass -Ue5Root 'C:\Path\To\UE_5.4'"
}

Write-Host "=== [3/5] Running UE 5.4 Python Importer (Chunks 20 & 21) ==="
& $EditorCmd $UProject "-ExecutePythonScript=$ScriptDir\scripts\ue5_import_and_setup.py" -unattended -nop4 -nosplash -NullRHI

New-Item -ItemType Directory -Force -Path $OutPaks | Out-Null

Write-Host "=== [4/5] Cooking & Packaging Windows (PCVR) ==="
& $RunUAT BuildCookRun "-project=$UProject" -noP4 -platform=Win64 -clientconfig=Shipping -cook -stage -pak -package -unattended
$WinPaks = Join-Path $WorkshopDir "Saved\StagedBuilds\Windows\ParadiddleWorkshop\Content\Paks"
if (Test-Path "$WinPaks\pakchunk20-Windows.pak") { Copy-Item "$WinPaks\pakchunk20-Windows.pak" "$OutPaks\ParadiddleAcademy_PCVR.pak" -Force }
if (Test-Path "$WinPaks\pakchunk21-Windows.pak") { Copy-Item "$WinPaks\pakchunk21-Windows.pak" "$OutPaks\ParadiddleMultiplayer_PCVR.pak" -Force }

Write-Host "=== [5/5] Cooking & Packaging Android_ASTC (Meta Quest 2/3/3S) ==="
& $RunUAT BuildCookRun "-project=$UProject" -noP4 -platform=Android -cookflavor=ASTC -clientconfig=Shipping -cook -stage -pak -package -unattended
$QuestPaks = Join-Path $WorkshopDir "Saved\StagedBuilds\Android_ASTC\ParadiddleWorkshop\Content\Paks"
if (Test-Path "$QuestPaks\pakchunk20-Android_ASTC.pak") { Copy-Item "$QuestPaks\pakchunk20-Android_ASTC.pak" "$OutPaks\ParadiddleAcademy_Quest.pak" -Force }
if (Test-Path "$QuestPaks\pakchunk21-Android_ASTC.pak") { Copy-Item "$QuestPaks\pakchunk21-Android_ASTC.pak" "$OutPaks\ParadiddleMultiplayer_Quest.pak" -Force }

Write-Host "`nDONE! Ready-to-install .pak files:"
Get-ChildItem $OutPaks
