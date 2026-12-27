# `ParadiddleAcademy` (Chunk 20) — UE 5.4 Blueprint Architecture

## Compulsory Assets (per `ParadiddleWorkshop`)
- `/Game/ParadiddleAcademy/ParadiddleAcademyDataAssetLabel` (`PrimaryAssetLabel`, `ChunkId = 20`, `CookRule = AlwaysCook`, `LabelAssetsInMyDirectory = true`)
- `/Game/ParadiddleAcademy/ParadiddleAcademyManagerActor` (Parent: `/Script/ModContent.ModManagerActor`, `bHasSwitchableUI = true`)
- `/Game/ParadiddleAcademy/DA_ParadiddleAcademyMain` (`UPDModMain`)

## `ParadiddleAcademyManagerActor` Event Wiring
1. **`InitMod_FromMain(PawnActor, UICollisionChannel)`**:
   - Gets `ModCommunicationSubsystem` via `GetGameInstance -> GetSubsystem(UModCommunicationSubsystem)`.
   - Spawns a 3D floating Widget Actor (`WidgetComponent` hosting `WBP_AcademyMainMenu`) positioned `1.3m` in front of `PawnActor`, blocking `UICollisionChannel` so Paradiddle's VR laser interacts cleanly.
   - Binds delegates:
     - `DrumHitDelegate` (`FModDrumHitStruct`: `HitDrumActor`, `HitVelocity`, `IsRightHand`, `HitDrumColor`)
     - `SongNoteHit` (`bool IsNoteMissed`)
     - `SongFinished` (`FModSongResultData`: `Score`, `MaxComboCount`, `Accuracy`, `SongName`, `Difficulty`)
   - Loads `SG_AcademyProgress` (`USaveGame` with `XP`, `Level`, `StreakDays`, `LessonStarsMap`, `QuizPassedMap`, `PreferredLang`).
2. **`SwitchModUIActiveStatus_FromMain()`**:
   - Toggles visibility + laser collision of the floating 3D `WBP_AcademyMainMenu` panel inside VR.
3. **Interactive Sticking & Practice Evaluator (`OnModDrumHit`)**:
   - Looks up `ActiveDrums.Find(DrumHitData.HitDrumActor).DrumType` (`EModDrumType`).
   - Compares against next expected row in `DT_AcademyPatterns` for the active lesson:
     - Checks `DrumType == Row.DrumType` and timing window `<= 0.14s` (`PERFECT <= 0.07s`, `GOOD <= 0.14s`).
     - When `Row.RequiresHandCheck == true` (Week 4 Rudiments: Single, Double, Single Paradiddle `R-L-R-R L-R-L-L`), also validates `DrumHitData.IsRightHand == Row.ExpectedRightHand`!
   - Updates live 3D HUD (`PERFECT / GOOD / WRONG HAND / MISS`) and saves stars (`1..3`) + XP on completion!
4. **Audio & Language Switch (`PT-BR` ↔ `English`)**:
   - Reads `DT_AcademyLessons_PT` or `DT_AcademyLessons_EN` based on `PreferredLang`.
   - Plays embedded ElevenLabs `SoundWave` (`/Game/ParadiddleAcademy/Audio/{PT|EN}/SW_{LessonId}_{PT|EN}`) directly in-headset via `PlaySound2D` / spatialized `AudioComponent`!
   - Displays crisp PAS 5-Line Notation board (`T_PAS_Legend_{PT|EN}`) on `WBP_AcademySheetBoard`.
