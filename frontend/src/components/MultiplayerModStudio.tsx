import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  Check,
  Code2,
  Copy,
  Crown,
  Flame,
  Gamepad2,
  Heart,
  Link2,
  Loader2,
  LogIn,
  LogOut,
  Play,
  RefreshCw,
  Repeat,
  RotateCcw,
  Settings2,
  ShieldAlert,
  Skull,
  Sliders,
  Sparkles,
  Swords,
  Trophy,
  Usb,
  Users,
  Zap,
} from 'lucide-react';
import { User } from '../firebase/config';
import { CommunitySongMeta, listCommunitySongs } from '../firebase/communityService';
import {
  getArenaById,
  LIGHTING_MOOD_META,
  MAX_SIMULTANEOUS_PLAYERS,
  MULTIPLAYER_ARENAS,
  PLAYER_SLOT_COLORS,
  STAGE_FORMATION_META,
  VrArenaId,
  VrLightingMood,
  VrStageFormation,
  VrTimeOfDay,
} from '../data/multiplayerArenas';
import { MultiplayerArena3D } from './MultiplayerArena3D';

export const VR_MULTIPLAYER_API_BASE =
  'https://southamerica-east1-paradiddle-studio.cloudfunctions.net/vrMultiplayer';

export type VrMatchMode =
  | 'score_attack'
  | 'survival'
  | 'coop_target'
  | 'relay_tag'
  | 'free_jam_duel';

export interface CustomMatchRules {
  matchMode: VrMatchMode;
  lives: number;
  suddenDeath: boolean;
  sharedTeamLives: boolean;
  targetAccuracy: number;
  targetScore: number;
  minAccuracyGate: number;
  relayBars: number;
  duelDurationSec: number;
  bestOfRounds: number;
  speedMultiplier: number;
  difficultyHandicap: boolean;
  requireSameDifficulty: boolean;
  fireModeBonusMultiplier: number;
  accuracyWeight: number;
  comboWeight: number;
  streakResetPenalty: number;
  syncCountdownSec: number;
  maxPlayers: number;
  allowMidJoin: boolean;
  arenaId: VrArenaId;
  stageFormation: VrStageFormation;
  lightingMood: VrLightingMood;
  timeOfDay: VrTimeOfDay;
  stageFxPyro: boolean;
  stageFxLasers: boolean;
  crowdIntensity: number;
}

interface VrRoomPlayer {
  playerId: string;
  slotIndex: number;
  displayName: string;
  platform: string;
  difficulty: string;
  isHost: boolean;
  ready: boolean;
  rawScore: number;
  effectiveScore: number;
  accuracy: number;
  combo: number;
  maxCombo: number;
  missedNotes: number;
  drumHits: number;
  isFireMode: boolean;
  livesRemaining: number;
  eliminated: boolean;
  finished: boolean;
  roundWins: number;
  currentSongTime: number;
}

interface VrRoomStateResponse {
  ok: boolean;
  error?: string;
  serverNowMs: number;
  playerId?: string;
  hostSecret?: string;
  room: {
    code: string;
    name: string;
    hostPlayerId: string;
    hostName: string;
    status: string;
    currentRound: number;
    songId: string;
    songTitle: string;
    songArtist: string;
    bpm: number;
    difficulty: string;
    songIds: string[];
    modIds: string[];
    startAtMs: number;
    rules: CustomMatchRules;
  };
  team: {
    teamScore: number;
    teamAccuracy: number;
    teamLivesRemaining: number;
    targetReached: boolean;
    activeRelayPlayerId: string;
    relayTurnIndex: number;
  };
  players: VrRoomPlayer[];
}

interface RulePreset {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  rules: CustomMatchRules;
}

const DEFAULT_RULES: CustomMatchRules = {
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
  maxPlayers: MAX_SIMULTANEOUS_PLAYERS,
  allowMidJoin: true,
  arenaId: 'stadium_show',
  stageFormation: 'semicircle',
  lightingMood: 'auto',
  timeOfDay: 'auto',
  stageFxPyro: true,
  stageFxLasers: true,
  crowdIntensity: 85,
};

const MATCH_MODE_META: Record<
  VrMatchMode,
  {
    label: string;
    short: string;
    description: string;
    hookInfo: string;
  }
> = {
  score_attack: {
    label: 'Batalha Pontuada',
    short: 'Score Attack',
    description:
      'Placar ponderado por pontuação, precisão, combo, Fire Mode e handicap de dificuldade.',
    hookInfo: 'UE 5.4 lê FRealtimeSongData a cada 1.5s + bônus de Fire Mode.',
  },
  survival: {
    label: 'Sobrevivência / Morte Súbita',
    short: 'Sobrevivência',
    description:
      'Cada nota perdida tira 1 vida. Quem zerar vidas ou cair abaixo da precisão mínima é eliminado.',
    hookInfo: 'UE 5.4 assina SongNoteHit(IsNoteMissed) e pausa/elimina o jogador em 0 vidas.',
  },
  coop_target: {
    label: 'Co-op Banda Unida',
    short: 'Co-op Banda',
    description:
      'Todos os bateristas somam pontos e precisão média para bater a meta coletiva da sala.',
    hookInfo: 'UE 5.4 exibe barra coletiva no HUD 3D com vidas compartilhadas opcionais.',
  },
  relay_tag: {
    label: 'Revezamento (Passa a Baqueta)',
    short: 'Revezamento',
    description:
      'Alterna o baterista ativo a cada N compassos (4, 8 ou 16) usando o BPM real da faixa.',
    hookInfo: 'UE 5.4 destaca o turno ativo em tempo real via CurrentSongTime / BPM.',
  },
  free_jam_duel: {
    label: 'Duelo Livre de Rudimentos',
    short: 'Duelo Livre',
    description:
      'Sem música obrigatória: duelo cronometrado medindo batidas reais, precisão e combo.',
    hookInfo: 'UE 5.4 lê DrumHitDelegate (FModDrumHitStruct + IsRightHand) em tempo real.',
  },
};

const PRESETS: RulePreset[] = [
  {
    id: 'score_attack_classic',
    title: 'Batalha Pontuada · Estádio',
    subtitle: 'Arena Rock Stadium · Até 6 jogadores · Fire Mode 1.25×',
    badge: 'Show',
    rules: { ...DEFAULT_RULES, arenaId: 'stadium_show', stageFormation: 'semicircle' },
  },
  {
    id: 'survival_5_lives',
    title: 'Sobrevivência · Vulcão (5 Vidas)',
    subtitle: 'Caldeira Vulcânica · 5 erros = fora · Precisão mín. 70%',
    badge: 'Eliminação',
    rules: {
      ...DEFAULT_RULES,
      matchMode: 'survival',
      lives: 5,
      suddenDeath: false,
      minAccuracyGate: 70,
      bestOfRounds: 1,
      difficultyHandicap: false,
      requireSameDifficulty: true,
      fireModeBonusMultiplier: 1.0,
      accuracyWeight: 20,
      comboWeight: 10,
      streakResetPenalty: 150,
      arenaId: 'volcano_obsidian',
      stageFormation: 'circle_360',
      lightingMood: 'crimson_metal',
    },
  },
  {
    id: 'sudden_death_1_life',
    title: 'Morte Súbita · Colônia em Marte',
    subtitle: 'Marte (1 erro = fora) · 3 vs 3 · Velocidade 1.10×',
    badge: 'Hardcore',
    rules: {
      ...DEFAULT_RULES,
      matchMode: 'survival',
      lives: 1,
      suddenDeath: true,
      targetAccuracy: 95,
      bestOfRounds: 3,
      speedMultiplier: 1.1,
      difficultyHandicap: false,
      requireSameDifficulty: true,
      fireModeBonusMultiplier: 1.5,
      accuracyWeight: 50,
      comboWeight: 30,
      streakResetPenalty: 500,
      arenaId: 'mars_outpost',
      stageFormation: 'face_off',
    },
  },
  {
    id: 'coop_band_90',
    title: 'Co-op Banda · Festival Pôr do Sol',
    subtitle: 'Festival ao Ar Livre · 10 vidas do time · Meta 90%',
    badge: 'Co-op',
    rules: {
      ...DEFAULT_RULES,
      matchMode: 'coop_target',
      lives: 10,
      sharedTeamLives: true,
      targetAccuracy: 90,
      targetScore: 250000,
      bestOfRounds: 1,
      fireModeBonusMultiplier: 1.35,
      accuracyWeight: 50,
      comboWeight: 25,
      arenaId: 'festival_sunset',
      stageFormation: 'concert_line',
    },
  },
  {
    id: 'relay_tag_8bars',
    title: 'Revezamento · Estação Espacial',
    subtitle: 'Espaço Profundo · Passa a baqueta a cada 8 compassos',
    badge: 'Espaço',
    rules: {
      ...DEFAULT_RULES,
      matchMode: 'relay_tag',
      relayBars: 8,
      bestOfRounds: 1,
      maxPlayers: 6,
      accuracyWeight: 40,
      comboWeight: 25,
      arenaId: 'deep_space_station',
      stageFormation: 'circle_360',
      stageFxPyro: false,
    },
  },
  {
    id: 'free_jam_duel_60s',
    title: 'Duelo Livre · Cyberpunk Neon',
    subtitle: 'Cobertura Cyberpunk sob Chuva · 60s · Melhor de 3',
    badge: 'Cyberpunk',
    rules: {
      ...DEFAULT_RULES,
      matchMode: 'free_jam_duel',
      duelDurationSec: 60,
      bestOfRounds: 3,
      difficultyHandicap: false,
      fireModeBonusMultiplier: 1.0,
      accuracyWeight: 50,
      comboWeight: 50,
      syncCountdownSec: 4,
      arenaId: 'cyberpunk_rooftop',
      stageFormation: 'face_off',
      lightingMood: 'neon_pulse',
    },
  },
];

