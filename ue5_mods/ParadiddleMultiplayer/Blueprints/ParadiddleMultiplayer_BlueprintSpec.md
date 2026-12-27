# `ParadiddleMultiplayer` (Chunk 21) — Customizable In-VR Multiplayer Blueprint Spec

## Compulsory Assets (per `ParadiddleWorkshop`)
- `/Game/ParadiddleMultiplayer/ParadiddleMultiplayerDataAssetLabel` (`PrimaryAssetLabel`, `ChunkId = 21`, `CookRule = AlwaysCook`, `LabelAssetsInMyDirectory = true`)
- `/Game/ParadiddleMultiplayer/ParadiddleMultiplayerManagerActor` (Parent: `/Script/ModContent.ModManagerActor`, `bHasSwitchableUI = true`)
- `/Game/ParadiddleMultiplayer/DA_ParadiddleMultiplayerMain` (`UPDModMain`)
- Uses Paradiddle's built-in **`HttpBlueprint`** plugin (already enabled in `ParadiddleWorkshop.uproject` — zero C++ required!).

## `ParadiddleMultiplayerManagerActor` Event Wiring
1. **`InitMod_FromMain(PawnActor, UICollisionChannel)`**:
   - Spawns `WBP_MultiplayerLobby` (with `WBP_MultiplayerRulesEditor` tab for host) and compact `WBP_MultiplayerLiveHUD` above the highway.
   - Binds `ModCommunicationSubsystem` delegates:
     - `SongCreated(SongName, Artist, SongLength, Difficulty)` → notifies host/room when song is loaded
     - `SongNoteHit(IsNoteMissed)` → increments `LocalMissedNotes`; in `survival` mode immediately updates local `LivesRemaining = Rules.Lives - LocalMissedNotes` and calls `RequestSongPauseSwitchDelegate(true)` + shows Elimination banner if `LivesRemaining <= 0`!
     - `DrumHitDelegate(FModDrumHitStruct)` → in `free_jam_duel` mode counts live drum strikes, velocity consistency, and R/L alternation without needing a chart!
     - `SongFinished(FModSongResultData)` → sends `POST /finish` via `HttpBlueprint` with `{ roomCode, playerId, score, maxComboCount, accuracy, songName, difficulty }` and renders round podium / setlist champion!
2. **Customizable Rules Panel (`WBP_MultiplayerRulesEditor`)**:
   - Host selects any preset from `DT_MultiplayerPresets` OR customizes all 18 rules live (`matchMode`, `lives`, `suddenDeath`, `sharedTeamLives`, `targetAccuracy`, `targetScore`, `minAccuracyGate`, `relayBars`, `duelDurationSec`, `bestOfRounds`, `speedMultiplier`, `difficultyHandicap`, `requireSameDifficulty`, `fireModeBonusMultiplier`, `accuracyWeight`, `comboWeight`, `streakResetPenalty`, `syncCountdownSec`, `maxPlayers`, `allowMidJoin`).
   - Sends `POST /create` or `POST /config` via `HttpBlueprint` to `vrMultiplayer` Cloud Function.
3. **Live Heartbeat & Relay / Co-op Loop (Timer every `1.5s`)**:
   - Reads `FRealtimeSongData` (`CurrentScore`, `CurrentAccuracy`, `CurrentComboCount`, `IsFireModeOn`, `CurrentSongTime`).
   - Sends `POST /heartbeat` via `HttpBlueprint` and updates `WBP_MultiplayerLiveHUD` with the sorted leaderboard, `livesRemaining`, `eliminated` flags, `team.teamScore` / `team.teamAccuracy` (Co-op), and `team.activeRelayPlayerId` ("SEU TURNO NO PALCO!" highlight in Relay mode!).
4. **Synchronized Countdown (`startAtMs`)**:
   - Polling `GET /state?roomCode=XXXXXX` receives `serverNowMs` and `room.startAtMs`; local timer computes exact `Delay = (startAtMs - serverNowMs) / 1000.0`, counts `3..2..1..` on the 3D HUD, and unpauses the song via `RequestSongPauseSwitchDelegate(false)` in sync across all headsets!
