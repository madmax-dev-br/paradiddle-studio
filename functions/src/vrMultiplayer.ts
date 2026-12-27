import * as crypto from 'crypto';
import { FieldValue, Firestore, Timestamp } from 'firebase-admin/firestore';
import { Request, Response } from 'express';
import { assertCleanCommunityText } from './moderation';
import { enforceRateLimits, getHashedClientIp, sha256Short } from './rateLimit';

/**
 * Plain JSON HTTP REST API for the Paradiddle VR Unreal Engine 5.4 Multiplayer Mod (`HttpBlueprint`)
 * AND the Paradiddle Studio Web Multiplayer Mod Configurator.
 *
 * Supports 5 fully customizable in-VR match modes:
 * - score_attack   : Weighted Score / Accuracy / Combo battle with optional difficulty handicap
 * - survival       : Elimination mode with N lives (1 = Sudden Death), misses subtract lives
 * - coop_target    : Shared band pool aiming at a collective accuracy / score goal (+ shared lives)
 * - relay_tag      : Tag-team turns switching active drummer every N bars
 * - free_jam_duel  : No-song free drum duel using FModDrumHitStruct (BPM / hit count / consistency)
 */

export type VrMatchMode =
  | 'score_attack'
  | 'survival'
  | 'coop_target'
  | 'relay_tag'
  | 'free_jam_duel';

export type VrArenaId =
  | 'stadium_show'
  | 'festival_sunset'
  | 'deep_space_station'
  | 'mars_outpost'
  | 'cyberpunk_rooftop'
  | 'volcano_obsidian'
  | 'jazz_club_lounge'
  | 'nordic_aurora'
  | 'desert_canyon'
  | 'synthwave_grid';

export type VrStageFormation = 'semicircle' | 'face_off' | 'concert_line' | 'circle_360';
export type VrLightingMood = 'auto' | 'neon_pulse' | 'gold_concert' | 'crimson_metal' | 'arctic_ice';
export type VrTimeOfDay = 'auto' | 'day' | 'sunset' | 'night';

export interface CustomMatchRules {
  matchMode: VrMatchMode;
  lives: number; // 1..20 (used in survival & optional coop)
  suddenDeath: boolean; // shortcut for 1 life / instant elimination on miss
  sharedTeamLives: boolean; // for coop_target
  targetAccuracy: number; // 50..100% (used in coop_target & min accuracy gate)
  targetScore: number; // 0..2000000 (used in coop_target)
  minAccuracyGate: number; // 0 = disabled, or 50..95% (eliminates below threshold after 10 notes)
  relayBars: number; // 4 | 8 | 16 (used in relay_tag)
  duelDurationSec: number; // 30 | 60 | 120 (used in free_jam_duel)
  bestOfRounds: number; // 1 | 3 | 5
  speedMultiplier: number; // 0.75..1.5
  difficultyHandicap: boolean; // scales score multiplier by Easy/Med/Hard/Expert
  requireSameDifficulty: boolean;
  fireModeBonusMultiplier: number; // 1.0..2.0
  accuracyWeight: number; // 0..100 (for score_attack weighted ranking)
  comboWeight: number; // 0..100
  streakResetPenalty: number; // 0..500 pts subtracted on miss
  syncCountdownSec: number; // 3..10
  maxPlayers: number; // 2..6 simultaneous drummers
  allowMidJoin: boolean;
  // Stage & 3D VR Environment customization (10 arenas + stage FX)
  arenaId: VrArenaId;
  stageFormation: VrStageFormation;
  lightingMood: VrLightingMood;
  timeOfDay: VrTimeOfDay;
  stageFxPyro: boolean;
  stageFxLasers: boolean;
  crowdIntensity: number; // 0..100
}

export const DEFAULT_CUSTOM_RULES: CustomMatchRules = {
  matchMode: 'score_attack',
  lives: 5,
  suddenDeath: false,
  sharedTeamLives: false,
  targetAccuracy: 85,
  targetScore: 150000,
  minAccuracyGate: 0,
  relayBars: 8,
  duelDurationSec: 60,
  bestOfRounds: 3,
  speedMultiplier: 1.0,
  difficultyHandicap: true,
  requireSameDifficulty: false,
  fireModeBonusMultiplier: 1.25,
  accuracyWeight: 40,
  comboWeight: 20,
  streakResetPenalty: 0,
  syncCountdownSec: 5,
  maxPlayers: 6,
  allowMidJoin: true,
  arenaId: 'stadium_show',
  stageFormation: 'semicircle',
  lightingMood: 'auto',
  timeOfDay: 'auto',
  stageFxPyro: true,
  stageFxLasers: true,
  crowdIntensity: 85,
};