interface MultiplayerModStudioProps {
  user: User | null;
  initialRoomCode?: string | null;
  onBackToMod: () => void;
  onSyncRoomToQuestApp: (roomCode: string, roomName: string) => void;
  onRoomCodeChange?: (code: string | null) => void;
}

function getOrCreateClientId(): string {
  try {
    const existing = localStorage.getItem('ps_vr_mp_client_id');
    if (existing) return existing;
    const fresh = `web_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 10)}`;
    localStorage.setItem('ps_vr_mp_client_id', fresh);
    return fresh;
  } catch {
    return `web_${Date.now().toString(36)}`;
  }
}

async function callVrApi<T>(
  endpoint: string,
  method: 'GET' | 'POST',
  body?: Record<string, unknown>,
): Promise<T> {
  const url = `${VR_MULTIPLAYER_API_BASE}/${endpoint}`;
  const res = await fetch(url, {
    method,
    headers: method === 'POST' ? { 'Content-Type': 'application/json' } : undefined,
    body: method === 'POST' ? JSON.stringify(body ?? {}) : undefined,
  });
  const data = (await res.json()) as T & { ok?: boolean; error?: string };
  if (!res.ok || data.ok === false) {
    throw new Error(data.error || `Erro HTTP ${res.status}`);
  }
  return data;
}

