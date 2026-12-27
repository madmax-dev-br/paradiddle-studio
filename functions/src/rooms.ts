import * as crypto from 'crypto';
import { FieldValue, Firestore, Timestamp } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { assertCleanCommunityText } from './moderation';
import { enforceRateLimits, sha256Short } from './rateLimit';

const ROOM_ALPHABET = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
const ALLOWED_MODES = new Set(['battle', 'coop', 'quest_sync']);
const ALLOWED_DIFFS = new Set(['Easy', 'Medium', 'Hard', 'Expert']);
const MAX_PLAYERS_PER_ROOM = 8;
const ROOM_TTL_MS = 6 * 60 * 60 * 1000; // 6 hours
const ONE_HOUR_MS = 60 * 60 * 1000;
const ONE_MINUTE_MS = 60 * 1000;

function stripControl(s: string): string {
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
}

function validateRoomCode(raw: unknown): string {
  if (typeof raw !== 'string') {
    throw new HttpsError('invalid-argument', 'Código da sala inválido.');
  }
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z0-9]{6}$/.test(code)) {
    throw new HttpsError('invalid-argument', 'Informe um código de sala válido de 6 caracteres.');
  }
  return code;
}

function generateRoomCode(): string {
  const bytes = crypto.randomBytes(6);
  let out = '';
  for (let i = 0; i < 6; i++) {
    out += ROOM_ALPHABET[bytes[i] % ROOM_ALPHABET.length];
  }
  return out;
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

export async function handleCreateRoom(params: {
  db: Firestore;
  uid: string;
  ipHash: string;
  hostName: string;
  hostPhoto: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; roomCode: string; playerId: string }> {
  const { db, uid, ipHash, hostName, hostPhoto, payload } = params;

  const name = stripControl(typeof payload.name === 'string' ? payload.name : '').slice(0, 60) || `Sala de ${hostName}`;
  assertCleanCommunityText(name, 'nome da sala');

  const mode = typeof payload.mode === 'string' && ALLOWED_MODES.has(payload.mode) ? payload.mode : 'battle';
  const difficulty =
    typeof payload.difficulty === 'string' && ALLOWED_DIFFS.has(payload.difficulty)
      ? payload.difficulty
      : 'Expert';

  const songId =
    typeof payload.songId === 'string' && /^[A-Za-z0-9_-]{2,80}$/.test(payload.songId.trim())
      ? payload.songId.trim()
      : 'demo_rock_anthem';
  const songTitle = stripControl(typeof payload.songTitle === 'string' ? payload.songTitle : 'Studio Rock Showcase').slice(0, 80);
  const songArtist = stripControl(typeof payload.songArtist === 'string' ? payload.songArtist : 'Paradiddle Studio').slice(0, 80);
  const songCover =
    typeof payload.songCover === 'string' &&
    (payload.songCover.startsWith('https://firebasestorage.googleapis.com/') ||
      payload.songCover.startsWith('data:image/')) &&
    payload.songCover.length <= 260_000
      ? payload.songCover
      : '';
  const songIds = sanitizeIdList(payload.songIds, 12);
  if (!songIds.includes(songId) && songId !== 'demo_rock_anthem') {
    songIds.unshift(songId);
  }
  const modIds = sanitizeIdList(payload.modIds, 10);

  await enforceRateLimits(db, [
    {
      bucketId: `room_create_u_1h_${uid}`,
      maxRequests: 15,
      windowMs: ONE_HOUR_MS,
      cooldownMs: 5000,
      actionLabel: 'criar salas multiplayer',
    },
    {
      bucketId: `room_create_ip_1h_${ipHash}`,
      maxRequests: 25,
      windowMs: ONE_HOUR_MS,
      actionLabel: 'criar salas nesta rede',
    },
  ]);

  let roomCode = generateRoomCode();
  for (let attempt = 0; attempt < 4; attempt++) {
    const existing = await db.collection('rooms').doc(roomCode).get();
    if (!existing.exists) break;
    roomCode = generateRoomCode();
  }

  const now = FieldValue.serverTimestamp();
  const roomRef = db.collection('rooms').doc(roomCode);
  const batch = db.batch();

  batch.set(roomRef, {
    code: roomCode,
    name,
    hostUid: uid,
    hostName,
    mode,
    status: 'lobby',
    songId,
    songTitle,
    songArtist,
    songCover,
    songIds,
    modIds,
    difficulty,
    startAtMs: 0,
    expiresAt: Timestamp.fromMillis(Date.now() + ROOM_TTL_MS),
    createdAt: now,
    updatedAt: now,
  });

  batch.set(roomRef.collection('players').doc(uid), {
    playerId: uid,
    uid,
    displayName: hostName,
    photoURL: hostPhoto,
    isHost: true,
    ready: true,
    score: 0,
    combo: 0,
    maxCombo: 0,
    accuracy: 100,
    perfect: 0,
    good: 0,
    miss: 0,
    finished: false,
    updatedAt: now,
  });

  await batch.commit();
  return { ok: true, roomCode, playerId: uid };
}

export async function handleJoinRoom(params: {
  db: Firestore;
  uid: string | null;
  ipHash: string;
  authName?: string;
  authPhoto?: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; roomCode: string; playerId: string }> {
  const { db, uid, ipHash, authName, authPhoto, payload } = params;
  const roomCode = validateRoomCode(payload.roomCode);

  const rawNick = typeof payload.displayName === 'string' ? stripControl(payload.displayName) : '';
  const displayName = (rawNick || authName || 'Baterista').slice(0, 32);
  if (displayName.length < 2) {
    throw new HttpsError('invalid-argument', 'Informe um apelido com pelo menos 2 caracteres.');
  }
  assertCleanCommunityText(displayName, 'apelido');

  const clientNonce =
    typeof payload.clientId === 'string' && payload.clientId.trim().length >= 6
      ? payload.clientId.trim().slice(0, 64)
      : `${ipHash}_${displayName}`;
  const playerId = uid || `guest_${sha256Short(clientNonce)}`;

  await enforceRateLimits(db, [
    {
      bucketId: `room_join_ip_1m_${ipHash}`,
      maxRequests: 25,
      windowMs: ONE_MINUTE_MS,
      actionLabel: 'entrar em salas',
    },
  ]);

  const roomRef = db.collection('rooms').doc(roomCode);
  const playerRef = roomRef.collection('players').doc(playerId);

  await db.runTransaction(async (tx) => {
    const [roomSnap, playersSnap, selfSnap] = await Promise.all([
      tx.get(roomRef),
      tx.get(roomRef.collection('players')),
      tx.get(playerRef),
    ]);
    if (!roomSnap.exists) {
      throw new HttpsError('not-found', 'Sala não encontrada ou expirada.');
    }
    const rData = roomSnap.data() as Record<string, unknown>;
    if (!selfSnap.exists && playersSnap.size >= MAX_PLAYERS_PER_ROOM) {
      throw new HttpsError('resource-exhausted', `A sala atingiu o limite de ${MAX_PLAYERS_PER_ROOM} bateristas.`);
    }

    tx.set(
      playerRef,
      {
        playerId,
        uid: uid || '',
        displayName,
        photoURL: authPhoto || '',
        isHost: Boolean(uid && rData.hostUid === uid),
        ready: true,
        score: selfSnap.exists ? Number(selfSnap.data()?.score || 0) : 0,
        combo: selfSnap.exists ? Number(selfSnap.data()?.combo || 0) : 0,
        maxCombo: selfSnap.exists ? Number(selfSnap.data()?.maxCombo || 0) : 0,
        accuracy: selfSnap.exists ? Number(selfSnap.data()?.accuracy ?? 100) : 100,
        perfect: selfSnap.exists ? Number(selfSnap.data()?.perfect || 0) : 0,
        good: selfSnap.exists ? Number(selfSnap.data()?.good || 0) : 0,
        miss: selfSnap.exists ? Number(selfSnap.data()?.miss || 0) : 0,
        finished: false,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  });

  return { ok: true, roomCode, playerId };
}

export async function handleUpdateRoomState(params: {
  db: Firestore;
  uid: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; startAtMs?: number }> {
  const { db, uid, payload } = params;
  const roomCode = validateRoomCode(payload.roomCode);

  const roomRef = db.collection('rooms').doc(roomCode);
  const snap = await roomRef.get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Sala não encontrada.');
  }
  const data = snap.data() as Record<string, unknown>;
  if (data.hostUid !== uid) {
    throw new HttpsError('permission-denied', 'Apenas o anfitrião da sala pode controlar a sessão.');
  }

  const patch: Record<string, unknown> = {
    updatedAt: FieldValue.serverTimestamp(),
    expiresAt: Timestamp.fromMillis(Date.now() + ROOM_TTL_MS),
  };

  if (typeof payload.mode === 'string' && ALLOWED_MODES.has(payload.mode)) {
    patch.mode = payload.mode;
  }
  if (typeof payload.difficulty === 'string' && ALLOWED_DIFFS.has(payload.difficulty)) {
    patch.difficulty = payload.difficulty;
  }
  if (typeof payload.songId === 'string' && /^[A-Za-z0-9_-]{2,80}$/.test(payload.songId.trim())) {
    patch.songId = payload.songId.trim();
  }
  if (typeof payload.songTitle === 'string') {
    patch.songTitle = stripControl(payload.songTitle).slice(0, 80);
  }
  if (typeof payload.songArtist === 'string') {
    patch.songArtist = stripControl(payload.songArtist).slice(0, 80);
  }
  if (typeof payload.songCover === 'string' && payload.songCover.length <= 260_000) {
    patch.songCover = payload.songCover;
  }
  if (Array.isArray(payload.songIds)) {
    patch.songIds = sanitizeIdList(payload.songIds, 12);
  }
  if (Array.isArray(payload.modIds)) {
    patch.modIds = sanitizeIdList(payload.modIds, 10);
  }

  let startAtMs: number | undefined;
  const action = typeof payload.action === 'string' ? payload.action : '';

  if (action === 'start') {
    startAtMs = Date.now() + 4500; // 4.5s synchronized countdown for all participants
    patch.status = 'playing';
    patch.startAtMs = startAtMs;

    const playersSnap = await roomRef.collection('players').get();
    const batch = db.batch();
    batch.update(roomRef, patch);
    playersSnap.forEach((p) => {
      batch.update(p.ref, {
        score: 0,
        combo: 0,
        maxCombo: 0,
        accuracy: 100,
        perfect: 0,
        good: 0,
        miss: 0,
        finished: false,
        updatedAt: FieldValue.serverTimestamp(),
      });
    });
    await batch.commit();
    return { ok: true, startAtMs };
  }

  if (action === 'lobby') {
    patch.status = 'lobby';
    patch.startAtMs = 0;
  } else if (action === 'finish') {
    patch.status = 'finished';
  }

  await roomRef.update(patch);
  return { ok: true, startAtMs };
}

export async function handleSubmitRoomScore(params: {
  db: Firestore;
  uid: string | null;
  ipHash: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean }> {
  const { db, uid, ipHash, payload } = params;
  const roomCode = validateRoomCode(payload.roomCode);

  const clientNonce =
    typeof payload.clientId === 'string' && payload.clientId.trim().length >= 6
      ? payload.clientId.trim().slice(0, 64)
      : ipHash;
  const playerId = uid || `guest_${sha256Short(clientNonce)}`;

  await enforceRateLimits(db, [
    {
      bucketId: `room_sc_${sha256Short(`${roomCode}|${playerId}`)}`,
      maxRequests: 60,
      windowMs: ONE_MINUTE_MS,
      actionLabel: 'enviar placar da sala',
    },
  ]);

  const playerRef = db.collection('rooms').doc(roomCode).collection('players').doc(playerId);
  const snap = await playerRef.get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Você não está registrado nesta sala.');
  }

  const score = Math.max(0, Math.min(2_000_000, Math.round(Number(payload.score ?? 0))));
  const combo = Math.max(0, Math.min(20_000, Math.round(Number(payload.combo ?? 0))));
  const maxCombo = Math.max(combo, Math.min(20_000, Math.round(Number(payload.maxCombo ?? 0))));
  const accuracy = Math.max(0, Math.min(100, Math.round(Number(payload.accuracy ?? 100))));
  const perfect = Math.max(0, Math.min(20_000, Math.round(Number(payload.perfect ?? 0))));
  const good = Math.max(0, Math.min(20_000, Math.round(Number(payload.good ?? 0))));
  const miss = Math.max(0, Math.min(20_000, Math.round(Number(payload.miss ?? 0))));
  const finished = payload.finished === true;
  const ready = payload.ready === undefined ? undefined : Boolean(payload.ready);

  const patch: Record<string, unknown> = {
    score,
    combo,
    maxCombo,
    accuracy,
    perfect,
    good,
    miss,
    finished,
    updatedAt: FieldValue.serverTimestamp(),
  };
  if (ready !== undefined) patch.ready = ready;

  await playerRef.update(patch);
  return { ok: true };
}

export async function handleLeaveRoom(params: {
  db: Firestore;
  uid: string | null;
  ipHash: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean }> {
  const { db, uid, ipHash, payload } = params;
  const roomCode = validateRoomCode(payload.roomCode);
  const clientNonce =
    typeof payload.clientId === 'string' && payload.clientId.trim().length >= 6
      ? payload.clientId.trim().slice(0, 64)
      : ipHash;
  const playerId = uid || `guest_${sha256Short(clientNonce)}`;

  const roomRef = db.collection('rooms').doc(roomCode);
  await roomRef.collection('players').doc(playerId).delete().catch(() => {});
  return { ok: true };
}
