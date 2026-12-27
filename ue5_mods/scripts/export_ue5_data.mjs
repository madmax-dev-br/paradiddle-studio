import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';

const REPO_ROOT = '/Users/raphaelcastro/.gemini/antigravity/scratch/ParadidleCreator';
const UE5_ROOT = path.join(REPO_ROOT, 'ue5_mods');
const ACAD_DT_DIR = path.join(UE5_ROOT, 'ParadiddleAcademy/DataTables');
const MP_DT_DIR = path.join(UE5_ROOT, 'ParadiddleMultiplayer/DataTables');
const MP_CFG_DIR = path.join(UE5_ROOT, 'ParadiddleMultiplayer/Config');
const TMP_DIR = '/Users/raphaelcastro/.gemini/antigravity/brain/bd658a94-b88c-4b60-aa0d-1d7d0efd16a0/scratch/ue5_gen';

fs.mkdirSync(ACAD_DT_DIR, { recursive: true });
fs.mkdirSync(MP_DT_DIR, { recursive: true });
fs.mkdirSync(MP_CFG_DIR, { recursive: true });
fs.mkdirSync(TMP_DIR, { recursive: true });

// Exact EModDrumType mapping from Plugins/ModContent/Source/ModContent/Public/ModDataTypes.h
const CANONICAL_TO_EMOD_DRUM_TYPE = {
  kick: 'Kick',
  snare: 'Snare',
  hihat: 'HiHat',
  hihat_open: 'HiHat',
  tom1: 'Tom1',
  tom2: 'Tom2',
  floortom: 'FloorTom',
  crash15: 'Crash15',
  crash17: 'Crash17',
  ride17: 'Ride17',
  ride20: 'Ride20',
};

async function loadLessons() {
  const esbuildBin = path.join(REPO_ROOT, 'frontend/node_modules/.bin/esbuild');
  const entry = `
    import { COURSE_LESSONS } from '${REPO_ROOT}/frontend/src/data/drumCourse.ts';
    import { getLocalizedLesson } from '${REPO_ROOT}/frontend/src/data/drumCourseEn.ts';
    import { MULTIPLAYER_ARENAS, computeStageSlotTransforms } from '${REPO_ROOT}/frontend/src/data/multiplayerArenas.ts';
    export const PT = COURSE_LESSONS.map((l) => getLocalizedLesson(l, 'pt'));
    export const EN = COURSE_LESSONS.map((l) => getLocalizedLesson(l, 'en'));
    export { MULTIPLAYER_ARENAS, computeStageSlotTransforms };
  `;
  const entryFile = path.join(TMP_DIR, 'ue5_export_entry.ts');
  const bundleFile = path.join(TMP_DIR, 'ue5_export_bundle.mjs');
  fs.writeFileSync(entryFile, entry);
  execFileSync(esbuildBin, [entryFile, '--bundle', '--format=esm', '--platform=node', `--outfile=${bundleFile}`]);
  return await import(`file://${bundleFile}?t=${Date.now()}`);
}

function buildLessonRows(lessons, lang) {
  const langUpper = lang.toUpperCase();
  return lessons.map((l, idx) => ({
    Name: l.id,
    LessonIndex: idx + 1,
    Week: l.week,
    LessonNumber: l.lessonNum,
    WeekTitle: l.weekTitle,
    Title: l.title,
    Subtitle: l.subtitle,
    DifficultyLabel: l.levelLabel,
    BPM: l.bpm,
    Bars: l.bars,
    DurationSeconds: l.durationSec,
    VoiceAudioAsset: `/Game/ParadiddleAcademy/Audio/${langUpper}/SW_${l.id}_${langUpper}`,
    SheetTextureAsset: `/Game/ParadiddleAcademy/Textures/T_PAS_Legend_${langUpper}`,
    NarrationScript: l.narrationScript,
    StickingSummary: l.sticking.map((s) => `${s.count}:${s.hand}`).join(' | '),
    TechniqueTip: l.theoryCards.find((c) => c.kind === 'technique')?.body || '',
    NotationTip: l.theoryCards.find((c) => c.kind === 'notation')?.body || '',
    VRTip: l.theoryCards.find((c) => c.kind === 'vr_tip')?.body || '',
    FocusDrumTypes: l.focusPieces.map((p) => CANONICAL_TO_EMOD_DRUM_TYPE[p] || 'Other'),
    TotalNotes: l.events.length,
  }));
}