const VALID_MODES = new Set<VrMatchMode>([
  'score_attack',
  'survival',
  'coop_target',
  'relay_tag',
  'free_jam_duel',
]);
const VALID_ARENAS = new Set<VrArenaId>([
  'stadium_show',
  'festival_sunset',
  'deep_space_station',
  'mars_outpost',
  'cyberpunk_rooftop',
  'volcano_obsidian',
  'jazz_club_lounge',
  'nordic_aurora',
  'desert_canyon',
  'synthwave_grid',
]);
const VALID_FORMATIONS = new Set<VrStageFormation>([
  'semicircle',
  'face_off',
  'concert_line',
  'circle_360',
]);
const VALID_LIGHTING = new Set<VrLightingMood>([
  'auto',
  'neon_pulse',
  'gold_concert',
  'crimson_metal',
  'arctic_ice',
]);
const VALID_TIME_OF_DAY = new Set<VrTimeOfDay>(['auto', 'day', 'sunset', 'night']);
const VALID_DIFFS = new Set(['Easy', 'Medium', 'Hard', 'Expert']);
const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ROOM_TTL_MS = 6 * 60 * 60 * 1000;
const ONE_MINUTE_MS = 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;

const DIFFICULTY_HANDICAP_FACTOR: Record<string, number> = {
  Easy: 1.35,
  Medium: 1.18,
  Hard: 1.08,
  Expert: 1.0,
};

function clampNum(v: unknown, min: number, max: number, fallback: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.max(min, Math.min(max, n));
}

function stripCtrl(s: unknown, maxLen: number, fallback = ''): string {
  if (typeof s !== 'string') return fallback;
  const clean = s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  return clean.slice(0, maxLen) || fallback;
}

function normalizeRules(raw: unknown, base: CustomMatchRules = DEFAULT_CUSTOM_RULES): CustomMatchRules {
  const obj = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const matchMode =
    typeof obj.matchMode === 'string' && VALID_MODES.has(obj.matchMode as VrMatchMode)
      ? (obj.matchMode as VrMatchMode)
      : base.matchMode;
  const suddenDeath = obj.suddenDeath === undefined ? base.suddenDeath : Boolean(obj.suddenDeath);
  const rawLives = Math.round(clampNum(obj.lives, 1, 20, base.lives));
  const lives = suddenDeath ? 1 : rawLives;

  const rawRelay = Math.round(clampNum(obj.relayBars, 2, 32, base.relayBars));
  const relayBars = [2, 4, 8, 16, 32].includes(rawRelay) ? rawRelay : 8;

  const rawBestOf = Math.round(clampNum(obj.bestOfRounds, 1, 5, base.bestOfRounds));
  const bestOfRounds = rawBestOf <= 1 ? 1 : rawBestOf <= 3 ? 3 : 5;

  const arenaId =
    typeof obj.arenaId === 'string' && VALID_ARENAS.has(obj.arenaId as VrArenaId)
      ? (obj.arenaId as VrArenaId)
      : base.arenaId;
  const stageFormation =
    typeof obj.stageFormation === 'string' &&
    VALID_FORMATIONS.has(obj.stageFormation as VrStageFormation)
      ? (obj.stageFormation as VrStageFormation)
      : base.stageFormation;
  const lightingMood =
    typeof obj.lightingMood === 'string' && VALID_LIGHTING.has(obj.lightingMood as VrLightingMood)
      ? (obj.lightingMood as VrLightingMood)
      : base.lightingMood;
  const timeOfDay =
    typeof obj.timeOfDay === 'string' && VALID_TIME_OF_DAY.has(obj.timeOfDay as VrTimeOfDay)
      ? (obj.timeOfDay as VrTimeOfDay)
      : base.timeOfDay;

  return {
    matchMode,
    lives,
    suddenDeath,
    sharedTeamLives:
      obj.sharedTeamLives === undefined ? base.sharedTeamLives : Boolean(obj.sharedTeamLives),
    targetAccuracy: Math.round(clampNum(obj.targetAccuracy, 50, 100, base.targetAccuracy)),
    targetScore: Math.round(clampNum(obj.targetScore, 0, 2_000_000, base.targetScore)),
    minAccuracyGate: Math.round(clampNum(obj.minAccuracyGate, 0, 95, base.minAccuracyGate)),
    relayBars,
    duelDurationSec: Math.round(clampNum(obj.duelDurationSec, 15, 300, base.duelDurationSec)),
    bestOfRounds,
    speedMultiplier: Number(clampNum(obj.speedMultiplier, 0.75, 1.5, base.speedMultiplier).toFixed(2)),
    difficultyHandicap:
      obj.difficultyHandicap === undefined
        ? base.difficultyHandicap
        : Boolean(obj.difficultyHandicap),
    requireSameDifficulty:
      obj.requireSameDifficulty === undefined
        ? base.requireSameDifficulty
        : Boolean(obj.requireSameDifficulty),
    fireModeBonusMultiplier: Number(
      clampNum(obj.fireModeBonusMultiplier, 1.0, 2.0, base.fireModeBonusMultiplier).toFixed(2),
    ),
    accuracyWeight: Math.round(clampNum(obj.accuracyWeight, 0, 100, base.accuracyWeight)),
    comboWeight: Math.round(clampNum(obj.comboWeight, 0, 100, base.comboWeight)),
    streakResetPenalty: Math.round(clampNum(obj.streakResetPenalty, 0, 500, base.streakResetPenalty)),
    syncCountdownSec: Math.round(clampNum(obj.syncCountdownSec, 3, 10, base.syncCountdownSec)),
    maxPlayers: Math.round(clampNum(obj.maxPlayers, 2, 6, base.maxPlayers)),
    allowMidJoin: obj.allowMidJoin === undefined ? base.allowMidJoin : Boolean(obj.allowMidJoin),
    arenaId,
    stageFormation,
    lightingMood,
    timeOfDay,
    stageFxPyro: obj.stageFxPyro === undefined ? base.stageFxPyro : Boolean(obj.stageFxPyro),
    stageFxLasers: obj.stageFxLasers === undefined ? base.stageFxLasers : Boolean(obj.stageFxLasers),
    crowdIntensity: Math.round(clampNum(obj.crowdIntensity, 0, 100, base.crowdIntensity)),
  };
}

