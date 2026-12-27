# Paradiddle Studio — Native Unreal Engine 5.4 `.pak` Mods (`ParadiddleWorkshop`)

Este diretório contém o projeto completo e automatizado para compilar **dois mods nativos `.pak`** compatíveis com o SDK oficial [`kasapoli/ParadiddleWorkshop`](https://github.com/kasapoli/ParadiddleWorkshop) (Unreal Engine 5.4) para **Meta Quest 2 / 3 / 3S (`Android_ASTC`)** e **PCVR (`Win64`)**:

| Mod | Chunk ID | ManagerActor | Descrição |
| --- | :---: | --- | --- |
| **`ParadiddleAcademy`** | `20` | `ParadiddleAcademyManagerActor` | Curso completo de bateria & partitura PAS (8 semanas, 24 aulas, 48 áudios reais ElevenLabs em PT-BR e Inglês, 48 quizzes e detecção ao vivo via `DrumHitDelegate` + `IsRightHand`). |
| **`ParadiddleMultiplayer`** | `21` | `ParadiddleMultiplayerManagerActor` | Multiplayer customizável direto dentro do VR usando `HttpBlueprint` nativo + `FRealtimeSongData` + `SongNoteHit` (5 modos: *Score Attack*, *Sobrevivência/Vidas*, *Morte Súbita*, *Co-op Banda*, *Revezamento* e *Duelo Livre*, com 18 regras configuráveis!). |

## Como compilar os `.pak` (1 comando)

### Pré-requisitos
1. **Unreal Engine 5.4** (Epic Games Launcher ou [Meta Fork UE 5.4](https://developers.meta.com/horizon/documentation/unreal/unreal-building-ue4-from-source/)) + Android SDK/NDK (para cookar Quest `Android_ASTC`).
2. **Node.js 20+**, **Git** e **FFmpeg** no `PATH`.

### Windows (PowerShell)
```powershell
.\ue5_mods\build_mods.ps1 -Ue5Root "C:\Program Files\Epic Games\UE_5.4"
```

### macOS / Linux (ou Docker oficial Epic `ghcr.io/epicgames/unreal-engine:dev-5.4`)
```bash
chmod +x ue5_mods/build_mods.sh
UE5_ROOT="/Users/Shared/Epic Games/UE_5.4" ./ue5_mods/build_mods.sh
```

O script executa automaticamente:
1. Baixa todas as **48 narrações reais ElevenLabs (24 PT-BR + 24 EN)** do Firebase Storage e converte para **WAV 44.1 kHz 16-bit PCM** (`ParadiddleAcademy/Audio/{PT,EN}`).
2. Clona a base oficial `kasapoli/ParadiddleWorkshop`.
3. Executa `ue5_mods/scripts/ue5_import_and_setup.py` dentro do `UnrealEditor-Cmd` para importar áudios, texturas, criar os `PrimaryAssetLabel` (Chunks `20` e `21`), os `ModManagerActor` Blueprints (`bHasSwitchableUI = true`) e os Widgets UMG 3D.
4. Cozinha (`BuildCookRun`) e exporta em `ue5_mods/dist_paks/`:
   - `ParadiddleAcademy_Quest.pak` / `ParadiddleAcademy_PCVR.pak`
   - `ParadiddleMultiplayer_Quest.pak` / `ParadiddleMultiplayer_PCVR.pak`

## Instalação no Meta Quest 2 / 3 / 3S ou PCVR
Basta arrastar qualquer `.pak` gerado para o app nativo **Paradiddle Studio Quest Sync (Rust)** ou copiar para:
- **Meta Quest:** `/sdcard/Paradiddle/Mods/<NomeDoMod>/<NomeDoMod>.pak`
- **PCVR:** `Documents/Paradiddle/Mods/<NomeDoMod>/<NomeDoMod>.pak`

Depois abra o Paradiddle VR → menu **Mods** → ative o mod desejado!
