import { collection, doc, onSnapshot, Unsubscribe } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions } from './config';
import { DifficultyName } from '../types/paradiddle';

export type RoomMode = 'battle' | 'coop' | 'quest_sync';
export type RoomStatus = 'lobby' | 'playing' | 'finished';

export interface RoomDoc {
  code: string;
  name: string;
  hostUid: string;
  hostName: string;
  mode: RoomMode;
  status: RoomStatus;
  songId: string;
  songTitle: string;
  songArtist: string;
  songCover: string;
  songIds: string[];
  modIds: string[];
  difficulty: DifficultyName;
  startAtMs: number;
}

export interface RoomPlayer {
  playerId: string;
  uid: string;
  displayName: string;
  photoURL: string;
  isHost: boolean;
  ready: boolean;
  score: number;
  combo: number;
  maxCombo: number;
  accuracy: number;
  perfect: number;
  good: number;
  miss: number;
  finished: boolean;
}

const CLIENT_ID_STORAGE_KEY = 'paradiddle_studio_mp_client_id';

export function getMultiplayerClientId(): string {
  try {
    const existing = window.localStorage.getItem(CLIENT_ID_STORAGE_KEY);
    if (existing && existing.length >= 8) return existing;
    const created = `cli_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    window.localStorage.setItem(CLIENT_ID_STORAGE_KEY, created);
    return created;
  } catch {
    return `cli_${Math.random().toString(36).slice(2, 12)}`;
  }
}

export function subscribeRoom(
  roomCode: string,
  onData: (room: RoomDoc | null) => void,
  onError?: (err: Error) => void,
): Unsubscribe {
  const code = roomCode.trim().toUpperCase();
  return onSnapshot(
    doc(db, 'rooms', code),
    (snap) => {
      if (!snap.exists()) {
        onData(null);
        return;
      }
      const d = snap.data();
      onData({
        code: String(d.code || code),
        name: String(d.name || `Sala ${code}`),
        hostUid: String(d.hostUid || ''),
        hostName: String(d.hostName || 'Anfitrião'),
        mode: (d.mode as RoomMode) || 'battle',
        status: (d.status as RoomStatus) || 'lobby',
        songId: String(d.songId || 'demo_rock_anthem'),
        songTitle: String(d.songTitle || 'Studio Rock Showcase'),
        songArtist: String(d.songArtist || 'Paradiddle Studio'),
        songCover: String(d.songCover || ''),
        songIds: Array.isArray(d.songIds) ? d.songIds.map(String) : [],
        modIds: Array.isArray(d.modIds) ? d.modIds.map(String) : [],
        difficulty: (d.difficulty as DifficultyName) || 'Expert',
        startAtMs: Number(d.startAtMs || 0),
      });
    },
    (err) => onError?.(err),
  );
}

export function subscribeRoomPlayers(
  roomCode: string,
  onData: (players: RoomPlayer[]) => void,
): Unsubscribe {
  const code = roomCode.trim().toUpperCase();
  return onSnapshot(collection(db, 'rooms', code, 'players'), (snap) => {
    const list: RoomPlayer[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      list.push({
        playerId: String(d.playerId || docSnap.id),
        uid: String(d.uid || ''),
        displayName: String(d.displayName || 'Baterista'),
        photoURL: String(d.photoURL || ''),
        isHost: Boolean(d.isHost),
        ready: Boolean(d.ready),
        score: Number(d.score || 0),
        combo: Number(d.combo || 0),
        maxCombo: Number(d.maxCombo || 0),
        accuracy: Number(d.accuracy ?? 100),
        perfect: Number(d.perfect || 0),
        good: Number(d.good || 0),
        miss: Number(d.miss || 0),
        finished: Boolean(d.finished),
      });
    });
    list.sort((a, b) => b.score - a.score || b.accuracy - a.accuracy || b.maxCombo - a.maxCombo);
    onData(list);
  });
}

export async function createMultiplayerRoom(params: {
  name: string;
  mode: RoomMode;
  difficulty: DifficultyName;
  songId: string;
  songTitle: string;
  songArtist: string;
  songCover: string;
  songIds: string[];
  modIds: string[];
}): Promise<{ roomCode: string; playerId: string }> {
  const fn = httpsCallable<typeof params, { ok: boolean; roomCode: string; playerId: string }>(
    functions,
    'createRoom',
  );
  const res = await fn(params);
  return { roomCode: res.data.roomCode, playerId: res.data.playerId };
}

export async function joinMultiplayerRoom(params: {
  roomCode: string;
  displayName?: string;
}): Promise<{ roomCode: string; playerId: string }> {
  const fn = httpsCallable<
    { roomCode: string; displayName?: string; clientId: string },
    { ok: boolean; roomCode: string; playerId: string }
  >(functions, 'joinRoom');
  const res = await fn({
    roomCode: params.roomCode.trim().toUpperCase(),
    displayName: params.displayName?.trim(),
    clientId: getMultiplayerClientId(),
  });
  return { roomCode: res.data.roomCode, playerId: res.data.playerId };
}

export async function updateMultiplayerRoomState(params: {
  roomCode: string;
  action?: 'start' | 'lobby' | 'finish';
  mode?: RoomMode;
  difficulty?: DifficultyName;
  songId?: string;
  songTitle?: string;
  songArtist?: string;
  songCover?: string;
  songIds?: string[];
  modIds?: string[];
}): Promise<{ startAtMs?: number }> {
  const fn = httpsCallable<typeof params, { ok: boolean; startAtMs?: number }>(
    functions,
    'updateRoomState',
  );
  const res = await fn(params);
  return { startAtMs: res.data.startAtMs };
}

export async function submitMultiplayerScore(params: {
  roomCode: string;
  score: number;
  combo: number;
  maxCombo: number;
  accuracy: number;
  perfect: number;
  good: number;
  miss: number;
  finished?: boolean;
  ready?: boolean;
}): Promise<void> {
  const fn = httpsCallable<typeof params & { clientId: string }, { ok: boolean }>(
    functions,
    'submitRoomScore',
  );
  await fn({ ...params, clientId: getMultiplayerClientId() });
}

export async function leaveMultiplayerRoom(roomCode: string): Promise<void> {
  const fn = httpsCallable<{ roomCode: string; clientId: string }, { ok: boolean }>(
    functions,
    'leaveRoom',
  );
  await fn({ roomCode: roomCode.trim().toUpperCase(), clientId: getMultiplayerClientId() });
}