function generateRoomCode(): string {
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  }
  return out;
}

function cleanRoomCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const c = raw.trim().toUpperCase();
  return /^[A-Z0-9]{6}$/.test(c) ? c : null;
}

function sanitizeIdList(raw: unknown, maxLen: number): string[] {
  if (!Array.isArray(raw)) return [];
  const out: string[] = [];
  for (const item of raw) {
    if (typeof item === 'string' && /^[A-Za-z0-9_-]{2,80}$/.test(item.trim())) {
      const clean = item.trim();
      if (!out.includes(clean)) out.push(clean);
      if (out.length >= maxLen) break;
    }
  }
  return out;
}

function computeEffectiveScore(
  rawScore: number,
  accuracy: number,
  maxCombo: number,
  missedNotes: number,
  isFireMode: boolean,
  difficulty: string,
  rules: CustomMatchRules,
): number {
  let effective = rawScore;
  if (rules.difficultyHandicap) {
    effective *= DIFFICULTY_HANDICAP_FACTOR[difficulty] ?? 1.0;
  }
  if (isFireMode && rules.fireModeBonusMultiplier > 1.0) {
    effective *= rules.fireModeBonusMultiplier;
  }
  if (rules.accuracyWeight > 0) {
    effective += accuracy * rules.accuracyWeight * 4;
  }
  if (rules.comboWeight > 0) {
    effective += maxCombo * rules.comboWeight * 2;
  }
  if (rules.streakResetPenalty > 0 && missedNotes > 0) {
    effective = Math.max(0, effective - missedNotes * rules.streakResetPenalty);
  }
  return Math.max(0, Math.min(5_000_000, Math.round(effective)));
}