function buildQuizRows(lessons) {
  const rows = [];
  for (const l of lessons) {
    for (const q of l.quiz) {
      rows.push({
        Name: q.id,
        LessonId: l.id,
        Week: l.week,
        Question: q.question,
        OptionA: q.options[0] || '',
        OptionB: q.options[1] || '',
        OptionC: q.options[2] || '',
        OptionD: q.options[3] || '',
        CorrectIndex: q.correctIndex,
        Explanation: q.explanation,
      });
    }
  }
  return rows;
}

function buildPatternRows(lessons) {
  const rows = [];
  for (const l of lessons) {
    const leadInSec = (60 / l.bpm) * 2;
    l.events.forEach((ev, idx) => {
      const drumType = CANONICAL_TO_EMOD_DRUM_TYPE[ev.instrument] || 'Snare';
      // Determine expected hand (for FModDrumHitStruct.IsRightHand live sticking verification!)
      const isRightHand =
        drumType === 'HiHat' ||
        drumType === 'Ride17' ||
        drumType === 'Ride20' ||
        drumType === 'Crash17' ||
        drumType === 'FloorTom' ||
        drumType === 'Tom2' ||
        (drumType === 'Snare' && idx % 2 === 0);
      rows.push({
        Name: `${l.id}_n${String(idx).padStart(3, '0')}`,
        LessonId: l.id,
        NoteOrder: idx,
        TimeSeconds: Number(Math.max(0, ev.time - leadInSec).toFixed(4)),
        DrumType: drumType,
        TargetVelocity: Number(((ev.velocity || 108) / 127).toFixed(3)),
        ExpectedRightHand: isRightHand,
        RequiresHandCheck: l.week === 4, // Strict R/L sticking check on Rudiments Week!
      });
    });
  }
  return rows;
}

