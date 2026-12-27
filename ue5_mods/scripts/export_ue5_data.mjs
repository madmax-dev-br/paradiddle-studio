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
    export const PT = COURSE_LESSONS.map((l) => getLocalizedLesson(l, 'pt'));
    export const EN = COURSE_LESSONS.map((l) => getLocalizedLesson(l, 'en'));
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
  const { PT, EN } = await loadLessons();
  fs.writeFileSync(path.join(ACAD_DT_DIR, 'DT_AcademyLessons_PT.json'), JSON.stringify(buildLessonRows(PT, 'pt'), null, 2));
  fs.writeFileSync(path.join(ACAD_DT_DIR, 'DT_AcademyLessons_EN.json'), JSON.stringify(buildLessonRows(EN, 'en'), null, 2));
  fs.writeFileSync(path.join(ACAD_DT_DIR, 'DT_AcademyQuizzes_PT.json'), JSON.stringify(buildQuizRows(PT), null, 2));
  fs.writeFileSync(path.join(ACAD_DT_DIR, 'DT_AcademyQuizzes_EN.json'), JSON.stringify(buildQuizRows(EN), null, 2));
  fs.writeFileSync(path.join(ACAD_DT_DIR, 'DT_AcademyPatterns.json'), JSON.stringify(buildPatternRows(PT), null, 2));

  // Customizable Multiplayer Presets DataTable for UE 5.4 ParadiddleMultiplayer Mod (Chunk 21)
  const mpPresets = [
    {
      Name: 'score_attack_classic',
      TitlePT: 'Batalha Pontuada (Clássica)',
      TitleEN: 'Classic Score Attack',
      MatchMode: 'score_attack',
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
      MaxPlayers: 8,
    },
    {
      Name: 'survival_5_lives',
      TitlePT: 'Sobrevivência (5 Vidas)',
      TitleEN: 'Survival (5 Lives)',
      MatchMode: 'survival',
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
      MaxPlayers: 8,
    },
    {
      Name: 'sudden_death_1_life',
      TitlePT: 'Morte Súbita (1 Erro = Fora)',
      TitleEN: 'Sudden Death (1 Miss = Out)',
      MatchMode: 'survival',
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
      MaxPlayers: 8,
    },
    {
      Name: 'coop_band_90',
      TitlePT: 'Co-op Banda Unida (Meta 90%)',
      TitleEN: 'Co-op Band Target (90% Accuracy)',
      MatchMode: 'coop_target',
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
      MaxPlayers: 8,
    },
    {
      Name: 'relay_tag_8bars',
      TitlePT: 'Revezamento (Passa a Baqueta 8 Comp.)',
      TitleEN: 'Relay Tag-Team (8-Bar Turns)',
      MatchMode: 'relay_tag',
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
      MaxPlayers: 4,
    },
    {
      Name: 'free_jam_duel_60s',
      TitlePT: 'Duelo Livre de Rudimentos (60s)',
      TitleEN: 'Free Jam Drum Duel (60s)',
      MatchMode: 'free_jam_duel',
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
      MaxPlayers: 8,
    },
  ];
  fs.writeFileSync(path.join(MP_DT_DIR, 'DT_MultiplayerPresets.json'), JSON.stringify(mpPresets, null, 2));

  console.log(`Exported UE 5.4 DataTables: ${PT.length} PT lessons, ${EN.length} EN lessons, ${mpPresets.length} MP presets!`);
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