function buildCompactRoomState(
  roomData: Record<string, unknown>,
  playerDocs: Array<Record<string, unknown>>,
) {
  const rules = normalizeRules(roomData.rules);
  const players = playerDocs
    .map((p, idx) => ({
      playerId: String(p.playerId || ''),
      slotIndex: Number.isFinite(Number(p.slotIndex)) ? Math.max(0, Math.min(5, Number(p.slotIndex))) : idx % 6,
      displayName: String(p.displayName || 'Drummer'),
      platform: String(p.platform || 'quest'),
      difficulty: String(p.difficulty || 'Expert'),
      isHost: Boolean(p.isHost),
      ready: Boolean(p.ready),
      rawScore: Number(p.rawScore || p.score || 0),
      effectiveScore: Number(p.effectiveScore || p.score || 0),
      accuracy: Number(p.accuracy ?? 100),
      combo: Number(p.combo || 0),
      maxCombo: Number(p.maxCombo || 0),
      missedNotes: Number(p.missedNotes || p.miss || 0),
      drumHits: Number(p.drumHits || 0),
      isFireMode: Boolean(p.isFireMode),
      livesRemaining: Number(p.livesRemaining ?? rules.lives),
      eliminated: Boolean(p.eliminated),
      finished: Boolean(p.finished),
      roundWins: Number(p.roundWins || 0),
      currentSongTime: Number(p.currentSongTime || 0),
    }))
    .sort((a, b) => {
      if (a.eliminated !== b.eliminated) return a.eliminated ? 1 : -1;
      return b.effectiveScore - a.effectiveScore || b.accuracy - a.accuracy;
    });

  // Compute Relay active drummer & Co-op team totals
  const bpm = Math.max(40, Math.min(240, Number(roomData.bpm || 120)));
  const maxSongTime = players.reduce((m, p) => Math.max(m, p.currentSongTime), 0);
  const secPerBar = (60 / bpm) * 4;
  const turnIdx =
    players.length > 0 && secPerBar > 0
      ? Math.floor(maxSongTime / (secPerBar * rules.relayBars)) % players.length
      : 0;
  const activeRelayPlayerId =
    rules.matchMode === 'relay_tag' && players[turnIdx] ? players[turnIdx].playerId : '';

  const teamScore = players.reduce((s, p) => s + p.effectiveScore, 0);
  const teamAccuracy =
    players.length > 0
      ? Number((players.reduce((s, p) => s + p.accuracy, 0) / players.length).toFixed(1))
      : 100;
  const totalMisses = players.reduce((s, p) => s + p.missedNotes, 0);
  const teamLivesRemaining = Math.max(0, rules.lives - totalMisses);

  return {
    ok: true,
    serverNowMs: Date.now(),
    room: {
      code: String(roomData.code || ''),
      name: String(roomData.name || ''),
      hostPlayerId: String(roomData.hostPlayerId || roomData.hostUid || ''),
      hostName: String(roomData.hostName || ''),
      status: String(roomData.status || 'lobby'),
      currentRound: Number(roomData.currentRound || 1),
      songId: String(roomData.songId || 'demo_rock_anthem'),
      songTitle: String(roomData.songTitle || ''),
      songArtist: String(roomData.songArtist || ''),
      bpm,
      difficulty: String(roomData.difficulty || 'Expert'),
      songIds: Array.isArray(roomData.songIds) ? roomData.songIds : [],
      modIds: Array.isArray(roomData.modIds) ? roomData.modIds : [],
      startAtMs: Number(roomData.startAtMs || 0),
      rules,
    },
    team: {
      teamScore,
      teamAccuracy,
      teamLivesRemaining,
      targetReached:
        rules.matchMode === 'coop_target' &&
        teamAccuracy >= rules.targetAccuracy &&
        teamScore >= rules.targetScore,
      activeRelayPlayerId,
      relayTurnIndex: turnIdx,
    },
    players,
  };
}