async function main() {
  const { PT, EN, MULTIPLAYER_ARENAS, computeStageSlotTransforms } = await loadLessons();
  fs.writeFileSync(path.join(ACAD_DT_DIR, 'DT_AcademyLessons_PT.json'), JSON.stringify(buildLessonRows(PT, 'pt'), null, 2));
  fs.writeFileSync(path.join(ACAD_DT_DIR, 'DT_AcademyLessons_EN.json'), JSON.stringify(buildLessonRows(EN, 'en'), null, 2));
  fs.writeFileSync(path.join(ACAD_DT_DIR, 'DT_AcademyQuizzes_PT.json'), JSON.stringify(buildQuizRows(PT), null, 2));
  fs.writeFileSync(path.join(ACAD_DT_DIR, 'DT_AcademyQuizzes_EN.json'), JSON.stringify(buildQuizRows(EN), null, 2));
  fs.writeFileSync(path.join(ACAD_DT_DIR, 'DT_AcademyPatterns.json'), JSON.stringify(buildPatternRows(PT), null, 2));

  // 10 Epic 3D Multiplayer Arenas DataTable (with 6-player UE cm slot coordinates!)
  const formations = ['semicircle', 'face_off', 'concert_line', 'circle_360'];
  const toUeSlots = (form) =>
    computeStageSlotTransforms(form, 6).map((s, idx) => ({
      SlotIndex: idx,
      LocationCm: {
        X: Math.round(s.z * 100),
        Y: Math.round(s.x * 100),
        Z: Math.round(s.y * 100),
      },
      YawDeg: Math.round((s.rotY * 180) / Math.PI),
    }));

  const arenaRows = MULTIPLAYER_ARENAS.map((a, idx) => ({
    Name: a.id,
    ArenaIndex: idx + 1,
    TitlePT: a.namePt,
    TitleEN: a.nameEn,
    Category: a.category,
    DescriptionPT: a.shortDesc,
    AcousticProfile: a.acousticProfile,
    SkyTopHex: a.skyTop,
    SkyHorizonHex: a.skyHorizon,
    FogHex: a.fogColor,
    PrimaryAccentHex: a.primaryAccent,
    SecondaryAccentHex: a.secondaryAccent,
    FloorHex: a.floorColor,
    DefaultTimeOfDay: a.defaultTimeOfDay,
    LevelAssetPath: a.ue5LevelPath,
    WeatherLabel: a.supportsWeather || '',
    MaxSimultaneousPlayers: 6,
    FormationsCm: Object.fromEntries(formations.map((f) => [f, toUeSlots(f)])),
  }));
  fs.writeFileSync(path.join(MP_DT_DIR, 'DT_MultiplayerArenas.json'), JSON.stringify(arenaRows, null, 2));

  // Customizable Multiplayer Presets DataTable for UE 5.4 ParadiddleMultiplayer Mod (Chunk 21, Max 6 Players)
  const mpPresets = [
    {
      Name: 'score_attack_classic',
      TitlePT: 'Batalha Pontuada · Estádio',
      TitleEN: 'Classic Stadium Score Attack',
      MatchMode: 'score_attack',
      ArenaId: 'stadium_show',
      StageFormation: 'semicircle',
      LightingMood: 'auto',
      TimeOfDay: 'auto',
      StageFxPyro: true,
      StageFxLasers: true,
      CrowdIntensity: 85,
      Lives: 5,
      SuddenDeath: false,
      SharedTeamLives: false,
      TargetAccuracy: 85,
      TargetScore: 150000,
      MinAccuracyGate: 0,
      RelayBars: 8,
      DuelDurationSec: 60,
      BestOfRounds: 3,
      SpeedMultiplier: 1.0,
      DifficultyHandicap: true,
      RequireSameDifficulty: false,
      FireModeBonusMultiplier: 1.25,
      AccuracyWeight: 40,
      ComboWeight: 20,
      StreakResetPenalty: 0,
      SyncCountdownSec: 5,
      MaxPlayers: 6,
    },
    {
      Name: 'survival_5_lives',
      TitlePT: 'Sobrevivência · Vulcão (5 Vidas)',
      TitleEN: 'Volcano Survival (5 Lives)',
      MatchMode: 'survival',
      ArenaId: 'volcano_obsidian',
      StageFormation: 'circle_360',
      LightingMood: 'crimson_metal',
      TimeOfDay: 'night',
      StageFxPyro: true,
      StageFxLasers: true,
      CrowdIntensity: 70,
      Lives: 5,
      SuddenDeath: false,
      SharedTeamLives: false,
      TargetAccuracy: 80,
      TargetScore: 0,
      MinAccuracyGate: 70,
      RelayBars: 8,
      DuelDurationSec: 60,
      BestOfRounds: 1,
      SpeedMultiplier: 1.0,
      DifficultyHandicap: false,
      RequireSameDifficulty: true,
      FireModeBonusMultiplier: 1.0,
      AccuracyWeight: 20,
      ComboWeight: 10,
      StreakResetPenalty: 150,
      SyncCountdownSec: 5,
      MaxPlayers: 6,
    },
    {
      Name: 'sudden_death_1_life',
      TitlePT: 'Morte Súbita · Colônia em Marte',
      TitleEN: 'Mars Sudden Death (1 Miss = Out)',
      MatchMode: 'survival',
      ArenaId: 'mars_outpost',
      StageFormation: 'face_off',
      LightingMood: 'auto',
      TimeOfDay: 'sunset',
      StageFxPyro: true,
      StageFxLasers: true,
      CrowdIntensity: 40,
      Lives: 1,
      SuddenDeath: true,
      SharedTeamLives: false,
      TargetAccuracy: 95,
      TargetScore: 0,
      MinAccuracyGate: 0,
      RelayBars: 8,
      DuelDurationSec: 60,
      BestOfRounds: 3,
      SpeedMultiplier: 1.1,
      DifficultyHandicap: false,
      RequireSameDifficulty: true,
      FireModeBonusMultiplier: 1.5,
      AccuracyWeight: 50,
      ComboWeight: 30,
      StreakResetPenalty: 500,
      SyncCountdownSec: 5,
      MaxPlayers: 6,
    },
    {
      Name: 'coop_band_90',
      TitlePT: 'Co-op Banda · Festival Pôr do Sol',
      TitleEN: 'Open-Air Festival Co-op (90% Accuracy)',
      MatchMode: 'coop_target',
      ArenaId: 'festival_sunset',
      StageFormation: 'concert_line',
      LightingMood: 'gold_concert',
      TimeOfDay: 'sunset',
      StageFxPyro: true,
      StageFxLasers: true,
      CrowdIntensity: 95,
      Lives: 10,
      SuddenDeath: false,
      SharedTeamLives: true,
      TargetAccuracy: 90,
      TargetScore: 250000,
      MinAccuracyGate: 0,
      RelayBars: 8,
      DuelDurationSec: 60,
      BestOfRounds: 1,
      SpeedMultiplier: 1.0,
      DifficultyHandicap: true,
      RequireSameDifficulty: false,
      FireModeBonusMultiplier: 1.35,
      AccuracyWeight: 50,
      ComboWeight: 25,
      StreakResetPenalty: 0,
      SyncCountdownSec: 5,
      MaxPlayers: 6,
    },
    {
      Name: 'relay_tag_8bars',
      TitlePT: 'Revezamento · Estação Espacial',
      TitleEN: 'Deep Space Relay (8-Bar Turns)',
      MatchMode: 'relay_tag',
      ArenaId: 'deep_space_station',
      StageFormation: 'circle_360',
      LightingMood: 'arctic_ice',
      TimeOfDay: 'night',
      StageFxPyro: false,
      StageFxLasers: true,
      CrowdIntensity: 0,
      Lives: 5,
      SuddenDeath: false,
      SharedTeamLives: false,
      TargetAccuracy: 85,
      TargetScore: 150000,
      MinAccuracyGate: 0,
      RelayBars: 8,
      DuelDurationSec: 60,
      BestOfRounds: 1,
      SpeedMultiplier: 1.0,
      DifficultyHandicap: true,
      RequireSameDifficulty: false,
      FireModeBonusMultiplier: 1.25,
      AccuracyWeight: 40,
      ComboWeight: 25,
      StreakResetPenalty: 0,
      SyncCountdownSec: 5,
      MaxPlayers: 6,
    },
    {
      Name: 'free_jam_duel_60s',
      TitlePT: 'Duelo Livre · Cyberpunk Neon',
      TitleEN: 'Cyberpunk Free Jam Duel (60s)',
      MatchMode: 'free_jam_duel',
      ArenaId: 'cyberpunk_rooftop',
      StageFormation: 'face_off',
      LightingMood: 'neon_pulse',
      TimeOfDay: 'night',
      StageFxPyro: true,
      StageFxLasers: true,
      CrowdIntensity: 60,
      Lives: 5,
      SuddenDeath: false,
      SharedTeamLives: false,
      TargetAccuracy: 85,
      TargetScore: 0,
      MinAccuracyGate: 0,
      RelayBars: 4,
      DuelDurationSec: 60,
      BestOfRounds: 3,
      SpeedMultiplier: 1.0,
      DifficultyHandicap: false,
      RequireSameDifficulty: false,
      FireModeBonusMultiplier: 1.0,
      AccuracyWeight: 50,
      ComboWeight: 50,
      StreakResetPenalty: 0,
      SyncCountdownSec: 4,
      MaxPlayers: 6,
    },
  ];
  fs.writeFileSync(path.join(MP_DT_DIR, 'DT_MultiplayerPresets.json'), JSON.stringify(mpPresets, null, 2));

  console.log(`Exported UE 5.4 DataTables: ${PT.length} PT lessons, ${EN.length} EN lessons, ${arenaRows.length} arenas (6 slots each), ${mpPresets.length} MP presets!`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