export const MultiplayerModStudio: React.FC<MultiplayerModStudioProps> = ({
  user,
  initialRoomCode,
  onBackToMod,
  onSyncRoomToQuestApp,
  onRoomCodeChange,
}) => {
  const defaultNick = useMemo(
    () => user?.displayName || user?.email?.split('@')[0] || 'Baterista',
    [user],
  );

  // Builder / Lobby Config state
  const [rules, setRules] = useState<CustomMatchRules>({ ...DEFAULT_RULES });
  const [activePresetId, setActivePresetId] = useState<string>('score_attack_classic');
  const [displayName, setDisplayName] = useState(defaultNick);
  const [roomName, setRoomName] = useState('');
  const [difficulty, setDifficulty] = useState<'Easy' | 'Medium' | 'Hard' | 'Expert'>('Expert');
  const [platform, setPlatform] = useState<'quest' | 'pcvr' | 'web'>('quest');
  const [selectedSongId, setSelectedSongId] = useState<string>('demo_rock_anthem');
  const [customSongTitle, setCustomSongTitle] = useState<string>('Free Jam / Faixa Custom');
  const [customBpm, setCustomBpm] = useState<number>(120);
  const [communitySongs, setCommunitySongs] = useState<CommunitySongMeta[]>([]);

  // Join existing room form
  const [joinCode, setJoinCode] = useState(initialRoomCode || '');
  const [showJsonInspector, setShowJsonInspector] = useState(false);

  // Live room session
  const [roomState, setRoomState] = useState<VrRoomStateResponse | null>(null);
  const [myPlayerId, setMyPlayerId] = useState<string | null>(null);
  const [hostSecret, setHostSecret] = useState<string | null>(null);
  const [editingLiveRules, setEditingLiveRules] = useState(false);
  const [liveRulesDraft, setLiveRulesDraft] = useState<CustomMatchRules>({ ...DEFAULT_RULES });

  // UX feedback
  const [busyAction, setBusyAction] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedFlag, setCopiedFlag] = useState<'code' | 'link' | null>(null);
  const [countdownSecLeft, setCountdownSecLeft] = useState<number | null>(null);

  // Optional VR simulator state (to test rules/heartbeats directly from browser)
  const [simOpen, setSimOpen] = useState(false);
  const [simScore, setSimScore] = useState(0);
  const [simHits, setSimHits] = useState(0);
  const [simMisses, setSimMisses] = useState(0);
  const [simCombo, setSimCombo] = useState(0);
  const [simMaxCombo, setSimMaxCombo] = useState(0);
  const [simTime, setSimTime] = useState(0);
  const [simFire, setSimFire] = useState(false);

  useEffect(() => {
    setDisplayName((prev) => (prev === 'Baterista' && defaultNick !== 'Baterista' ? defaultNick : prev));
  }, [defaultNick]);

  useEffect(() => {
    void listCommunitySongs(30)
      .then((songs) => setCommunitySongs(songs))
      .catch(() => {});
  }, []);

  // Refresh live room state helper
  const refreshRoomState = useCallback(async (code: string) => {
    try {
      const fresh = await callVrApi<VrRoomStateResponse>(
        `state?roomCode=${encodeURIComponent(code)}`,
        'GET',
      );
      setRoomState(fresh);
    } catch {
      // keep last known state on transient poll blip
    }
  }, []);

  // Poll live room every 2.5s when inside a room
  useEffect(() => {
    const code = roomState?.room.code;
    if (!code) return;
    const id = window.setInterval(() => {
      void refreshRoomState(code);
    }, 2500);
    return () => window.clearInterval(id);
  }, [roomState?.room.code, refreshRoomState]);

  // Live synced countdown timer
  useEffect(() => {
    const startAt = roomState?.room.startAtMs || 0;
    if (!startAt || roomState?.room.status !== 'playing') {
      setCountdownSecLeft(null);
      return;
    }
    const tick = () => {
      const diff = Math.ceil((startAt - Date.now()) / 1000);
      setCountdownSecLeft(diff > 0 ? diff : null);
    };
    tick();
    const id = window.setInterval(tick, 250);
    return () => window.clearInterval(id);
  }, [roomState?.room.startAtMs, roomState?.room.status]);

  // If deep-linked with ?room=CODE, pre-populate joinCode
  useEffect(() => {
    if (initialRoomCode && !roomState) {
      setJoinCode(initialRoomCode);
    }
  }, [initialRoomCode, roomState]);

  const applyPreset = (preset: RulePreset) => {
    setActivePresetId(preset.id);
    setRules({ ...preset.rules });
  };

  const updateRule = <K extends keyof CustomMatchRules>(
    target: 'builder' | 'live',
    key: K,
    value: CustomMatchRules[K],
  ) => {
    const setter = target === 'builder' ? setRules : setLiveRulesDraft;
    if (target === 'builder') setActivePresetId('custom');
    setter((prev) => {
      const next = { ...prev, [key]: value };
      if (key === 'suddenDeath' && value === true) {
        next.lives = 1;
        next.matchMode = 'survival';
      }
      if (key === 'lives' && Number(value) > 1 && prev.suddenDeath) {
        next.suddenDeath = false;
      }
      return next;
    });
  };

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusyAction('create');
    try {
      const chosenSong = communitySongs.find((s) => s.id === selectedSongId);
      const songTitle =
        rules.matchMode === 'free_jam_duel'
          ? 'Duelo Livre de Rudimentos'
          : chosenSong
            ? chosenSong.title
            : customSongTitle.trim() || 'Faixa Custom';
      const songArtist =
        rules.matchMode === 'free_jam_duel'
          ? 'Paradiddle VR'
          : chosenSong
            ? chosenSong.artist
            : 'Paradiddle Studio';
      const bpm = chosenSong ? chosenSong.bpm || 120 : customBpm;

      const res = await callVrApi<VrRoomStateResponse>('create', 'POST', {
        displayName: displayName.trim() || 'Anfitrião',
        roomName: roomName.trim() || `${MATCH_MODE_META[rules.matchMode].short} · ${displayName.trim() || 'Sala'}`,
        difficulty,
        platform,
        clientId: getOrCreateClientId(),
        songId: rules.matchMode === 'free_jam_duel' ? 'demo_rock_anthem' : selectedSongId,
        songTitle,
        songArtist,
        bpm,
        songIds:
          rules.matchMode !== 'free_jam_duel' && chosenSong ? [chosenSong.id] : [],
        modIds: [],
        rules,
      });

      setRoomState(res);
      setMyPlayerId(res.playerId || res.room.hostPlayerId);
      setHostSecret(res.hostSecret || null);
      setLiveRulesDraft(res.room.rules);
      setEditingLiveRules(false);
      onRoomCodeChange?.(res.room.code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao criar sala multiplayer.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinCode.trim().toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6);
    if (clean.length !== 6) {
      setError('Digite o código de 6 caracteres da sala (ex: HWGW5E).');
      return;
    }
    setError(null);
    setBusyAction('join');
    try {
      const res = await callVrApi<VrRoomStateResponse>('join', 'POST', {
        roomCode: clean,
        displayName: displayName.trim() || 'Drummer',
        difficulty,
        platform,
        clientId: getOrCreateClientId(),
      });
      setRoomState(res);
      setMyPlayerId(res.playerId || null);
      setHostSecret(null);
      setLiveRulesDraft(res.room.rules);
      onRoomCodeChange?.(res.room.code);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao entrar na sala.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleHostAction = async (action: 'config' | 'start' | 'lobby', nextRound = false) => {
    if (!roomState || !hostSecret) return;
    setError(null);
    setBusyAction(action);
    try {
      const res = await callVrApi<VrRoomStateResponse>(action, 'POST', {
        roomCode: roomState.room.code,
        hostSecret,
        rules: editingLiveRules ? liveRulesDraft : roomState.room.rules,
        nextRound,
      });
      setRoomState(res);
      setLiveRulesDraft(res.room.rules);
      if (action === 'config') setEditingLiveRules(false);
      if (action === 'start') {
        setSimScore(0);
        setSimHits(0);
        setSimMisses(0);
        setSimCombo(0);
        setSimMaxCombo(0);
        setSimTime(0);
        setSimFire(false);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao atualizar sala.');
    } finally {
      setBusyAction(null);
    }
  };

  const handleSimEvent = async (kind: 'hit' | 'miss' | 'finish') => {
    if (!roomState || !myPlayerId) return;
    setBusyAction('sim');
    try {
      const nextHits = kind === 'hit' ? simHits + 8 : simHits;
      const nextMisses = kind === 'miss' ? simMisses + 1 : simMisses;
      const nextCombo = kind === 'hit' ? simCombo + 8 : kind === 'miss' ? 0 : simCombo;
      const nextMaxCombo = Math.max(simMaxCombo, nextCombo);
      const nextScore = kind === 'hit' ? simScore + (simFire ? 1800 : 1200) : simScore;
      const nextTime = simTime + 4;
      const totalNotes = Math.max(1, nextHits + nextMisses);
      const acc = Number(((nextHits / totalNotes) * 100).toFixed(1));

      setSimHits(nextHits);
      setSimMisses(nextMisses);
      setSimCombo(nextCombo);
      setSimMaxCombo(nextMaxCombo);
      setSimScore(nextScore);
      setSimTime(nextTime);

      const res = await callVrApi<VrRoomStateResponse>(
        kind === 'finish' ? 'finish' : 'heartbeat',
        'POST',
        {
          roomCode: roomState.room.code,
          playerId: myPlayerId,
          currentScore: nextScore,
          currentAccuracy: acc,
          currentComboCount: nextCombo,
          maxComboCount: nextMaxCombo,
          missedNotes: nextMisses,
          drumHits: nextHits,
          isFireModeOn: simFire,
          currentSongTime: nextTime,
        },
      );
      setRoomState(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao enviar simulação.');
    } finally {
      setBusyAction(null);
    }
  };

  const copyShare = (kind: 'code' | 'link') => {
    if (!roomState) return;
    const text =
      kind === 'code'
        ? roomState.room.code
        : `${window.location.origin}${window.location.pathname}#/multiplayer/${roomState.room.code}`;
    void navigator.clipboard.writeText(text).then(() => {
      setCopiedFlag(kind);
      window.setTimeout(() => setCopiedFlag(null), 1800);
    });
  };

  const renderRulesConfigurator = (
    current: CustomMatchRules,
    target: 'builder' | 'live',
  ) => {
    const modeInfo = MATCH_MODE_META[current.matchMode];
    const selectedArena = getArenaById(current.arenaId);
    return (
      <div className="space-y-5">
        {/* 10 Epic VR Arenas & Stage Customization */}
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider">
              1. Cenário 3D &amp; Ambiente da Arena VR (10 Cenários · Até 6 Jogadores)
            </div>
            <span className="text-[10px] font-mono text-zinc-400">
              {selectedArena.namePt} · {selectedArena.acousticProfile}
            </span>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-5 gap-2">
            {MULTIPLAYER_ARENAS.map((a) => {
              const active = current.arenaId === a.id;
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() => updateRule(target, 'arenaId', a.id)}
                  className={`rounded-lg border overflow-hidden text-left transition cursor-pointer ${
                    active
                      ? 'border-[#ff4d2e] ring-1 ring-[#ff4d2e] bg-[#18181c]'
                      : 'border-white/[0.08] hover:border-white/25 bg-[#09090b]'
                  }`}
                >
                  <div
                    className="h-11 px-2 py-1.5 flex flex-col justify-between relative"
                    style={{
                      background: `linear-gradient(155deg, ${a.skyTop} 0%, ${a.skyHorizon} 75%, ${a.primaryAccent} 100%)`,
                    }}
                  >
                    <span className="self-start px-1.5 py-0.2 rounded bg-black/65 text-[9px] font-mono text-zinc-100">
                      {a.category}
                    </span>
                    <div className="flex items-center gap-1">
                      <span
                        className="w-2 h-2 rounded-full border border-white/40"
                        style={{ backgroundColor: a.primaryAccent }}
                      />
                      <span
                        className="w-2 h-2 rounded-full border border-white/40"
                        style={{ backgroundColor: a.secondaryAccent }}
                      />
                    </div>
                  </div>
                  <div className="p-2">
                    <div className="text-[11px] font-semibold text-zinc-100 line-clamp-1">
                      {a.namePt}
                    </div>
                    <div className="text-[9px] text-zinc-400 line-clamp-2 mt-0.5 leading-snug">
                      {a.shortDesc}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Stage Formation, Lighting Mood, Time of Day & Stage FX */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 pt-1">
            <div className="rounded-lg bg-[#09090b] border border-white/[0.07] p-3 space-y-2.5">
              <div className="text-[11px] font-semibold text-zinc-200">
                Formação dos 6 Bateristas no Palco
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                {(Object.keys(STAGE_FORMATION_META) as VrStageFormation[]).map((f) => {
                  const fm = STAGE_FORMATION_META[f];
                  const active = current.stageFormation === f;
                  return (
                    <button
                      key={f}
                      type="button"
                      onClick={() => updateRule(target, 'stageFormation', f)}
                      className={`p-2 rounded-md border text-left transition cursor-pointer ${
                        active
                          ? 'bg-zinc-100 text-zinc-950 border-white font-semibold'
                          : 'bg-[#111114] border-white/[0.08] text-zinc-300 hover:border-white/20'
                      }`}
                    >
                      <div className="text-[11px]">{fm.short}</div>
                      <div
                        className={`text-[9px] mt-0.5 ${
                          active ? 'text-zinc-700 font-normal' : 'text-zinc-500'
                        }`}
                      >
                        {fm.desc}
                      </div>
                    </button>
                  );
                })}
              </div>
            </div>

            <div className="rounded-lg bg-[#09090b] border border-white/[0.07] p-3 space-y-2.5">
              <div className="grid grid-cols-2 gap-2">
                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">Paleta de Luzes DMX</span>
                  <select
                    value={current.lightingMood}
                    onChange={(e) =>
                      updateRule(target, 'lightingMood', e.target.value as VrLightingMood)
                    }
                    className="w-full px-2 py-1.5 rounded bg-[#111114] border border-white/[0.08] text-[11px] text-zinc-100 focus:outline-none"
                  >
                    {(Object.keys(LIGHTING_MOOD_META) as VrLightingMood[]).map((lm) => (
                      <option key={lm} value={lm}>
                        {LIGHTING_MOOD_META[lm].label}
                      </option>
                    ))}
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[10px] text-zinc-400">Horário / Céu</span>
                  <select
                    value={current.timeOfDay}
                    onChange={(e) =>
                      updateRule(target, 'timeOfDay', e.target.value as VrTimeOfDay)
                    }
                    className="w-full px-2 py-1.5 rounded bg-[#111114] border border-white/[0.08] text-[11px] text-zinc-100 focus:outline-none"
                  >
                    <option value="auto">Padrão do Cenário</option>
                    <option value="day">Dia Aberto</option>
                    <option value="sunset">Pôr do Sol</option>
                    <option value="night">Noite / Show</option>
                  </select>
                </label>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between text-[10px]">
                  <span className="text-zinc-400">Energia do Público / Plateia VR</span>
                  <span className="font-mono text-zinc-200">{current.crowdIntensity}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={current.crowdIntensity}
                  onChange={(e) => updateRule(target, 'crowdIntensity', Number(e.target.value))}
                  className="w-full accent-[#ff4d2e]"
                />
              </label>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-[11px] text-zinc-300">
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={current.stageFxLasers}
                    onChange={(e) => updateRule(target, 'stageFxLasers', e.target.checked)}
                    className="accent-[#ff4d2e] w-3.5 h-3.5"
                  />
                  <span>Lasers DMX ao Ritmo</span>
                </label>
                <label className="inline-flex items-center gap-1.5 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={current.stageFxPyro}
                    onChange={(e) => updateRule(target, 'stageFxPyro', e.target.checked)}
                    className="accent-[#ff4d2e] w-3.5 h-3.5"
                  />
                  <span>Pirotecnia &amp; Chamas</span>
                </label>
              </div>
            </div>
          </div>
        </div>

        {/* 5 Match Mode Cards */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider">
            2. Modo de Partida no VR
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
            {(Object.keys(MATCH_MODE_META) as VrMatchMode[]).map((m) => {
              const meta = MATCH_MODE_META[m];
              const active = current.matchMode === m;
              return (
                <button
                  key={m}
                  type="button"
                  onClick={() => updateRule(target, 'matchMode', m)}
                  className={`p-3 rounded-lg border text-left transition cursor-pointer ${
                    active
                      ? 'bg-[#ff4d2e]/12 border-[#ff4d2e] text-zinc-100'
                      : 'bg-[#09090b] border-white/[0.08] text-zinc-400 hover:border-white/20 hover:text-zinc-200'
                  }`}
                >
                  <div className="text-xs font-semibold flex items-center justify-between gap-1">
                    <span>{meta.label}</span>
                    {active && <span className="w-1.5 h-1.5 rounded-full bg-[#ff4d2e]" />}
                  </div>
                  <p className="text-[10px] text-zinc-400 mt-1 leading-relaxed">
                    {meta.description}
                  </p>
                </button>
              );
            })}
          </div>
          <div className="rounded-lg bg-[#09090b] border border-white/[0.06] px-3 py-2 text-[11px] text-zinc-400 flex items-center gap-2">
            <Zap className="w-3.5 h-3.5 text-[#ff6448] shrink-0" />
            <span>{modeInfo.hookInfo}</span>
          </div>
        </div>

        {/* Dynamic Custom Rules Grid (All Customizable Parameters) */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider">
            3. Personalizar Regras da Partida
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {/* Lives & Elimination Block */}
            <div className="rounded-lg bg-[#09090b] border border-white/[0.07] p-3.5 space-y-3">
              <div className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                <Heart className="w-3.5 h-3.5 text-rose-400" />
                <span>Vidas, Eliminação &amp; Metas</span>
              </div>

              {(current.matchMode === 'survival' || current.matchMode === 'coop_target') && (
                <label className="block space-y-1">
                  <div className="flex justify-between text-[11px]">
                    <span className="text-zinc-400">
                      {current.matchMode === 'coop_target' ? 'Vidas da Banda' : 'Vidas por Jogador'}
                    </span>
                    <span className="font-mono text-zinc-100">{current.lives} ❤</span>
                  </div>
                  <input
                    type="range"
                    min={1}
                    max={20}
                    value={current.lives}
                    onChange={(e) => updateRule(target, 'lives', Number(e.target.value))}
                    className="w-full accent-[#ff4d2e]"
                  />
                </label>
              )}

              {current.matchMode === 'survival' && (
                <label className="flex items-center justify-between gap-2 text-[11px] text-zinc-300 cursor-pointer">
                  <span>Morte Súbita (1 erro elimina na hora)</span>
                  <input
                    type="checkbox"
                    checked={current.suddenDeath}
                    onChange={(e) => updateRule(target, 'suddenDeath', e.target.checked)}
                    className="accent-[#ff4d2e] w-4 h-4"
                  />
                </label>
              )}

              {current.matchMode === 'coop_target' && (
                <>
                  <label className="flex items-center justify-between gap-2 text-[11px] text-zinc-300 cursor-pointer">
                    <span>Vidas compartilhadas pelo time</span>
                    <input
                      type="checkbox"
                      checked={current.sharedTeamLives}
                      onChange={(e) => updateRule(target, 'sharedTeamLives', e.target.checked)}
                      className="accent-[#ff4d2e] w-4 h-4"
                    />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-zinc-400">Meta de Precisão Coletiva</span>
                      <span className="font-mono text-emerald-300">{current.targetAccuracy}%</span>
                    </div>
                    <input
                      type="range"
                      min={50}
                      max={100}
                      value={current.targetAccuracy}
                      onChange={(e) => updateRule(target, 'targetAccuracy', Number(e.target.value))}
                      className="w-full accent-[#ff4d2e]"
                    />
                  </label>
                  <label className="block space-y-1">
                    <div className="flex justify-between text-[11px]">
                      <span className="text-zinc-400">Meta de Pontos do Time</span>
                      <span className="font-mono text-zinc-100">
                        {current.targetScore.toLocaleString('pt-BR')} pts
                      </span>
                    </div>
                    <input
                      type="range"
                      min={50000}
                      max={1000000}
                      step={25000}
                      value={current.targetScore}
                      onChange={(e) => updateRule(target, 'targetScore', Number(e.target.value))}
                      className="w-full accent-[#ff4d2e]"
                    />
                  </label>
                </>
              )}

              {current.matchMode === 'relay_tag' && (
                <div className="space-y-1.5">
                  <div className="text-[11px] text-zinc-400">Compassos por turno (Passa a Baqueta)</div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[4, 8, 16, 32].map((bars) => (
                      <button
                        key={bars}
                        type="button"
                        onClick={() => updateRule(target, 'relayBars', bars)}
                        className={`py-1.5 rounded text-xs font-mono border transition cursor-pointer ${
                          current.relayBars === bars
                            ? 'bg-zinc-100 text-zinc-950 border-white font-semibold'
                            : 'bg-[#111114] border-white/[0.08] text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        {bars}c
                      </button>
                    ))}
                  </div>
                </div>
              )}

              {current.matchMode === 'free_jam_duel' && (
                <div className="space-y-1.5">
                  <div className="text-[11px] text-zinc-400">Duração do Duelo Livre</div>
                  <div className="grid grid-cols-4 gap-1.5">
                    {[30, 60, 90, 120].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() => updateRule(target, 'duelDurationSec', sec)}
                        className={`py-1.5 rounded text-xs font-mono border transition cursor-pointer ${
                          current.duelDurationSec === sec
                            ? 'bg-zinc-100 text-zinc-950 border-white font-semibold'
                            : 'bg-[#111114] border-white/[0.08] text-zinc-400 hover:text-zinc-100'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
              )}

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-400">Precisão mínima eliminatória</span>
                  <span className="font-mono text-zinc-100">
                    {current.minAccuracyGate === 0 ? 'Desligada' : `${current.minAccuracyGate}%`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={95}
                  step={5}
                  value={current.minAccuracyGate}
                  onChange={(e) => updateRule(target, 'minAccuracyGate', Number(e.target.value))}
                  className="w-full accent-[#ff4d2e]"
                />
              </label>

              <div className="space-y-1.5">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-400">Melhor de Rodadas</span>
                  <span className="font-mono text-zinc-100">MD{current.bestOfRounds}</span>
                </div>
                <div className="grid grid-cols-3 gap-1.5">
                  {[1, 3, 5].map((r) => (
                    <button
                      key={r}
                      type="button"
                      onClick={() => updateRule(target, 'bestOfRounds', r)}
                      className={`py-1 rounded text-[11px] font-mono border transition cursor-pointer ${
                        current.bestOfRounds === r
                          ? 'bg-zinc-100 text-zinc-950 border-white font-semibold'
                          : 'bg-[#111114] border-white/[0.08] text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      {r === 1 ? '1 Rodada' : `Melhor de ${r}`}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {/* Scoring, Speed & Fair-Play Block */}
            <div className="rounded-lg bg-[#09090b] border border-white/[0.07] p-3.5 space-y-3">
              <div className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                <Sliders className="w-3.5 h-3.5 text-amber-400" />
                <span>Pontuação, Velocidade &amp; Equilíbrio</span>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-400">Velocidade da Música</span>
                  <span className="font-mono text-zinc-100">
                    {current.speedMultiplier.toFixed(2)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.5}
                  step={0.05}
                  value={current.speedMultiplier}
                  onChange={(e) => updateRule(target, 'speedMultiplier', Number(e.target.value))}
                  className="w-full accent-[#ff4d2e]"
                />
              </label>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-400">Multiplicador Fire Mode</span>
                  <span className="font-mono text-amber-300">
                    {current.fireModeBonusMultiplier.toFixed(2)}×
                  </span>
                </div>
                <input
                  type="range"
                  min={1.0}
                  max={2.0}
                  step={0.05}
                  value={current.fireModeBonusMultiplier}
                  onChange={(e) =>
                    updateRule(target, 'fireModeBonusMultiplier', Number(e.target.value))
                  }
                  className="w-full accent-[#ff4d2e]"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-zinc-400">Peso Precisão</span>
                    <span className="font-mono text-zinc-200">{current.accuracyWeight}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={current.accuracyWeight}
                    onChange={(e) => updateRule(target, 'accuracyWeight', Number(e.target.value))}
                    className="w-full accent-[#ff4d2e]"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-zinc-400">Peso Combo</span>
                    <span className="font-mono text-zinc-200">{current.comboWeight}</span>
                  </div>
                  <input
                    type="range"
                    min={0}
                    max={100}
                    step={5}
                    value={current.comboWeight}
                    onChange={(e) => updateRule(target, 'comboWeight', Number(e.target.value))}
                    className="w-full accent-[#ff4d2e]"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <div className="flex justify-between text-[11px]">
                  <span className="text-zinc-400">Penalidade por Erro</span>
                  <span className="font-mono text-rose-300">
                    {current.streakResetPenalty === 0 ? 'Sem penalidade' : `-${current.streakResetPenalty} pts`}
                  </span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={500}
                  step={50}
                  value={current.streakResetPenalty}
                  onChange={(e) => updateRule(target, 'streakResetPenalty', Number(e.target.value))}
                  className="w-full accent-[#ff4d2e]"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5 pt-0.5">
                <label className="block space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-zinc-400">Contagem Sync</span>
                    <span className="font-mono text-zinc-200">{current.syncCountdownSec}s</span>
                  </div>
                  <input
                    type="range"
                    min={3}
                    max={10}
                    value={current.syncCountdownSec}
                    onChange={(e) => updateRule(target, 'syncCountdownSec', Number(e.target.value))}
                    className="w-full accent-[#ff4d2e]"
                  />
                </label>

                <label className="block space-y-1">
                  <div className="flex justify-between text-[10px]">
                    <span className="text-zinc-400">Máx. Jogadores</span>
                    <span className="font-mono text-zinc-200">{current.maxPlayers} / 6</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={MAX_SIMULTANEOUS_PLAYERS}
                    value={Math.min(MAX_SIMULTANEOUS_PLAYERS, current.maxPlayers)}
                    onChange={(e) => updateRule(target, 'maxPlayers', Number(e.target.value))}
                    className="w-full accent-[#ff4d2e]"
                  />
                </label>
              </div>

              <div className="space-y-1.5 pt-1 border-t border-white/[0.06]">
                <label className="flex items-center justify-between gap-2 text-[11px] text-zinc-300 cursor-pointer">
                  <span>Handicap de dificuldade (Easy/Med/Hard/Expert)</span>
                  <input
                    type="checkbox"
                    checked={current.difficultyHandicap}
                    onChange={(e) => updateRule(target, 'difficultyHandicap', e.target.checked)}
                    className="accent-[#ff4d2e] w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 text-[11px] text-zinc-300 cursor-pointer">
                  <span>Exigir mesma dificuldade para todos</span>
                  <input
                    type="checkbox"
                    checked={current.requireSameDifficulty}
                    onChange={(e) => updateRule(target, 'requireSameDifficulty', e.target.checked)}
                    className="accent-[#ff4d2e] w-4 h-4"
                  />
                </label>
                <label className="flex items-center justify-between gap-2 text-[11px] text-zinc-300 cursor-pointer">
                  <span>Permitir entrada com partida em andamento</span>
                  <input
                    type="checkbox"
                    checked={current.allowMidJoin}
                    onChange={(e) => updateRule(target, 'allowMidJoin', e.target.checked)}
                    className="accent-[#ff4d2e] w-4 h-4"
                  />
                </label>
              </div>
            </div>
          </div>
        </div>
      </div>
    );
  };

  // ============================================================================
  // ACTIVE ROOM VIEW (LIVE MULTIPLAYER MATCH + HOST RULE CUSTOMIZER + VR SYNC)
  // ============================================================================
  if (roomState) {
    const { room, team, players } = roomState;
    const isHost = Boolean(hostSecret);
    const modeInfo = MATCH_MODE_META[room.rules.matchMode] || MATCH_MODE_META.score_attack;
    const activeRelayPlayer = players.find((p) => p.playerId === team.activeRelayPlayerId);

    return (
      <div className="flex-1 overflow-y-auto bg-[#09090b]">
        <div className="max-w-5xl mx-auto px-5 py-6 space-y-5">
          {/* Top Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <button
              type="button"
              onClick={onBackToMod}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-100 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar aos detalhes do Mod Multiplayer</span>
            </button>

            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => void refreshRoomState(room.code)}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg bg-[#111114] hover:bg-[#18181c] border border-white/[0.08] text-xs text-zinc-300 cursor-pointer"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                <span>Atualizar</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setRoomState(null);
                  setHostSecret(null);
                  setMyPlayerId(null);
                  setEditingLiveRules(false);
                  onRoomCodeChange?.(null);
                }}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18181c] hover:bg-rose-500/20 border border-white/[0.08] text-xs text-zinc-300 hover:text-rose-200 cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>Sair da Sala</span>
              </button>
            </div>
          </div>

          {error && (
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          {/* Room Header & Giant 6-char VR Code */}
          <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-5 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1.5 min-w-0">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#ff4d2e]/15 border border-[#ff4d2e]/35 text-[10px] font-mono font-semibold text-[#ff7860]">
                    {modeInfo.label.toUpperCase()}
                  </span>
                  <span
                    className={`px-2 py-0.5 rounded border text-[10px] font-mono uppercase ${
                      room.status === 'playing'
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                        : room.status === 'finished'
                          ? 'bg-amber-500/15 border-amber-500/35 text-amber-300'
                          : 'bg-zinc-800 border-white/10 text-zinc-300'
                    }`}
                  >
                    {room.status === 'playing'
                      ? countdownSecLeft !== null
                        ? `Iniciando em ${countdownSecLeft}s`
                        : 'Em Partida'
                      : room.status === 'finished'
                        ? 'Rodada Finalizada'
                        : 'Aguardando no Lobby'}
                  </span>
                  <span className="px-2 py-0.5 rounded bg-zinc-900 border border-white/[0.07] text-[10px] font-mono text-zinc-400">
                    Rodada {room.currentRound}/{room.rules.bestOfRounds}
                  </span>
                </div>

                <h1 className="text-xl font-bold text-zinc-100 truncate">{room.name}</h1>
                <div className="text-xs text-zinc-400 flex flex-wrap items-center gap-2">
                  <span>
                    Faixa: <b className="text-zinc-200">{room.songTitle}</b>
                  </span>
                  <span className="text-zinc-600">·</span>
                  <span className="font-mono">{room.bpm} BPM</span>
                  <span className="text-zinc-600">·</span>
                  <span className="font-mono">{room.rules.speedMultiplier.toFixed(2)}×</span>
                  <span className="text-zinc-600">·</span>
                  <span className="font-mono">
                    {players.length}/{room.rules.maxPlayers} jogadores
                  </span>
                </div>
              </div>

              {/* Giant Code Card for typing inside VR headset */}
              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-2 shrink-0">
                <div className="px-4 py-2.5 rounded-lg bg-[#09090b] border border-white/[0.12] flex items-center gap-3">
                  <div>
                    <div className="text-[9px] font-mono uppercase tracking-wider text-zinc-500">
                      Código para digitar no VR
                    </div>
                    <div className="text-2xl font-bold font-mono tracking-[0.22em] text-zinc-100 leading-tight">
                      {room.code}
                    </div>
                  </div>
                  <div className="flex flex-col gap-1">
                    <button
                      type="button"
                      onClick={() => copyShare('code')}
                      className="p-1.5 rounded bg-[#18181c] hover:bg-[#222228] text-zinc-300 cursor-pointer"
                      title="Copiar código"
                    >
                      {copiedFlag === 'code' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Copy className="w-3.5 h-3.5" />
                      )}
                    </button>
                    <button
                      type="button"
                      onClick={() => copyShare('link')}
                      className="p-1.5 rounded bg-[#18181c] hover:bg-[#222228] text-zinc-300 cursor-pointer"
                      title="Copiar link de convite"
                    >
                      {copiedFlag === 'link' ? (
                        <Check className="w-3.5 h-3.5 text-emerald-400" />
                      ) : (
                        <Link2 className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* Active Rules Summary Chips */}
            <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center gap-1.5 text-[11px] font-mono">
              <span className="px-2 py-0.5 rounded bg-purple-500/15 border border-purple-500/35 text-purple-200">
                Cenário: {getArenaById(room.rules.arenaId).namePt}
              </span>
              <span className="px-2 py-0.5 rounded bg-zinc-900 border border-white/[0.08] text-zinc-200">
                Palco: {STAGE_FORMATION_META[room.rules.stageFormation]?.short || 'Semicírculo'}
              </span>
              {(room.rules.matchMode === 'survival' || room.rules.matchMode === 'coop_target') && (
                <span className="px-2 py-0.5 rounded bg-rose-500/12 border border-rose-500/30 text-rose-200">
                  {room.rules.suddenDeath ? '☠ Morte Súbita (1 vida)' : `❤ ${room.rules.lives} vidas`}
                </span>
              )}
              {room.rules.matchMode === 'coop_target' && (
                <span className="px-2 py-0.5 rounded bg-emerald-500/12 border border-emerald-500/30 text-emerald-200">
                  Meta Co-op: {room.rules.targetAccuracy}% · {room.rules.targetScore.toLocaleString('pt-BR')} pts
                </span>
              )}
              {room.rules.matchMode === 'relay_tag' && (
                <span className="px-2 py-0.5 rounded bg-sky-500/12 border border-sky-500/30 text-sky-200">
                  Revezamento a cada {room.rules.relayBars} compassos
                </span>
              )}
              {room.rules.matchMode === 'free_jam_duel' && (
                <span className="px-2 py-0.5 rounded bg-purple-500/12 border border-purple-500/30 text-purple-200">
                  Duelo {room.rules.duelDurationSec}s
                </span>
              )}
              {room.rules.minAccuracyGate > 0 && (
                <span className="px-2 py-0.5 rounded bg-amber-500/12 border border-amber-500/30 text-amber-200">
                  Corte precisão: {room.rules.minAccuracyGate}%
                </span>
              )}
              <span className="px-2 py-0.5 rounded bg-zinc-900 border border-white/[0.07] text-zinc-300">
                Fire {room.rules.fireModeBonusMultiplier.toFixed(2)}×
              </span>
              {room.rules.difficultyHandicap && (
                <span className="px-2 py-0.5 rounded bg-zinc-900 border border-white/[0.07] text-zinc-300">
                  Handicap ON
                </span>
              )}
              {room.rules.requireSameDifficulty && (
                <span className="px-2 py-0.5 rounded bg-zinc-900 border border-white/[0.07] text-zinc-300">
                  Mesma Dificuldade ({room.difficulty})
                </span>
              )}
              {room.rules.streakResetPenalty > 0 && (
                <span className="px-2 py-0.5 rounded bg-zinc-900 border border-white/[0.07] text-rose-300">
                  -{room.rules.streakResetPenalty} pts/erro
                </span>
              )}
            </div>

            {/* Host & Quest Sync Action Bar */}
            <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
              <div className="flex flex-wrap items-center gap-2">
                {isHost && (
                  <>
                    <button
                      type="button"
                      disabled={busyAction !== null}
                      onClick={() => void handleHostAction('start', room.status === 'finished')}
                      className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#ff4d2e] hover:bg-[#ff5e42] disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
                    >
                      {busyAction === 'start' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3.5 h-3.5 fill-current" />
                      )}
                      <span>
                        {room.status === 'finished'
                          ? 'Iniciar Próxima Rodada'
                          : `Iniciar Partida (${room.rules.syncCountdownSec}s)`}
                      </span>
                    </button>

                    {room.status !== 'lobby' && (
                      <button
                        type="button"
                        disabled={busyAction !== null}
                        onClick={() => void handleHostAction('lobby')}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#18181c] hover:bg-[#222228] border border-white/[0.1] text-zinc-200 text-xs font-medium cursor-pointer"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Voltar ao Lobby</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => {
                        setLiveRulesDraft(room.rules);
                        setEditingLiveRules((v) => !v);
                      }}
                      className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-lg border text-xs font-medium transition cursor-pointer ${
                        editingLiveRules
                          ? 'bg-zinc-100 text-zinc-950 border-white font-semibold'
                          : 'bg-[#18181c] hover:bg-[#222228] border-white/[0.1] text-zinc-200'
                      }`}
                    >
                      <Settings2 className="w-3.5 h-3.5" />
                      <span>{editingLiveRules ? 'Fechar Editor de Regras' : 'Editar Regras da Sala'}</span>
                    </button>
                  </>
                )}
              </div>

              <button
                type="button"
                onClick={() => onSyncRoomToQuestApp(room.code, room.name)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#18181c] hover:bg-[#222228] border border-white/[0.1] text-zinc-200 text-xs font-medium cursor-pointer"
              >
                <Usb className="w-3.5 h-3.5 text-[#ff6448]" />
                <span>Sincronizar Músicas no Quest (App)</span>
              </button>
            </div>
          </div>

          {/* Live 3D Multiplayer Arena Stage (up to 6 real-time animated drummer slots) */}
          <MultiplayerArena3D
            arenaId={editingLiveRules ? liveRulesDraft.arenaId : room.rules.arenaId}
            formation={editingLiveRules ? liveRulesDraft.stageFormation : room.rules.stageFormation}
            maxPlayers={editingLiveRules ? liveRulesDraft.maxPlayers : room.rules.maxPlayers}
            lightingMood={editingLiveRules ? liveRulesDraft.lightingMood : room.rules.lightingMood}
            timeOfDay={editingLiveRules ? liveRulesDraft.timeOfDay : room.rules.timeOfDay}
            fxPyro={editingLiveRules ? liveRulesDraft.stageFxPyro : room.rules.stageFxPyro}
            fxLasers={editingLiveRules ? liveRulesDraft.stageFxLasers : room.rules.stageFxLasers}
            crowdIntensity={
              editingLiveRules ? liveRulesDraft.crowdIntensity : room.rules.crowdIntensity
            }
            bpm={room.bpm}
            players={players.map((p, i) => ({
              playerId: p.playerId,
              slotIndex: Number.isFinite(p.slotIndex) ? p.slotIndex : i % 6,
              displayName: p.displayName,
              platform: p.platform,
              difficulty: p.difficulty,
              effectiveScore: p.effectiveScore,
              accuracy: p.accuracy,
              isFireMode: p.isFireMode,
              eliminated: p.eliminated,
              isRelayTurn:
                room.rules.matchMode === 'relay_tag' && team.activeRelayPlayerId === p.playerId,
            }))}
            compact
          />

          {/* Live Host Rules Editor Drawer */}
          {isHost && editingLiveRules && (
            <div className="rounded-xl bg-[#111114] border border-[#ff4d2e]/40 p-5 space-y-4">
              <div className="flex items-center justify-between">
                <div className="text-sm font-semibold text-zinc-100">
                  Personalizar Regras da Sala {room.code} ao Vivo
                </div>
                <button
                  type="button"
                  disabled={busyAction !== null}
                  onClick={() => void handleHostAction('config')}
                  className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-lg bg-[#ff4d2e] hover:bg-[#ff5e42] text-white text-xs font-semibold cursor-pointer"
                >
                  {busyAction === 'config' ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <Check className="w-3.5 h-3.5" />
                  )}
                  <span>Salvar Regras na Sala</span>
                </button>
              </div>
              {renderRulesConfigurator(liveRulesDraft, 'live')}
            </div>
          )}

          {/* Mode-Specific Live Banner (Co-op / Relay) */}
          {room.rules.matchMode === 'coop_target' && (
            <div className="rounded-xl bg-[#111114] border border-emerald-500/30 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-emerald-300 flex items-center gap-1.5">
                  <Users className="w-4 h-4" />
                  <span>Progresso Coletivo da Banda (Co-op)</span>
                </span>
                {team.targetReached && (
                  <span className="px-2 py-0.5 rounded bg-emerald-500/20 text-emerald-200 text-[11px] font-semibold">
                    META ATINGIDA!
                  </span>
                )}
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                <div className="rounded-lg bg-[#09090b] p-3 space-y-1.5">
                  <div className="flex justify-between text-zinc-400">
                    <span>Precisão da Banda</span>
                    <span className="font-mono text-zinc-100">
                      {team.teamAccuracy}% / {room.rules.targetAccuracy}%
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-400 transition-all"
                      style={{
                        width: `${Math.min(100, (team.teamAccuracy / Math.max(1, room.rules.targetAccuracy)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
                <div className="rounded-lg bg-[#09090b] p-3 space-y-1.5">
                  <div className="flex justify-between text-zinc-400">
                    <span>Pontuação Coletiva</span>
                    <span className="font-mono text-zinc-100">
                      {team.teamScore.toLocaleString('pt-BR')} /{' '}
                      {room.rules.targetScore.toLocaleString('pt-BR')}
                    </span>
                  </div>
                  <div className="h-2 rounded-full bg-zinc-800 overflow-hidden">
                    <div
                      className="h-full bg-[#ff4d2e] transition-all"
                      style={{
                        width: `${Math.min(100, (team.teamScore / Math.max(1, room.rules.targetScore)) * 100)}%`,
                      }}
                    />
                  </div>
                </div>
                <div className="rounded-lg bg-[#09090b] p-3 flex items-center justify-between">
                  <span className="text-zinc-400">Vidas do Time</span>
                  <span className="font-mono text-base font-bold text-rose-300">
                    {team.teamLivesRemaining} / {room.rules.lives} ❤
                  </span>
                </div>
              </div>
            </div>
          )}

          {room.rules.matchMode === 'relay_tag' && activeRelayPlayer && (
            <div className="rounded-xl bg-[#111114] border border-sky-500/30 p-4 flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <Repeat className="w-5 h-5 text-sky-400" />
                <div>
                  <div className="text-[11px] font-mono uppercase text-sky-300">
                    Turno #{team.relayTurnIndex + 1} · Troca a cada {room.rules.relayBars} compassos
                  </div>
                  <div className="text-sm font-semibold text-zinc-100">
                    Baterista ativo agora: {activeRelayPlayer.displayName}
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* Live VR Leaderboard */}
          <div className="rounded-xl bg-[#111114] border border-white/[0.08] overflow-hidden">
            <div className="px-4 py-3 bg-[#0d0d10] border-b border-white/[0.07] flex items-center justify-between">
              <div className="text-xs font-semibold text-zinc-100 flex items-center gap-2">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>Placar ao Vivo (Sincronizado com Mod UE 5.4)</span>
              </div>
              <span className="text-[10px] font-mono text-zinc-500">Polling 2.5s · HttpBlueprint</span>
            </div>

            <div className="divide-y divide-white/[0.06]">
              {players.map((p, idx) => {
                const isMe = p.playerId === myPlayerId;
                const isRelayTurn =
                  room.rules.matchMode === 'relay_tag' && team.activeRelayPlayerId === p.playerId;
                return (
                  <div
                    key={p.playerId}
                    className={`px-4 py-3 flex flex-wrap items-center justify-between gap-3 ${
                      p.eliminated
                        ? 'opacity-55 bg-rose-950/15'
                        : isRelayTurn
                          ? 'bg-sky-500/10'
                          : isMe
                            ? 'bg-white/[0.03]'
                            : ''
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-6 h-6 rounded-full flex items-center justify-center text-xs font-mono font-bold shrink-0 ${
                          idx === 0 && !p.eliminated
                            ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                            : 'bg-zinc-900 text-zinc-400 border border-white/10'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span
                            className="w-2 h-2 rounded-full shrink-0"
                            style={{
                              backgroundColor:
                                PLAYER_SLOT_COLORS[(p.slotIndex ?? idx) % PLAYER_SLOT_COLORS.length],
                            }}
                            title={`Slot ${(p.slotIndex ?? idx) + 1}`}
                          />
                          <span className="text-xs font-semibold text-zinc-100 truncate">
                            {p.displayName}
                          </span>
                          {p.isHost && <Crown className="w-3.5 h-3.5 text-amber-400 shrink-0" />}
                          {isMe && (
                            <span className="px-1.5 py-0.2 rounded bg-zinc-800 text-[9px] font-mono text-zinc-300">
                              VOCÊ
                            </span>
                          )}
                          <span className="px-1.5 py-0.2 rounded bg-zinc-900 border border-white/[0.08] text-[9px] font-mono uppercase text-zinc-400">
                            {p.platform} · {p.difficulty}
                          </span>
                          {p.isFireMode && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-amber-500/20 text-amber-300 text-[9px] font-mono">
                              <Flame className="w-2.5 h-2.5" /> FIRE
                            </span>
                          )}
                          {p.eliminated && (
                            <span className="inline-flex items-center gap-0.5 px-1.5 py-0.2 rounded bg-rose-500/20 text-rose-300 text-[9px] font-mono font-semibold">
                              <Skull className="w-2.5 h-2.5" /> ELIMINADO
                            </span>
                          )}
                        </div>
                        <div className="text-[10px] font-mono text-zinc-500 mt-0.5">
                          Precisão {p.accuracy.toFixed(1)}% · Combo máx {p.maxCombo} · Erros{' '}
                          {p.missedNotes}
                          {room.rules.bestOfRounds > 1 && ` · Vitórias: ${p.roundWins}`}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-4 shrink-0 font-mono">
                      {room.rules.matchMode === 'survival' && (
                        <span className="text-xs text-rose-300">
                          {p.livesRemaining} ❤
                        </span>
                      )}
                      <div className="text-right">
                        <div className="text-sm font-bold text-zinc-100">
                          {p.effectiveScore.toLocaleString('pt-BR')}
                        </div>
                        <div className="text-[9px] text-zinc-500">pts efetivos</div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Interactive VR Telemetry Test Simulator (so users can test rules without headset) */}
          <div className="rounded-xl bg-[#111114] border border-white/[0.08] overflow-hidden">
            <button
              type="button"
              onClick={() => setSimOpen((v) => !v)}
              className="w-full px-4 py-3 flex items-center justify-between text-xs text-zinc-300 hover:bg-white/[0.02] cursor-pointer"
            >
              <span className="font-semibold flex items-center gap-2">
                <Gamepad2 className="w-4 h-4 text-[#ff6448]" />
                <span>Simular Telemetria do Mod VR (Testar Regras sem o Headset)</span>
              </span>
              <span className="text-[11px] text-zinc-500">{simOpen ? 'Ocultar' : 'Abrir simulador'}</span>
            </button>
            {simOpen && (
              <div className="px-4 pb-4 pt-1 border-t border-white/[0.06] flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleSimEvent('hit')}
                    className="px-3 py-1.5 rounded-md bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    +8 Acertos (Heartbeat)
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleSimEvent('miss')}
                    className="px-3 py-1.5 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    +1 Erro (Testar Vida/Penalidade)
                  </button>
                  <button
                    type="button"
                    onClick={() => setSimFire((v) => !v)}
                    className={`px-3 py-1.5 rounded-md border text-xs font-semibold cursor-pointer ${
                      simFire
                        ? 'bg-amber-500/20 border-amber-400 text-amber-200'
                        : 'bg-[#18181c] border-white/10 text-zinc-300'
                    }`}
                  >
                    Fire Mode: {simFire ? 'ON' : 'OFF'}
                  </button>
                  <button
                    type="button"
                    disabled={busyAction !== null}
                    onClick={() => void handleSimEvent('finish')}
                    className="px-3 py-1.5 rounded-md bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold cursor-pointer"
                  >
                    Finalizar Faixa (Finish)
                  </button>
                </div>
                <span className="text-[11px] font-mono text-zinc-500">
                  Envia POST /heartbeat real para vrMultiplayer
                </span>
              </div>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ============================================================================
  // PRE-LOBBY VIEW: CUSTOMIZABLE RULES STUDIO + JOIN ROOM BY 6-CHAR CODE
  // ============================================================================
  return (
    <div className="flex-1 overflow-y-auto bg-[#09090b]">
      <div className="max-w-6xl mx-auto px-5 py-6 space-y-6">
        {/* Top Back Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/[0.07] pb-4">
          <div className="space-y-1">
            <button
              type="button"
              onClick={onBackToMod}
              className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-100 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Voltar aos detalhes do Mod Multiplayer</span>
            </button>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-100 flex items-center gap-2">
              <Swords className="w-6 h-6 text-[#ff4d2e]" />
              <span>Configurador de Partida Multiplayer VR</span>
            </h1>
            <p className="text-xs text-zinc-400 max-w-2xl">
              Personalize até <b className="text-zinc-200">6 bateristas simultâneos</b> em{' '}
              <b className="text-zinc-200">10 cenários 3D</b> (Estádio, Festival, Espaço, Marte,
              Cyberpunk, Vulcão, Jazz, Aurora, Cânion e Synthwave) com 5 modos e regras completas via{' '}
              <span className="font-mono text-zinc-300">HttpBlueprint</span>.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowJsonInspector((v) => !v)}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#111114] hover:bg-[#18181c] border border-white/[0.08] text-xs text-zinc-300 cursor-pointer"
          >
            <Code2 className="w-3.5 h-3.5 text-[#ff6448]" />
            <span>{showJsonInspector ? 'Ocultar JSON UE 5.4' : 'Ver JSON UE 5.4'}</span>
          </button>
        </div>

        {error && (
          <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200 flex items-center gap-2">
            <ShieldAlert className="w-4 h-4 shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {showJsonInspector && (
          <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
              <span className="font-semibold text-zinc-200">
                Payload enviado pelo Mod UE 5.4 (ParadiddleMultiplayer · Chunk 21)
              </span>
              <span className="font-mono text-[10px] text-emerald-300">
                POST {VR_MULTIPLAYER_API_BASE}/create
              </span>
            </div>
            <pre className="p-3 rounded-lg bg-[#09090b] border border-white/[0.06] text-[11px] font-mono text-zinc-300 overflow-x-auto max-h-56">
              {JSON.stringify({ rules }, null, 2)}
            </pre>
          </div>
        )}

        {/* Live Interactive 3D Preview of the Selected Arena & 6 Drummer Slots */}
        <MultiplayerArena3D
          arenaId={rules.arenaId}
          formation={rules.stageFormation}
          maxPlayers={rules.maxPlayers}
          lightingMood={rules.lightingMood}
          timeOfDay={rules.timeOfDay}
          fxPyro={rules.stageFxPyro}
          fxLasers={rules.stageFxLasers}
          crowdIntensity={rules.crowdIntensity}
          bpm={customBpm}
        />

        {/* Quick 1-Click Presets (matching DT_MultiplayerPresets.json) */}
        <div className="space-y-2">
          <div className="text-[11px] font-semibold text-zinc-400 uppercase tracking-wider flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-[#ff6448]" />
            <span>Presets Oficiais (clique para carregar e depois ajuste qualquer regra)</span>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
            {PRESETS.map((preset) => {
              const selected = activePresetId === preset.id;
              return (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className={`p-3 rounded-xl border text-left transition cursor-pointer ${
                    selected
                      ? 'bg-[#18181c] border-[#ff4d2e] text-zinc-100'
                      : 'bg-[#111114] border-white/[0.08] hover:border-white/20 text-zinc-300'
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold">{preset.title}</span>
                    <span className="px-1.5 py-0.5 rounded bg-white/[0.06] text-[9px] font-mono text-zinc-300 shrink-0">
                      {preset.badge}
                    </span>
                  </div>
                  <p className="text-[11px] text-zinc-400 mt-1">{preset.subtitle}</p>
                </button>
              );
            })}
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">
          {/* Left: Full Customizable Rules Builder + Create Room Form */}
          <form
            onSubmit={handleCreateRoom}
            className="rounded-xl bg-[#111114] border border-white/[0.08] p-5 space-y-5"
          >
            {renderRulesConfigurator(rules, 'builder')}

            {/* Room Identity & Song Selection */}
            <div className="pt-4 border-t border-white/[0.07] space-y-3">
              <div className="text-[11px] font-semibold text-zinc-300 uppercase tracking-wider">
                4. Detalhes da Sala &amp; Faixa
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-400">Seu Apelido</span>
                  <input
                    type="text"
                    maxLength={32}
                    required
                    value={displayName}
                    onChange={(e) => setDisplayName(e.target.value)}
                    placeholder="Ex: RaphaelDrums"
                    className="w-full px-3 py-2 rounded-lg bg-[#09090b] border border-white/[0.09] text-xs text-zinc-100 focus:outline-none focus:border-[#ff4d2e]"
                  />
                </label>
                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-400">Nome da Sala (opcional)</span>
                  <input
                    type="text"
                    maxLength={60}
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder="Ex: Sexta do Rock · Morte Súbita"
                    className="w-full px-3 py-2 rounded-lg bg-[#09090b] border border-white/[0.09] text-xs text-zinc-100 focus:outline-none focus:border-[#ff4d2e]"
                  />
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-400">Dificuldade Padrão</span>
                  <select
                    value={difficulty}
                    onChange={(e) =>
                      setDifficulty(e.target.value as 'Easy' | 'Medium' | 'Hard' | 'Expert')
                    }
                    className="w-full px-3 py-2 rounded-lg bg-[#09090b] border border-white/[0.09] text-xs text-zinc-100 focus:outline-none"
                  >
                    <option value="Easy">Easy</option>
                    <option value="Medium">Medium</option>
                    <option value="Hard">Hard</option>
                    <option value="Expert">Expert</option>
                  </select>
                </label>

                <label className="space-y-1">
                  <span className="text-[11px] text-zinc-400">Sua Plataforma</span>
                  <select
                    value={platform}
                    onChange={(e) => setPlatform(e.target.value as 'quest' | 'pcvr' | 'web')}
                    className="w-full px-3 py-2 rounded-lg bg-[#09090b] border border-white/[0.09] text-xs text-zinc-100 focus:outline-none"
                  >
                    <option value="quest">Meta Quest 2 / 3 / 3S</option>
                    <option value="pcvr">PCVR (SteamVR / Link)</option>
                    <option value="web">Web / Espectador</option>
                  </select>
                </label>
              </div>

              {rules.matchMode !== 'free_jam_duel' && (
                <div className="grid grid-cols-1 sm:grid-cols-[minmax(0,1fr)_110px] gap-3">
                  <label className="space-y-1">
                    <span className="text-[11px] text-zinc-400">
                      Música da Comunidade (para sincronizar no Quest)
                    </span>
                    <select
                      value={selectedSongId}
                      onChange={(e) => setSelectedSongId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#09090b] border border-white/[0.09] text-xs text-zinc-100 focus:outline-none"
                    >
                      <option value="demo_rock_anthem">Qualquer faixa local no Paradiddle VR</option>
                      {communitySongs.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title} — {s.artist} ({Math.round(s.bpm || 120)} BPM)
                        </option>
                      ))}
                    </select>
                  </label>
                  {selectedSongId === 'demo_rock_anthem' && (
                    <label className="space-y-1">
                      <span className="text-[11px] text-zinc-400">BPM Ref.</span>
                      <input
                        type="number"
                        min={40}
                        max={240}
                        value={customBpm}
                        onChange={(e) => setCustomBpm(Number(e.target.value) || 120)}
                        className="w-full px-3 py-2 rounded-lg bg-[#09090b] border border-white/[0.09] text-xs font-mono text-zinc-100"
                      />
                    </label>
                  )}
                </div>
              )}

              {selectedSongId === 'demo_rock_anthem' && rules.matchMode !== 'free_jam_duel' && (
                <label className="block space-y-1">
                  <span className="text-[11px] text-zinc-400">Nome da faixa escolhida no VR</span>
                  <input
                    type="text"
                    maxLength={80}
                    value={customSongTitle}
                    onChange={(e) => setCustomSongTitle(e.target.value)}
                    className="w-full px-3 py-2 rounded-lg bg-[#09090b] border border-white/[0.09] text-xs text-zinc-100"
                  />
                </label>
              )}

              <button
                type="submit"
                disabled={busyAction !== null}
                className="w-full flex items-center justify-center gap-2 py-2.5 px-4 rounded-lg bg-[#ff4d2e] hover:bg-[#ff5e42] disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
              >
                {busyAction === 'create' ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Swords className="w-4 h-4" />
                )}
                <span>Criar Sala Customizada e Gerar Código VR</span>
              </button>
            </div>
          </form>

          {/* Right Column: Join Room by Code + How Mod Works in VR */}
          <aside className="space-y-4">
            <form
              onSubmit={handleJoinRoom}
              className="rounded-xl bg-[#111114] border border-white/[0.08] p-4 space-y-3"
            >
              <div className="text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
                <LogIn className="w-4 h-4 text-[#ff6448]" />
                <span>Entrar em Sala Existente</span>
              </div>
              <p className="text-[11px] text-zinc-400 leading-relaxed">
                Recebeu um código de 6 letras/números de outro baterista? Entre na sala e herde
                todas as regras customizadas automaticamente.
              </p>
              <input
                type="text"
                maxLength={6}
                value={joinCode}
                onChange={(e) =>
                  setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, 6))
                }
                placeholder="EX: HWGW5E"
                className="w-full px-3 py-2.5 rounded-lg bg-[#09090b] border border-white/[0.12] text-center text-lg font-mono font-bold tracking-[0.25em] text-zinc-100 focus:outline-none focus:border-[#ff4d2e]"
              />
              <button
                type="submit"
                disabled={busyAction !== null || joinCode.trim().length < 6}
                className="w-full py-2 rounded-lg bg-zinc-100 hover:bg-white disabled:opacity-40 text-zinc-950 text-xs font-semibold transition cursor-pointer"
              >
                {busyAction === 'join' ? 'Entrando...' : 'Entrar na Sala'}
              </button>
            </form>

            <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-4 space-y-2.5 text-[11px] text-zinc-400">
              <div className="text-xs font-semibold text-zinc-100">
                Como funciona dentro do Paradiddle VR
              </div>
              <ol className="list-decimal pl-4 space-y-1.5 leading-relaxed">
                <li>
                  Configure os 10 cenários 3D, formação de palco, 5 modos e regras aqui (ou direto no painel 3D dentro do mod VR).
                </li>
                <li>
                  Compartilhe o código de 6 dígitos com até 6 bateristas simultâneos (Quest 2/3/3S e PCVR).
                </li>
                <li>
                  O mod <span className="font-mono text-zinc-200">ParadiddleMultiplayer.pak</span>{' '}
                  usa o plugin nativo <span className="font-mono text-zinc-200">HttpBlueprint</span>{' '}
                  e aplica vidas, handicap, contagem sincronizada e placar ao vivo dentro do headset.
                </li>
              </ol>
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