export async function handleVrMultiplayerHttp(db: Firestore, req: Request, res: Response) {
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (req.method === 'OPTIONS') {
    res.status(204).send('');
    return;
  }

  const ipHash = getHashedClientIp(req);
  const rawPath = (req.path || '/').replace(/^\/+|\/+$/g, '').toLowerCase();
  const body = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const action = rawPath || stripCtrl(body.action, 24, 'state').toLowerCase();

  try {
    // ----------------------------------------------------------------------
    // GET /state?roomCode=ABC123  (or POST { action: "state", roomCode })
    // ----------------------------------------------------------------------
    if (action === 'state' || req.method === 'GET') {
      const code = cleanRoomCode(req.query.roomCode || body.roomCode);
      if (!code) {
        res.status(400).json({ ok: false, error: 'Informe um roomCode válido de 6 caracteres.' });
        return;
      }
      const roomRef = db.collection('rooms').doc(code);
      const [roomSnap, playersSnap] = await Promise.all([
        roomRef.get(),
        roomRef.collection('players').get(),
      ]);
      if (!roomSnap.exists) {
        res.status(404).json({ ok: false, error: 'Sala não encontrada ou expirada.' });
        return;
      }
      const pDocs = playersSnap.docs.map((d) => d.data() as Record<string, unknown>);
      res.json(buildCompactRoomState(roomSnap.data() as Record<string, unknown>, pDocs));
      return;
    }

    if (req.method !== 'POST') {
      res.status(405).json({ ok: false, error: 'Use GET /state ou POST.' });
      return;
    }

    // ----------------------------------------------------------------------
    // POST /create — Create customizable multiplayer room (VR or Web)
    // ----------------------------------------------------------------------
    if (action === 'create') {
      await enforceRateLimits(db, [
        {
          bucketId: `vrmp_create_ip_1h_${ipHash}`,
          maxRequests: 25,
          windowMs: ONE_HOUR_MS,
          cooldownMs: 3000,
          actionLabel: 'criar salas multiplayer VR',
        },
      ]);

      const hostName = stripCtrl(body.displayName || body.hostName, 32, 'Anfitrião');
      const roomName = stripCtrl(body.roomName || body.name, 60, `Sala de ${hostName}`);
      assertCleanCommunityText(hostName, 'apelido');
      assertCleanCommunityText(roomName, 'nome da sala');

      const rules = normalizeRules(body.rules);
      const difficulty =
        typeof body.difficulty === 'string' && VALID_DIFFS.has(body.difficulty)
          ? body.difficulty
          : 'Expert';
      const platform = ['quest', 'pcvr', 'web'].includes(String(body.platform || ''))
        ? String(body.platform)
        : 'quest';
      const clientNonce = stripCtrl(body.clientId, 64, `${ipHash}_${Date.now()}`);
      const hostPlayerId = `p_${sha256Short(`${clientNonce}|host`)}`;
      const hostSecret = crypto.randomBytes(12).toString('hex');

      const songId = stripCtrl(body.songId, 80, 'demo_rock_anthem');
      const songTitle = stripCtrl(body.songTitle, 80, 'Custom Song / Free Jam');
      const songArtist = stripCtrl(body.songArtist, 80, 'Paradiddle VR');
      const bpm = Math.round(clampNum(body.bpm, 40, 240, 120));
      const songIds = sanitizeIdList(body.songIds, 12);
      if (songId !== 'demo_rock_anthem' && !songIds.includes(songId)) songIds.unshift(songId);
      const modIds = sanitizeIdList(body.modIds, 10);

      let code = generateRoomCode();
      for (let i = 0; i < 4; i++) {
        const exists = await db.collection('rooms').doc(code).get();
        if (!exists.exists) break;
        code = generateRoomCode();
      }

      const now = FieldValue.serverTimestamp();
      const roomRef = db.collection('rooms').doc(code);
      const roomPayload = {
        code,
        name: roomName,
        hostPlayerId,
        hostSecretHash: sha256Short(hostSecret),
        hostName,
        mode: rules.matchMode,
        status: 'lobby',
        currentRound: 1,
        songId,
        songTitle,
        songArtist,
        bpm,
        difficulty,
        songIds,
        modIds,
        rules,
        startAtMs: 0,
        expiresAt: Timestamp.fromMillis(Date.now() + ROOM_TTL_MS),
        createdAt: now,
        updatedAt: now,
      };
      const hostPlayerDoc = {
        playerId: hostPlayerId,
        slotIndex: 0,
        displayName: hostName,
        platform,
        difficulty,
        isHost: true,
        ready: true,
        rawScore: 0,
        effectiveScore: 0,
        score: 0,
        accuracy: 100,
        combo: 0,
        maxCombo: 0,
        missedNotes: 0,
        drumHits: 0,
        isFireMode: false,
        livesRemaining: rules.lives,
        eliminated: false,
        finished: false,
        roundWins: 0,
        currentSongTime: 0,
        updatedAt: now,
      };

      const batch = db.batch();
      batch.set(roomRef, roomPayload);
      batch.set(roomRef.collection('players').doc(hostPlayerId), hostPlayerDoc);
      await batch.commit();

      res.json({
        ...buildCompactRoomState(roomPayload, [hostPlayerDoc]),
        playerId: hostPlayerId,
        hostSecret,
      });
      return;
    }

    // ----------------------------------------------------------------------
    // POST /join — Join existing customizable room
    // ----------------------------------------------------------------------
    if (action === 'join') {
      const code = cleanRoomCode(body.roomCode);
      if (!code) {
        res.status(400).json({ ok: false, error: 'Código de sala inválido (6 caracteres).' });
        return;
      }
      await enforceRateLimits(db, [
        {
          bucketId: `vrmp_join_ip_1m_${ipHash}`,
          maxRequests: 30,
          windowMs: ONE_MINUTE_MS,
          actionLabel: 'entrar em salas',
        },
      ]);

      const displayName = stripCtrl(body.displayName, 32, 'Drummer');
      assertCleanCommunityText(displayName, 'apelido');
      const platform = ['quest', 'pcvr', 'web'].includes(String(body.platform || ''))
        ? String(body.platform)
        : 'quest';
      const clientNonce = stripCtrl(body.clientId, 64, `${ipHash}_${displayName}`);
      const playerId = `p_${sha256Short(clientNonce)}`;

      const roomRef = db.collection('rooms').doc(code);
      const playerRef = roomRef.collection('players').doc(playerId);

      const snapshotOut = await db.runTransaction(async (tx) => {
        const [roomSnap, playersSnap, selfSnap] = await Promise.all([
          tx.get(roomRef),
          tx.get(roomRef.collection('players')),
          tx.get(playerRef),
        ]);
        if (!roomSnap.exists) {
          throw new Error('NOT_FOUND:Sala não encontrada ou expirada.');
        }
        const rData = roomSnap.data() as Record<string, unknown>;
        const rules = normalizeRules(rData.rules);
        if (!selfSnap.exists && playersSnap.size >= rules.maxPlayers) {
          throw new Error(`FULL:Sala cheia (${rules.maxPlayers}/${rules.maxPlayers} jogadores).`);
        }
        if (!selfSnap.exists && rData.status === 'playing' && !rules.allowMidJoin) {
          throw new Error('CLOSED:Esta sala não permite entrar com a partida em andamento.');
        }
        const requestedDiff =
          typeof body.difficulty === 'string' && VALID_DIFFS.has(body.difficulty)
            ? body.difficulty
            : String(rData.difficulty || 'Expert');
        const effectiveDiff = rules.requireSameDifficulty
          ? String(rData.difficulty || 'Expert')
          : requestedDiff;

        const usedSlots = new Set<number>(
          playersSnap.docs
            .filter((d) => d.id !== playerId)
            .map((d) => Number(d.data()?.slotIndex))
            .filter((n) => Number.isFinite(n)),
        );
        let assignedSlot = selfSnap.exists && Number.isFinite(Number(selfSnap.data()?.slotIndex))
          ? Number(selfSnap.data()?.slotIndex)
          : 0;
        if (!selfSnap.exists || usedSlots.has(assignedSlot)) {
          for (let s = 0; s < 6; s++) {
            if (!usedSlots.has(s)) {
              assignedSlot = s;
              break;
            }
          }
        }

        const pData = {
          playerId,
          slotIndex: assignedSlot,
          displayName,
          platform,
          difficulty: effectiveDiff,
          isHost: rData.hostPlayerId === playerId,
          ready: true,
          rawScore: 0,
          effectiveScore: 0,
          score: 0,
          accuracy: 100,
          combo: 0,
          maxCombo: 0,
          missedNotes: 0,
          drumHits: 0,
          isFireMode: false,
          livesRemaining: rules.lives,
          eliminated: false,
          finished: false,
          roundWins: selfSnap.exists ? Number(selfSnap.data()?.roundWins || 0) : 0,
          currentSongTime: 0,
          updatedAt: FieldValue.serverTimestamp(),
        };
        tx.set(playerRef, pData, { merge: true });
        const allPlayers = playersSnap.docs
          .filter((d) => d.id !== playerId)
          .map((d) => d.data() as Record<string, unknown>);
        allPlayers.push(pData);
        return buildCompactRoomState(rData, allPlayers);
      });

      res.json({ ...snapshotOut, playerId });
      return;
    }

    // ----------------------------------------------------------------------
    // POST /config or /start or /lobby — Host updates customizable rules / starts round
    // ----------------------------------------------------------------------
    if (action === 'config' || action === 'start' || action === 'lobby') {
      const code = cleanRoomCode(body.roomCode);
      const hostSecret = stripCtrl(body.hostSecret, 64, '');
      if (!code || !hostSecret) {
        res.status(400).json({ ok: false, error: 'Informe roomCode e hostSecret do anfitrião.' });
        return;
      }
      const roomRef = db.collection('rooms').doc(code);
      const [roomSnap, playersSnap] = await Promise.all([
        roomRef.get(),
        roomRef.collection('players').get(),
      ]);
      if (!roomSnap.exists) {
        res.status(404).json({ ok: false, error: 'Sala não encontrada.' });
        return;
      }
      const rData = roomSnap.data() as Record<string, unknown>;
      if (rData.hostSecretHash !== sha256Short(hostSecret)) {
        res.status(403).json({ ok: false, error: 'Apenas o anfitrião pode editar regras ou iniciar a partida.' });
        return;
      }

      const prevRules = normalizeRules(rData.rules);
      const nextRules = body.rules ? normalizeRules(body.rules, prevRules) : prevRules;
      const patch: Record<string, unknown> = {
        rules: nextRules,
        mode: nextRules.matchMode,
        updatedAt: FieldValue.serverTimestamp(),
        expiresAt: Timestamp.fromMillis(Date.now() + ROOM_TTL_MS),
      };

      if (typeof body.songId === 'string' && body.songId.trim()) {
        patch.songId = stripCtrl(body.songId, 80);
      }
      if (typeof body.songTitle === 'string') patch.songTitle = stripCtrl(body.songTitle, 80);
      if (typeof body.songArtist === 'string') patch.songArtist = stripCtrl(body.songArtist, 80);
      if (body.bpm !== undefined) patch.bpm = Math.round(clampNum(body.bpm, 40, 240, 120));
      if (typeof body.difficulty === 'string' && VALID_DIFFS.has(body.difficulty)) {
        patch.difficulty = body.difficulty;
      }
      if (Array.isArray(body.songIds)) patch.songIds = sanitizeIdList(body.songIds, 12);
      if (Array.isArray(body.modIds)) patch.modIds = sanitizeIdList(body.modIds, 10);

      const batch = db.batch();
      if (action === 'start') {
        const startAtMs = Date.now() + nextRules.syncCountdownSec * 1000;
        patch.status = 'playing';
        patch.startAtMs = startAtMs;
        if (body.nextRound === true) {
          patch.currentRound = Math.min(nextRules.bestOfRounds, Number(rData.currentRound || 1) + 1);
        }
        playersSnap.forEach((docSnap) => {
          batch.update(docSnap.ref, {
            rawScore: 0,
            effectiveScore: 0,
            score: 0,
            accuracy: 100,
            combo: 0,
            maxCombo: 0,
            missedNotes: 0,
            drumHits: 0,
            isFireMode: false,
            livesRemaining: nextRules.lives,
            eliminated: false,
            finished: false,
            currentSongTime: 0,
            updatedAt: FieldValue.serverTimestamp(),
          });
        });
      } else if (action === 'lobby') {
        patch.status = 'lobby';
        patch.startAtMs = 0;
      }
      batch.update(roomRef, patch);
      await batch.commit();

      const mergedRoom = { ...rData, ...patch };
      const freshPlayersSnap = await roomRef.collection('players').get();
      res.json(
        buildCompactRoomState(
          mergedRoom,
          freshPlayersSnap.docs.map((d) => d.data() as Record<string, unknown>),
        ),
      );
      return;
    }

    // ----------------------------------------------------------------------
    // POST /heartbeat or /finish — Live UE 5.4 FRealtimeSongData / FModSongResultData push
    // ----------------------------------------------------------------------
    if (action === 'heartbeat' || action === 'finish') {
      const code = cleanRoomCode(body.roomCode);
      const playerId = stripCtrl(body.playerId, 64, '');
      if (!code || !playerId) {
        res.status(400).json({ ok: false, error: 'Informe roomCode e playerId.' });
        return;
      }

      await enforceRateLimits(db, [
        {
          bucketId: `vrmp_hb_${sha256Short(`${code}|${playerId}`)}`,
          maxRequests: 90,
          windowMs: ONE_MINUTE_MS,
          actionLabel: 'enviar placar ao vivo',
        },
      ]);

      const roomRef = db.collection('rooms').doc(code);
      const playerRef = roomRef.collection('players').doc(playerId);

      const stateOut = await db.runTransaction(async (tx) => {
        const [roomSnap, playersSnap, selfSnap] = await Promise.all([
          tx.get(roomRef),
          tx.get(roomRef.collection('players')),
          tx.get(playerRef),
        ]);
        if (!roomSnap.exists || !selfSnap.exists) {
          throw new Error('NOT_FOUND:Sala ou jogador não encontrado.');
        }
        const rData = roomSnap.data() as Record<string, unknown>;
        const selfData = selfSnap.data() as Record<string, unknown>;
        const rules = normalizeRules(rData.rules);

        const rawScore = Math.round(clampNum(body.currentScore ?? body.score, 0, 2_000_000, Number(selfData.rawScore || 0)));
        const accuracy = Number(clampNum(body.currentAccuracy ?? body.accuracy, 0, 100, Number(selfData.accuracy ?? 100)).toFixed(1));
        const combo = Math.round(clampNum(body.currentComboCount ?? body.combo, 0, 20_000, Number(selfData.combo || 0)));
        const maxCombo = Math.max(
          combo,
          Math.round(clampNum(body.maxComboCount ?? body.maxCombo, 0, 20_000, Number(selfData.maxCombo || 0))),
        );
        const missedNotes = Math.round(clampNum(body.missedNotes ?? body.miss, 0, 20_000, Number(selfData.missedNotes || 0)));
        const drumHits = Math.round(clampNum(body.drumHits, 0, 50_000, Number(selfData.drumHits || 0)));
        const isFireMode = Boolean(body.isFireModeOn ?? body.isFireMode);
        const currentSongTime = Number(clampNum(body.currentSongTime, 0, 3600, Number(selfData.currentSongTime || 0)).toFixed(2));
        const difficulty = String(selfData.difficulty || rData.difficulty || 'Expert');

        const effectiveScore =
          rules.matchMode === 'free_jam_duel'
            ? Math.round(drumHits * 100 * (accuracy / 100) + maxCombo * 15)
            : computeEffectiveScore(rawScore, accuracy, maxCombo, missedNotes, isFireMode, difficulty, rules);

        const livesRemaining = Math.max(0, rules.lives - missedNotes);
        let eliminated = Boolean(selfData.eliminated);
        if (rules.matchMode === 'survival' && livesRemaining <= 0) {
          eliminated = true;
        }
        if (rules.minAccuracyGate > 0 && currentSongTime > 8 && accuracy < rules.minAccuracyGate) {
          eliminated = true;
        }

        const finished = action === 'finish' || Boolean(selfData.finished) || eliminated;
        const updatedPlayer: Record<string, unknown> = {
          ...selfData,
          rawScore,
          effectiveScore,
          score: effectiveScore,
          accuracy,
          combo,
          maxCombo,
          missedNotes,
          drumHits,
          isFireMode,
          livesRemaining,
          eliminated,
          finished,
          currentSongTime,
          updatedAt: FieldValue.serverTimestamp(),
        };
        tx.update(playerRef, updatedPlayer);

        const allPlayers = playersSnap.docs
          .filter((d) => d.id !== playerId)
          .map((d) => d.data() as Record<string, unknown>);
        allPlayers.push(updatedPlayer);

        // If all players finished the round, award roundWin to #1 player
        if (action === 'finish' && allPlayers.every((p) => Boolean(p.finished)) && rData.status === 'playing') {
          const sorted = [...allPlayers].sort(
            (a, b) => Number(b.effectiveScore || 0) - Number(a.effectiveScore || 0),
          );
          if (sorted[0]) {
            const winId = String(sorted[0].playerId);
            const nextWins = Number(sorted[0].roundWins || 0) + 1;
            sorted[0].roundWins = nextWins;
            tx.update(roomRef.collection('players').doc(winId), { roundWins: nextWins });
          }
          tx.update(roomRef, { status: 'finished', updatedAt: FieldValue.serverTimestamp() });
          rData.status = 'finished';
        }

        return buildCompactRoomState(rData, allPlayers);
      });

      res.json(stateOut);
      return;
    }

    res.status(400).json({ ok: false, error: `Ação desconhecida: ${action}` });
  } catch (err) {
    const msg = err instanceof Error ? err.message : 'Erro interno na API Multiplayer VR.';
    if (msg.startsWith('NOT_FOUND:')) {
      res.status(404).json({ ok: false, error: msg.slice(10) });
    } else if (msg.startsWith('FULL:') || msg.startsWith('CLOSED:')) {
      res.status(409).json({ ok: false, error: msg.slice(msg.indexOf(':') + 1) });
    } else {
      res.status(400).json({ ok: false, error: msg });
    }
  }
}
