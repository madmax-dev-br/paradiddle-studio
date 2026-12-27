# `ParadiddleMultiplayer` (Chunk 21) — 6-Player & 10-Arena In-VR Multiplayer Blueprint Spec

## Compulsory Assets (per `ParadiddleWorkshop`)
- `/Game/ParadiddleMultiplayer/ParadiddleMultiplayerDataAssetLabel` (`PrimaryAssetLabel`, `ChunkId = 21`, `CookRule = AlwaysCook`, `LabelAssetsInMyDirectory = true`)
- `/Game/ParadiddleMultiplayer/ParadiddleMultiplayerManagerActor` (Parent: `/Script/ModContent.ModManagerActor`, `bHasSwitchableUI = true`)
- `/Game/ParadiddleMultiplayer/DA_ParadiddleMultiplayerMain` (`UPDModMain`)
- Uses Paradiddle's built-in **`HttpBlueprint`** plugin (already enabled in `ParadiddleWorkshop.uproject` — zero C++ required!).

## 10 Built-In 3D Multiplayer Arenas (`/Game/ParadiddleMultiplayer/Arenas/`)
Driven by `DT_MultiplayerArenas.json` (each row specifies skybox gradient, fog, primary/secondary DMX lights, acoustic reverb profile, weather FX, and 6-player UE centimeter slot transforms):
1. `BP_Arena_StadiumShow` (`stadium_show`) — Rock Stadium Show with PA stacks, LED wall, DMX beams, crowd wave & pyro jets
2. `BP_Arena_FestivalSunset` (`festival_sunset`) — Open-Air Sunset Festival surrounded by hills & warm golden shafts
3. `BP_Arena_DeepSpace` (`deep_space_station`) — Orbital Glass Observation Deck above rotating Earth & 360° starfield
4. `BP_Arena_MarsOutpost` (`mars_outpost`) — Martian Red Crater Plateau with geodesic habitat domes, Phobos & Deimos moons & red dust
5. `BP_Arena_CyberpunkRooftop` (`cyberpunk_rooftop`) — Rain-slicked megacity helipad with neon skyscrapers & magenta/cyan lasers
6. `BP_Arena_VolcanoObsidian` (`volcano_obsidian`) — Obsidian basalt stage above glowing molten lava & rising embers
7. `BP_Arena_JazzClub` (`jazz_club_lounge`) — Intimate underground mahogany & brick lounge with warm Edison pendant bulbs
8. `BP_Arena_NordicAurora` (`nordic_aurora`) — Arctic ice stage framed by snow peaks & shimmering Aurora Borealis ribbons
9. `BP_Arena_DesertCanyon` (`desert_canyon`) — Red Rock natural amphitheater canyon under starry twilight
10. `BP_Arena_SynthwaveGrid` (`synthwave_grid`) — Infinite 80s neon perspective grid with segmented retro sunset sun & wireframe mountains

## 6 Simultaneous VR Drummer Slots (`slotIndex: 0..5`)
- Supports **2 to 6 simultaneous players** (`maxPlayers <= 6`).
- Host chooses any of **4 Stage Formations** (`semicircle`, `face_off` 3v3, `concert_line`, `circle_360`); `ParadiddleMultiplayerManagerActor` spawns a lightweight remote VR drummer avatar + glowing riser pad + animated drumsticks at each occupied player's `slotIndex` transform from `DT_MultiplayerArenas` (converted to Unreal cm).
- Each drummer's riser reacts live to `isFireMode` (pyro flame aura), `activeRelayPlayerId` (cyan spotlight beam), and `eliminated` (crimson strobe).

## `ParadiddleMultiplayerManagerActor` Event Wiring
1. **`InitMod_FromMain(PawnActor, UICollisionChannel)`**:
   - Spawns `WBP_MultiplayerLobby`, `WBP_MultiplayerArenaPicker`, `WBP_MultiplayerRulesEditor`, and compact `WBP_MultiplayerLiveHUD` above the highway.
   - Binds `ModCommunicationSubsystem` delegates:
     - `SongCreated(SongName, Artist, SongLength, Difficulty)` → notifies room & configures BPM beat-sync for DMX lasers/pyro
     - `SongNoteHit(IsNoteMissed)` → updates local `LivesRemaining = Rules.Lives - LocalMissedNotes`; pauses & shows Elimination banner if `LivesRemaining <= 0` in `survival` mode
     - `DrumHitDelegate(FModDrumHitStruct)` → drives live drumstick animations and counts strikes in `free_jam_duel` mode
     - `SongFinished(FModSongResultData)` → sends `POST /finish` via `HttpBlueprint` and renders round podium
2. **Customizable Arena & Rules Panel**:
   - Host selects any of the **10 Arenas**, **4 Stage Formations**, **DMX Lighting Mood**, **Time of Day**, **Pyro / Lasers FX**, **Crowd Intensity**, plus any of the **5 Match Modes & 18 Match Rules**, then pushes `POST /create` or `POST /config` to `vrMultiplayer`.
3. **Live Heartbeat & Synchronized Countdown (`1.5s` poll)**:
   - Reads `FRealtimeSongData` and posts `POST /heartbeat` to `vrMultiplayer`.
   - Applies `room.rules.arenaId`, `stageFormation`, `lightingMood`, `timeOfDay`, `stageFxPyro`, `stageFxLasers`, and `crowdIntensity` live across all 6 connected headsets.
   - Synchronizes round start via `Delay = (startAtMs - serverNowMs) / 1000.0` + `RequestSongPauseSwitchDelegate(false)`.
