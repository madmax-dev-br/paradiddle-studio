import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  Copy,
  Crown,
  Flame,
  Gamepad2,
  Link2,
  Loader2,
  LogOut,
  Music,
  Package,
  Play,
  RotateCcw,
  ShieldCheck,
  Swords,
  Trophy,
  Usb,
  Users,
} from 'lucide-react';
import {
  CanonicalDrumId,
  DifficultyName,
  PlayScoreState,
  ProjectData,
} from '../types/paradiddle';
import { User } from '../firebase/config';
import {
  CommunitySongMeta,
  listCommunitySongs,
  loadCommunitySongFull,
} from '../firebase/communityService';
import { OFFICIAL_STUDIO_MODS } from '../firebase/modsService';
import {
  createMultiplayerRoom,
  joinMultiplayerRoom,
  leaveMultiplayerRoom,
  RoomDoc,
  RoomMode,
  RoomPlayer,
  submitMultiplayerScore,
  subscribeRoom,
  subscribeRoomPlayers,
  updateMultiplayerRoomState,
} from '../firebase/roomsService';
import { DEMO_PROJECTS } from '../utils/demoCharts';
import { filterDifficultyShared } from '../utils/browserEngine';
import { KEY_TO_DRUM, MIDI_NOTE_TO_DRUM } from '../utils/drumKitConfig';
import { resolveStemUrl } from '../utils/apiBase';
import { drumSynth } from '../audio/DrumSynthEngine';
import { stemPlayer } from '../audio/StemPlayer';
import { startBackgroundAudioClock } from '../audio/backgroundClock';
import { DrumStage3D, DrumStage3DHandle } from './DrumStage3D';

interface MultiplayerViewProps {
  user: User | null;
  initialRoomCode?: string | null;
  onRequireAuth: (reason?: string) => void;
  onSyncRoomToQuestApp: (roomCode: string, roomName: string) => void;
  onRoomCodeChange?: (code: string | null) => void;
}

const INITIAL_SCORE: PlayScoreState = {
  score: 0,
  combo: 0,
  maxCombo: 0,
  perfect: 0,
  good: 0,
  miss: 0,
  lastJudgment: null,
};

const MODE_INFO: Record<RoomMode, { label: string; desc: string }> = {
  battle: {
    label: 'Batalha (Placar 1v1 / Grupo)',
    desc: 'Competição ao vivo de precisão, combo e pontuação na mesma música.',
  },
  coop: {
    label: 'Co-op (Banda Unida)',
    desc: 'Somem a pontuação e a precisão média do grupo inteiro tocando juntos.',
  },
  quest_sync: {
    label: 'Sync Meta Quest VR',
    desc: 'Sincronize músicas e mods da sala em 1 clique no Quest de todos os amigos.',
  },
};

export const MultiplayerView: React.FC<MultiplayerViewProps> = ({
  user,
  initialRoomCode,
  onRequireAuth,
  onSyncRoomToQuestApp,
  onRoomCodeChange,
}) => {
  const [communitySongs, setCommunitySongs] = useState<CommunitySongMeta[]>([]);
  const [loadingSongs, setLoadingSongs] = useState(true);

  // Create form state
  const [roomName, setRoomName] = useState('');
  const [mode, setMode] = useState<RoomMode>('battle');
  const [difficulty, setDifficulty] = useState<DifficultyName>('Expert');
  const [selectedSongId, setSelectedSongId] = useState<string>('demo_rock_anthem');
  const [selectedModIds, setSelectedModIds] = useState<string[]>([]);
  const [creating, setCreating] = useState(false);

  // Join form state
  const [joinCode, setJoinCode] = useState((initialRoomCode || '').toUpperCase());
  const [guestNick, setGuestNick] = useState('');
  const [joining, setJoining] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  // Active room state
  const [activeRoomCode, setActiveRoomCode] = useState<string | null>(null);
  const [selfPlayerId, setSelfPlayerId] = useState<string | null>(null);
  const [room, setRoom] = useState<RoomDoc | null>(null);
  const [players, setPlayers] = useState<RoomPlayer[]>([]);
  const [copiedKey, setCopiedKey] = useState<'code' | 'link' | null>(null);
  const [busyAction, setBusyAction] = useState(false);

  // Active song chart & live gameplay state
  const [roomProject, setRoomProject] = useState<ProjectData>(() => structuredClone(DEMO_PROJECTS[0]));
  const [loadingSongChart, setLoadingSongChart] = useState(false);
  const [countdownSec, setCountdownSec] = useState<number | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [displayTime, setDisplayTime] = useState(0);
  const [playScore, setPlayScore] = useState<PlayScoreState>(INITIAL_SCORE);

  const stageRef = useRef<DrumStage3DHandle | null>(null);
  const visualTimeRef = useRef(0);
  const audioTimeRef = useRef(0);
  const isPlayingRef = useRef(false);
  const lastAudioIdxRef = useRef(-1);
  const lastVisualIdxRef = useRef(-1);
  const hitNoteIdsRef = useRef<Set<string>>(new Set());
  const missedNoteIdsRef = useRef<Set<string>>(new Set());
  const mutedLanesRef = useRef<Set<CanonicalDrumId>>(new Set());
  const activeEventsRef = useRef(roomProject.events);
  const playScoreRef = useRef(playScore);
  playScoreRef.current = playScore;
  const roomProjectRef = useRef(roomProject);
  roomProjectRef.current = roomProject;
  const activeRoomCodeRef = useRef(activeRoomCode);
  activeRoomCodeRef.current = activeRoomCode;
  const startedForStartAtRef = useRef<number>(0);

  const activeDifficulty: DifficultyName = room?.difficulty || difficulty;
  const activeEvents = useMemo(
    () => filterDifficultyShared(roomProject.events, activeDifficulty),
    [roomProject.events, activeDifficulty],
  );
  activeEventsRef.current = activeEvents;

  // Load community song list for room selector
  useEffect(() => {
    let mounted = true;
    void listCommunitySongs()
      .then((list) => {
        if (!mounted) return;
        setCommunitySongs(list);
        if (list.length > 0) {
          setSelectedSongId(list[0].id);
        }
      })
      .catch(() => {})
      .finally(() => {
        if (mounted) setLoadingSongs(false);
      });
    return () => {
      mounted = false;
    };
  }, []);

  // Auto-fill join code from URL hash #/multiplayer/ABC123
  useEffect(() => {
    if (initialRoomCode && !activeRoomCode) {
      setJoinCode(initialRoomCode.toUpperCase());
    }
  }, [initialRoomCode, activeRoomCode]);

  // Subscribe to Firestore room & players when inside a room
  useEffect(() => {
    if (!activeRoomCode) {
      setRoom(null);
      setPlayers([]);
      return;
    }
    const unsubRoom = subscribeRoom(
      activeRoomCode,
      (data) => {
        if (!data) {
          setFormError('Esta sala foi encerrada ou expirou.');
          setActiveRoomCode(null);
          onRoomCodeChange?.(null);
          return;
        }
        setRoom(data);
      },
      (err) => setFormError(err.message),
    );
    const unsubPlayers = subscribeRoomPlayers(activeRoomCode, setPlayers);
    return () => {
      unsubRoom();
      unsubPlayers();
    };
  }, [activeRoomCode, onRoomCodeChange]);

  // Load selected song chart + audio stems whenever room.songId changes
  useEffect(() => {
    if (!room?.songId) return;
    let cancelled = false;
    if (room.songId === 'demo_rock_anthem' || room.songId.startsWith('demo_')) {
      const demo = DEMO_PROJECTS.find((p) => p.project_id === room.songId) || DEMO_PROJECTS[0];
      setRoomProject(structuredClone(demo));
      void stemPlayer.loadStems(null, null);
      return;
    }
    setLoadingSongChart(true);
    loadCommunitySongFull(room.songId)
      .then(({ project }) => {
        if (cancelled) return;
        setRoomProject(project);
        void stemPlayer.loadStems(
          resolveStemUrl(project.stems?.song),
          resolveStemUrl(project.stems?.drums),
        );
      })
      .catch(() => {
        if (!cancelled) setRoomProject(structuredClone(DEMO_PROJECTS[0]));
      })
      .finally(() => {
        if (!cancelled) setLoadingSongChart(false);
      });
    return () => {
      cancelled = true;
    };
  }, [room?.songId]);

  // Cleanup audio when leaving view
  useEffect(() => {
    return () => {
      isPlayingRef.current = false;
      drumSynth.cancelScheduled();
      stemPlayer.pause();
    };
  }, []);

  const stopLocalMatch = useCallback(() => {
    isPlayingRef.current = false;
    setIsPlaying(false);
    setCountdownSec(null);
    drumSynth.cancelScheduled();
    stemPlayer.pause();
    visualTimeRef.current = 0;
    audioTimeRef.current = 0;
    lastAudioIdxRef.current = -1;
    lastVisualIdxRef.current = -1;
    hitNoteIdsRef.current.clear();
    missedNoteIdsRef.current.clear();
    setDisplayTime(0);
  }, []);

  // Synchronized countdown + match start driven by server `room.startAtMs`
  useEffect(() => {
    if (!room) return;
    if (room.status !== 'playing' || !room.startAtMs) {
      startedForStartAtRef.current = 0;
      if (isPlayingRef.current) stopLocalMatch();
      return;
    }
    if (startedForStartAtRef.current === room.startAtMs) return;

    const timer = window.setInterval(() => {
      const remainingMs = room.startAtMs - Date.now();
      if (remainingMs > 100) {
        setCountdownSec(Math.ceil(remainingMs / 1000));
        return;
      }
      window.clearInterval(timer);
      startedForStartAtRef.current = room.startAtMs;
      setCountdownSec(null);
      setPlayScore(INITIAL_SCORE);
      hitNoteIdsRef.current.clear();
      missedNoteIdsRef.current.clear();
      visualTimeRef.current = 0;
      audioTimeRef.current = 0;
      lastAudioIdxRef.current = -1;
      lastVisualIdxRef.current = -1;
      setDisplayTime(0);
      drumSynth.ensureContext();
      stemPlayer.setVolumes(0.85, false, 0.15, true);
      stemPlayer.setPlaybackRate(1.0);
      stemPlayer.playAt(0);
      isPlayingRef.current = true;
      setIsPlaying(true);
    }, 60);

    return () => window.clearInterval(timer);
  }, [room?.status, room?.startAtMs, stopLocalMatch]);

  // Live Score Heartbeat (every 2 seconds while playing)
  useEffect(() => {
    if (!isPlaying || !activeRoomCode) return;
    const id = window.setInterval(() => {
      const sc = playScoreRef.current;
      const judged = sc.perfect + sc.good + sc.miss;
      const accuracy =
        judged > 0 ? Math.round(((sc.perfect + sc.good * 0.7) / judged) * 100) : 100;
      void submitMultiplayerScore({
        roomCode: activeRoomCode,
        score: sc.score,
        combo: sc.combo,
        maxCombo: sc.maxCombo,
        accuracy,
        perfect: sc.perfect,
        good: sc.good,
        miss: sc.miss,
        finished: false,
      }).catch(() => {});
    }, 2000);
    return () => window.clearInterval(id);
  }, [isPlaying, activeRoomCode]);

  // Background-safe gameplay clock during live match
  useEffect(() => {
    let lastPerf = performance.now();
    let lastUiSync = 0;

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastPerf) / 1000);
      lastPerf = now;

      if (!isPlayingRef.current) return;

      const proj = roomProjectRef.current;
      const events = activeEventsRef.current;
      const stemNow = stemPlayer.isLoaded() ? stemPlayer.getAudioTime() : null;
      const curTime = stemNow !== null ? stemNow : audioTimeRef.current + dt;

      if (curTime >= proj.metadata.length) {
        isPlayingRef.current = false;
        setIsPlaying(false);
        drumSynth.cancelScheduled();
        stemPlayer.pause();
        const sc = playScoreRef.current;
        const total = Math.max(1, events.length);
        const accuracy = Math.round(((sc.perfect + sc.good * 0.7) / total) * 100);
        const code = activeRoomCodeRef.current;
        if (code) {
          void submitMultiplayerScore({
            roomCode: code,
            score: sc.score,
            combo: sc.combo,
            maxCombo: sc.maxCombo,
            accuracy,
            perfect: sc.perfect,
            good: sc.good,
            miss: sc.miss,
            finished: true,
          }).catch(() => {});
        }
        return;
      }

      audioTimeRef.current = curTime;
      visualTimeRef.current = curTime;

      const missThreshold = curTime - 0.16;
      let missedDelta = 0;
      let missedInst: CanonicalDrumId = 'snare';
      for (let i = 0; i < events.length; i++) {
        const ev = events[i];
        if (ev.time > missThreshold) break;
        if (!hitNoteIdsRef.current.has(ev.id) && !missedNoteIdsRef.current.has(ev.id)) {
          missedNoteIdsRef.current.add(ev.id);
          missedDelta++;
          missedInst = ev.instrument;
        }
      }
      if (missedDelta > 0) {
        setPlayScore((prev) => ({
          ...prev,
          combo: 0,
          miss: prev.miss + missedDelta,
          lastJudgment: {
            text: 'MISS',
            color: '#f43f5e',
            instrument: missedInst,
            timestamp: performance.now(),
          },
        }));
      }

      if (now - lastUiSync > 50) {
        lastUiSync = now;
        setDisplayTime(curTime);
      }
    };

    const stopClock = startBackgroundAudioClock(tick, 12);
    return stopClock;
  }, []);

  const handlePadHit = useCallback((instrument: CanonicalDrumId, velocity = 114) => {
    drumSynth.ensureContext();
    drumSynth.trigger(instrument, velocity);
    stageRef.current?.triggerHitVisual(instrument, velocity, true);

    if (!isPlayingRef.current) return;
    const nowTime = visualTimeRef.current;
    const events = activeEventsRef.current;
    let bestIdx = -1;
    let bestDiff = 0.16;

    for (let i = 0; i < events.length; i++) {
      const ev = events[i];
      if (hitNoteIdsRef.current.has(ev.id)) continue;
      if (ev.instrument !== instrument) continue;
      const diff = Math.abs(ev.time - nowTime);
      if (diff < bestDiff) {
        bestDiff = diff;
        bestIdx = i;
      }
    }

    if (bestIdx !== -1) {
      const target = events[bestIdx];
      hitNoteIdsRef.current.add(target.id);
      const isPerfect = bestDiff <= 0.075;
      setPlayScore((prev) => {
        const combo = prev.combo + 1;
        return {
          score: prev.score + (isPerfect ? 100 : 60) + Math.min(combo * 5, 120),
          combo,
          maxCombo: Math.max(prev.maxCombo, combo),
          perfect: prev.perfect + (isPerfect ? 1 : 0),
          good: prev.good + (isPerfect ? 0 : 1),
          miss: prev.miss,
          lastJudgment: {
            text: isPerfect ? 'PERFECT' : 'GOOD',
            color: isPerfect ? '#34d399' : '#38bdf8',
            instrument,
            timestamp: performance.now(),
          },
        };
      });
    }
  }, []);

  // Keyboard & Web MIDI input during live match
  useEffect(() => {
    if (!activeRoomCode) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const mapped = KEY_TO_DRUM[e.key.toLowerCase()];
      if (mapped) {
        e.preventDefault();
        handlePadHit(mapped, 114);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [activeRoomCode, handlePadHit]);

  useEffect(() => {
    if (!activeRoomCode || !navigator.requestMIDIAccess) return;
    let accessRef: MIDIAccess | null = null;
    const onMidiMessage = (msg: MIDIMessageEvent) => {
      const data = msg.data;
      if (!data || data.length < 3) return;
      const [status, note, velocity] = data;
      if ((status & 0xf0) === 0x90 && velocity > 0) {
        const mapped = MIDI_NOTE_TO_DRUM[note];
        if (mapped) handlePadHit(mapped, velocity);
      }
    };
    void navigator
      .requestMIDIAccess()
      .then((access) => {
        accessRef = access;
        access.inputs.forEach((inp) => {
          inp.onmidimessage = onMidiMessage;
        });
      })
      .catch(() => {});
    return () => {
      accessRef?.inputs.forEach((inp) => {
        inp.onmidimessage = null;
      });
    };
  }, [activeRoomCode, handlePadHit]);

  const handleCreateRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth('Entre com Google ou e-mail para criar e hospedar uma sala multiplayer.');
      return;
    }
    setCreating(true);
    setFormError(null);
    try {
      const chosenSong = communitySongs.find((s) => s.id === selectedSongId);
      const res = await createMultiplayerRoom({
        name: roomName.trim() || `Sala de ${user.displayName || 'Baterista'}`,
        mode,
        difficulty,
        songId: chosenSong ? chosenSong.id : 'demo_rock_anthem',
        songTitle: chosenSong ? chosenSong.title : 'Studio Rock Showcase',
        songArtist: chosenSong ? chosenSong.artist : 'Paradiddle Studio',
        songCover: chosenSong ? chosenSong.coverDataUrl : '',
        songIds: chosenSong ? [chosenSong.id] : [],
        modIds: selectedModIds,
      });
      setSelfPlayerId(res.playerId);
      setActiveRoomCode(res.roomCode);
      onRoomCodeChange?.(res.roomCode);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao criar sala multiplayer.');
    } finally {
      setCreating(false);
    }
  };

  const handleJoinRoom = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = joinCode.trim().toUpperCase();
    if (!/^[A-Z0-9]{6}$/.test(clean)) {
      setFormError('Informe um código válido de 6 caracteres (ex: ABC123).');
      return;
    }
    setJoining(true);
    setFormError(null);
    try {
      const res = await joinMultiplayerRoom({
        roomCode: clean,
        displayName: guestNick.trim() || user?.displayName || undefined,
      });
      setSelfPlayerId(res.playerId);
      setActiveRoomCode(res.roomCode);
      onRoomCodeChange?.(res.roomCode);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Não foi possível entrar na sala.');
    } finally {
      setJoining(false);
    }
  };

  const handleLeaveRoom = async () => {
    const code = activeRoomCode;
    stopLocalMatch();
    setActiveRoomCode(null);
    setSelfPlayerId(null);
    onRoomCodeChange?.(null);
    if (code) {
      await leaveMultiplayerRoom(code).catch(() => {});
    }
  };

  const isHost = Boolean(room && user && room.hostUid === user.uid);

  const handleHostAction = async (
    patch: Parameters<typeof updateMultiplayerRoomState>[0],
  ) => {
    if (!room || !isHost) return;
    setBusyAction(true);
    try {
      await updateMultiplayerRoomState(patch);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Erro ao atualizar sala.');
    } finally {
      setBusyAction(false);
    }
  };

  const copyText = (val: string, kind: 'code' | 'link') => {
    void navigator.clipboard?.writeText(val);
    setCopiedKey(kind);
    window.setTimeout(() => setCopiedKey(null), 2000);
  };

  const totalCoopScore = players.reduce((acc, p) => acc + p.score, 0);
  const avgCoopAccuracy =
    players.length > 0
      ? Math.round(players.reduce((acc, p) => acc + p.accuracy, 0) / players.length)
      : 100;

  // ========================================================================
  // VIEW A: NOT IN A ROOM (CREATE OR JOIN LOBBY)
  // ========================================================================
  if (!activeRoomCode) {
    return (
      <div className="flex-1 overflow-y-auto bg-[#09090b]">
        <div className="max-w-6xl mx-auto px-5 py-7 space-y-6">
          {/* Editorial Header */}
          <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/[0.07] pb-5">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                <span className="w-1.5 h-1.5 rounded-full bg-[#ff4d2e]" />
                <span>Multiplayer ao Vivo · Batalha, Co-op &amp; Sync de Salas Quest</span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-zinc-100 flex items-center gap-2.5">
                <Swords className="w-6 h-6 text-[#ff6448]" />
                <span>Salas Multiplayer Paradiddle Studio</span>
              </h1>
              <p className="text-xs text-zinc-400 max-w-2xl">
                Crie uma sala privada com código de 6 dígitos para batalhar ao vivo no Studio 3D (teclado, pads ou bateria eletrônica USB MIDI)
                e sincronize automaticamente todas as músicas e mods da sala no Meta Quest 2 / 3 / 3S dos seus amigos em 1 clique.
              </p>
            </div>
          </div>

          {/* Honest architecture note */}
          <div className="rounded-xl bg-[#111114] border border-white/[0.07] px-4 py-3 flex items-start gap-3 text-xs text-zinc-400">
            <ShieldCheck className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
            <span>
              <b className="text-zinc-200">Como funciona com o Meta Quest VR:</b> o placar em tempo real e a contagem regressiva sincronizada acontecem
              ao vivo aqui no Paradiddle Studio Web (até 8 bateristas por sala), enquanto o botão{' '}
              <b className="text-zinc-200">Sincronizar Sala no Quest</b> usa o App Rust nativo para instalar todas as músicas e mods da sala no headset da galera com um único código!
            </span>
          </div>

          {formError && (
            <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-4 py-2.5 text-xs text-rose-200">
              {formError}
            </div>
          )}

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {/* Card 1: Create New Room */}
            <form
              onSubmit={handleCreateRoom}
              className="rounded-xl bg-[#111114] border border-white/[0.08] p-5 space-y-4 flex flex-col justify-between"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                    <Crown className="w-4 h-4 text-[#ff6448]" />
                    <span>Criar Nova Sala</span>
                  </h2>
                  <span className="text-[10px] font-mono text-zinc-500">Até 8 bateristas</span>
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                    Nome da Sala
                  </label>
                  <input
                    type="text"
                    maxLength={60}
                    value={roomName}
                    onChange={(e) => setRoomName(e.target.value)}
                    placeholder="Ex: Batalha Rock de Sexta"
                    className="w-full px-3 py-2 rounded-lg bg-[#09090b] border border-white/[0.09] text-xs text-zinc-100 focus:outline-none focus:border-[#ff4d2e]"
                  />
                </div>

                {/* Mode Cards */}
                <div className="space-y-1.5">
                  <label className="block text-[11px] font-medium text-zinc-300">Modo da Sala</label>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                    {(Object.keys(MODE_INFO) as RoomMode[]).map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        className={`p-2.5 rounded-lg border text-left transition cursor-pointer ${
                          mode === m
                            ? 'bg-[#ff4d2e]/15 border-[#ff4d2e]/60 text-zinc-100'
                            : 'bg-[#09090b] border-white/[0.07] text-zinc-400 hover:border-white/20'
                        }`}
                      >
                        <div className="text-[11px] font-semibold">{MODE_INFO[m].label.split(' ')[0]}</div>
                        <div className="text-[10px] text-zinc-500 mt-0.5 leading-snug">
                          {MODE_INFO[m].desc}
                        </div>
                      </button>
                    ))}
                  </div>
                </div>

                {/* Song + Difficulty Selector */}
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px] gap-2.5">
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                      Música da Rodada
                    </label>
                    <select
                      value={selectedSongId}
                      onChange={(e) => setSelectedSongId(e.target.value)}
                      className="w-full px-3 py-2 rounded-lg bg-[#09090b] border border-white/[0.09] text-xs text-zinc-100 focus:outline-none"
                    >
                      {loadingSongs && <option value="demo_rock_anthem">Carregando comunidade...</option>}
                      {communitySongs.map((s) => (
                        <option key={s.id} value={s.id}>
                          {s.title} — {s.artist}
                        </option>
                      ))}
                      <option value="demo_rock_anthem">Studio Rock Showcase (Demo Local)</option>
                    </select>
                  </div>
                  <div>
                    <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                      Dificuldade
                    </label>
                    <select
                      value={difficulty}
                      onChange={(e) => setDifficulty(e.target.value as DifficultyName)}
                      className="w-full px-3 py-2 rounded-lg bg-[#09090b] border border-white/[0.09] text-xs text-zinc-100 focus:outline-none"
                    >
                      {(['Easy', 'Medium', 'Hard', 'Expert'] as DifficultyName[]).map((d) => (
                        <option key={d} value={d}>
                          {d}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {/* Optional Mods attached to Room Quest Sync */}
                <div>
                  <label className="block text-[11px] font-medium text-zinc-300 mb-1.5">
                    Mods incluídos no Sync do Quest (opcional)
                  </label>
                  <div className="flex flex-wrap gap-1.5">
                    {OFFICIAL_STUDIO_MODS.map((m) => {
                      const active = selectedModIds.includes(m.id);
                      return (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() =>
                            setSelectedModIds((prev) =>
                              prev.includes(m.id) ? prev.filter((x) => x !== m.id) : [...prev, m.id],
                            )
                          }
                          className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md border text-[10px] transition cursor-pointer ${
                            active
                              ? 'bg-emerald-500/15 border-emerald-500/40 text-emerald-200'
                              : 'bg-[#09090b] border-white/[0.07] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          <Package className="w-3 h-3" />
                          <span className="truncate max-w-[200px]">{m.title}</span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              </div>

              <button
                type="submit"
                disabled={creating}
                className="w-full py-2.5 rounded-lg bg-[#ff4d2e] hover:bg-[#ff5e42] disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
              >
                {creating ? (
                  <>
                    <Loader2 className="w-4 h-4 animate-spin" />
                    <span>Criando sala...</span>
                  </>
                ) : (
                  <>
                    <Users className="w-4 h-4" />
                    <span>{user ? 'Criar Sala Multiplayer' : 'Entrar na Conta e Criar Sala'}</span>
                  </>
                )}
              </button>
            </form>

            {/* Card 2: Join Existing Room by 6-char Code */}
            <form
              onSubmit={handleJoinRoom}
              className="rounded-xl bg-[#111114] border border-white/[0.08] p-5 flex flex-col justify-between space-y-5"
            >
              <div className="space-y-4">
                <div className="flex items-center justify-between">
                  <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                    <Gamepad2 className="w-4 h-4 text-sky-400" />
                    <span>Entrar em uma Sala Existente</span>
                  </h2>
                  <span className="text-[10px] font-mono text-emerald-400">Sem precisar de conta</span>
                </div>

                <p className="text-xs text-zinc-400 leading-relaxed">
                  Recebeu um código de 6 dígitos de um amigo? Digite abaixo para entrar instantaneamente no placar ao vivo
                  ou sincronizar o pacote da sala no seu Meta Quest 2 / 3 / 3S.
                </p>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                    Código da Sala (6 caracteres)
                  </label>
                  <input
                    type="text"
                    maxLength={6}
                    value={joinCode}
                    onChange={(e) =>
                      setJoinCode(e.target.value.toUpperCase().replace(/[^A-Z0-9]/g, ''))
                    }
                    placeholder="EX: A7K9P2"
                    className="w-full px-4 py-3 rounded-lg bg-[#09090b] border border-white/[0.1] font-mono text-xl tracking-[0.28em] text-center text-zinc-100 uppercase focus:outline-none focus:border-[#ff4d2e]"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-medium text-zinc-300 mb-1">
                    Seu Apelido na Sala
                  </label>
                  <input
                    type="text"
                    maxLength={32}
                    value={guestNick}
                    onChange={(e) => setGuestNick(e.target.value)}
                    placeholder={user?.displayName || 'Ex: BateristaBR'}
                    className="w-full px-3 py-2 rounded-lg bg-[#09090b] border border-white/[0.09] text-xs text-zinc-100 focus:outline-none focus:border-[#ff4d2e]"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <button
                  type="submit"
                  disabled={joining || joinCode.length < 6}
                  className="w-full py-2.5 rounded-lg bg-zinc-100 hover:bg-white disabled:opacity-40 text-zinc-950 text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer"
                >
                  {joining ? (
                    <>
                      <Loader2 className="w-4 h-4 animate-spin" />
                      <span>Conectando...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3.5 h-3.5 fill-current" />
                      <span>Entrar na Sala</span>
                    </>
                  )}
                </button>

                {joinCode.length === 6 && (
                  <button
                    type="button"
                    onClick={() => onSyncRoomToQuestApp(joinCode, `Sala ${joinCode}`)}
                    className="w-full py-2 rounded-lg bg-[#18181c] hover:bg-[#222228] border border-white/[0.1] text-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
                  >
                    <Usb className="w-3.5 h-3.5 text-[#ff6448]" />
                    <span>Apenas Sincronizar Sala {joinCode} no Quest</span>
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>
      </div>
    );
  }

  // ========================================================================
  // VIEW B: INSIDE ACTIVE LIVE ROOM
  // ========================================================================
  const shareUrl = `${window.location.origin}${window.location.pathname}#/multiplayer/${activeRoomCode}`;

  return (
    <div className="flex-1 overflow-y-auto bg-[#09090b]">
      <div className="max-w-[1380px] mx-auto px-5 py-5 space-y-4">
        {/* Room Header Bar */}
        <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <div className="px-3 py-1.5 rounded-lg bg-[#09090b] border border-[#ff4d2e]/40 flex items-center gap-2">
              <span className="text-[10px] font-mono uppercase text-zinc-500">Código</span>
              <span className="font-mono text-base font-bold tracking-[0.2em] text-[#ff6448]">
                {activeRoomCode}
              </span>
              <button
                type="button"
                onClick={() => copyText(activeRoomCode, 'code')}
                className="p-1 rounded hover:bg-white/[0.06] text-zinc-400 hover:text-white"
                title="Copiar código da sala"
              >
                {copiedKey === 'code' ? (
                  <Check className="w-3.5 h-3.5 text-emerald-400" />
                ) : (
                  <Copy className="w-3.5 h-3.5" />
                )}
              </button>
            </div>

            <div>
              <div className="text-sm font-bold text-zinc-100 flex items-center gap-2">
                <span>{room?.name || `Sala ${activeRoomCode}`}</span>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-800 text-zinc-300">
                  {room ? MODE_INFO[room.mode].label.split(' ')[0] : '...'}
                </span>
              </div>
              <div className="text-[11px] text-zinc-400">
                Anfitrião: <b className="text-zinc-200">{room?.hostName || '...'}</b> ·{' '}
                {players.length}/8 bateristas conectados
              </div>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => copyText(shareUrl, 'link')}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18181c] hover:bg-[#222228] border border-white/[0.1] text-xs font-medium text-zinc-200 transition cursor-pointer"
            >
              {copiedKey === 'link' ? (
                <Check className="w-3.5 h-3.5 text-emerald-400" />
              ) : (
                <Link2 className="w-3.5 h-3.5" />
              )}
              <span>{copiedKey === 'link' ? 'Link copiado!' : 'Copiar convite'}</span>
            </button>

            <button
              type="button"
              onClick={() =>
                onSyncRoomToQuestApp(activeRoomCode, room?.name || `Sala ${activeRoomCode}`)
              }
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#ff4d2e] hover:bg-[#ff5e42] text-white text-xs font-semibold transition cursor-pointer"
            >
              <Usb className="w-3.5 h-3.5" />
              <span>Sincronizar Sala no Quest (App Rust)</span>
            </button>

            <button
              type="button"
              onClick={() => void handleLeaveRoom()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#18181c] hover:bg-rose-500/20 border border-white/[0.08] text-xs text-zinc-400 hover:text-rose-200 transition cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Sair</span>
            </button>
          </div>
        </div>

        {/* Main 2-Column Arena */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-4 items-start">
          {/* Left: Stage / Lobby Controls */}
          <div className="rounded-xl bg-[#111114] border border-white/[0.08] overflow-hidden">
            {/* Active Song & Host Controls Strip */}
            <div className="px-4 py-3 bg-[#0d0d10] border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-9 h-9 rounded-lg bg-[#18181c] border border-white/[0.08] flex items-center justify-center shrink-0 overflow-hidden">
                  {room?.songCover ? (
                    <img src={room.songCover} alt="" className="w-full h-full object-cover" />
                  ) : (
                    <Music className="w-4 h-4 text-[#ff6448]" />
                  )}
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-zinc-100 truncate">
                    {room?.songTitle || 'Carregando música...'}
                  </div>
                  <div className="text-[11px] text-zinc-400 truncate">
                    {room?.songArtist} ·{' '}
                    <span className="font-mono text-[#ff6448]">{activeDifficulty}</span>
                    {loadingSongChart && ' · baixando partitura...'}
                  </div>
                </div>
              </div>

              {isHost && room && (
                <div className="flex flex-wrap items-center gap-2">
                  {room.status !== 'playing' && (
                    <>
                      <select
                        value={room.songId}
                        onChange={(e) => {
                          const s = communitySongs.find((c) => c.id === e.target.value);
                          void handleHostAction({
                            roomCode: room.code,
                            songId: s ? s.id : 'demo_rock_anthem',
                            songTitle: s ? s.title : 'Studio Rock Showcase',
                            songArtist: s ? s.artist : 'Paradiddle Studio',
                            songCover: s ? s.coverDataUrl : '',
                            songIds: s ? [s.id] : [],
                          });
                        }}
                        className="px-2.5 py-1.5 rounded-md bg-[#09090b] border border-white/[0.09] text-[11px] text-zinc-200 max-w-[200px]"
                      >
                        {communitySongs.map((s) => (
                          <option key={s.id} value={s.id}>
                            {s.title}
                          </option>
                        ))}
                        <option value="demo_rock_anthem">Studio Rock Showcase</option>
                      </select>

                      <select
                        value={room.difficulty}
                        onChange={(e) =>
                          void handleHostAction({
                            roomCode: room.code,
                            difficulty: e.target.value as DifficultyName,
                          })
                        }
                        className="px-2 py-1.5 rounded-md bg-[#09090b] border border-white/[0.09] text-[11px] text-zinc-200"
                      >
                        {(['Easy', 'Medium', 'Hard', 'Expert'] as DifficultyName[]).map((d) => (
                          <option key={d} value={d}>
                            {d}
                          </option>
                        ))}
                      </select>

                      <button
                        type="button"
                        disabled={busyAction || loadingSongChart}
                        onClick={() =>
                          void handleHostAction({ roomCode: room.code, action: 'start' })
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-[#ff4d2e] hover:bg-[#ff5e42] disabled:opacity-50 text-white text-xs font-semibold transition cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5 fill-current" />
                        <span>Iniciar Partida Sincronizada</span>
                      </button>
                    </>
                  )}

                  {room.status === 'playing' && (
                    <button
                      type="button"
                      disabled={busyAction}
                      onClick={() =>
                        void handleHostAction({ roomCode: room.code, action: 'lobby' })
                      }
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md bg-[#18181c] hover:bg-[#222228] border border-white/[0.1] text-xs font-medium text-zinc-200 transition cursor-pointer"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>Encerrar / Voltar ao Lobby</span>
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Live 3D Drum Arena */}
            <div className="h-[490px] relative bg-[#09090b]">
              {/* Synchronized Countdown Overlay */}
              {countdownSec !== null && (
                <div className="absolute inset-0 z-30 bg-black/65 backdrop-blur-xs flex flex-col items-center justify-center">
                  <div className="text-xs font-mono uppercase tracking-[0.2em] text-[#ff6448] mb-2">
                    Partida sincronizada começando em
                  </div>
                  <div className="text-7xl font-black font-mono text-white drop-shadow-2xl">
                    {countdownSec}
                  </div>
                  <div className="text-xs text-zinc-400 mt-3">
                    Prepare as mãos no teclado, pads ou bateria eletrônica MIDI!
                  </div>
                </div>
              )}

              {/* Lobby Waiting Overlay */}
              {room?.status === 'lobby' && countdownSec === null && (
                <div className="absolute inset-x-4 top-4 z-20 rounded-lg bg-[#111114]/92 border border-white/[0.1] px-4 py-3 flex flex-wrap items-center justify-between gap-2 backdrop-blur-md">
                  <div className="text-xs text-zinc-300">
                    {isHost ? (
                      <>
                        Aqueça tocando livremente na bateria 3D abaixo! Quando todos estiverem prontos, clique em{' '}
                        <b className="text-[#ff6448]">Iniciar Partida Sincronizada</b>.
                      </>
                    ) : (
                      <>
                        Aguardando <b className="text-zinc-100">{room.hostName}</b> iniciar a rodada — você já pode aquecer na bateria 3D abaixo!
                      </>
                    )}
                  </div>
                  {room.modIds.length > 0 && (
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-emerald-500/15 border border-emerald-500/35 text-emerald-300">
                      +{room.modIds.length} mod(s) para Sync no Quest
                    </span>
                  )}
                </div>
              )}

              <DrumStage3D
                ref={stageRef}
                events={activeEvents}
                bpm={roomProject.metadata.bpm}
                visualTimeRef={visualTimeRef}
                hitNoteIdsRef={hitNoteIdsRef}
                isPlaying={isPlaying}
                displayTime={displayTime}
                duration={roomProject.metadata.length}
                stemsLoading={loadingSongChart}
                playbackRate={1.0}
                difficulty={activeDifficulty}
                availableDifficulties={[activeDifficulty]}
                onSeekStart={() => {}}
                onTogglePlay={() => {}}
                onStop={() => {}}
                onChangePlaybackRate={() => {}}
                onChangeDifficulty={() => {}}
                playMode={true}
                onTogglePlayMode={() => {}}
                onPadHit={handlePadHit}
                playScore={playScore}
                mutedLanes={mutedLanesRef.current}
                softPreview
                hideTransportDock
              />
            </div>
          </div>

          {/* Right: Real-Time Leaderboard */}
          <aside className="rounded-xl bg-[#111114] border border-white/[0.08] overflow-hidden">
            <div className="px-4 py-3 bg-[#0d0d10] border-b border-white/[0.07] flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-100 flex items-center gap-1.5">
                <Trophy className="w-4 h-4 text-amber-400" />
                <span>Placar ao Vivo</span>
              </span>
              <span className="text-[10px] font-mono text-emerald-400 flex items-center gap-1">
                <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
                Tempo real
              </span>
            </div>

            {room?.mode === 'coop' && (
              <div className="px-4 py-3 bg-emerald-500/10 border-b border-emerald-500/20 flex items-center justify-between">
                <div>
                  <div className="text-[10px] font-mono uppercase text-emerald-300">
                    Pontuação Co-op da Banda
                  </div>
                  <div className="text-lg font-bold font-mono text-white">
                    {totalCoopScore.toLocaleString('pt-BR')}
                  </div>
                </div>
                <div className="text-right">
                  <div className="text-[10px] font-mono uppercase text-zinc-400">Precisão Média</div>
                  <div className="text-sm font-bold font-mono text-emerald-300">
                    {avgCoopAccuracy}%
                  </div>
                </div>
              </div>
            )}

            <div className="p-3 space-y-2">
              {players.map((p, idx) => {
                const isSelf = p.playerId === selfPlayerId;
                return (
                  <div
                    key={p.playerId}
                    className={`rounded-lg p-3 border transition ${
                      isSelf
                        ? 'bg-[#18181c] border-[#ff4d2e]/50'
                        : 'bg-[#09090b] border-white/[0.07]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span
                          className={`w-5 h-5 rounded-full text-[10px] font-mono font-bold flex items-center justify-center shrink-0 ${
                            idx === 0
                              ? 'bg-amber-400/20 text-amber-300 border border-amber-400/40'
                              : 'bg-zinc-800 text-zinc-400'
                          }`}
                        >
                          {idx + 1}
                        </span>
                        <span className="text-xs font-semibold text-zinc-100 truncate">
                          {p.displayName}
                          {isSelf && <span className="text-[#ff6448] ml-1">(você)</span>}
                        </span>
                        {p.isHost && (
                          <span title="Anfitrião" className="shrink-0">
                            <Crown className="w-3 h-3 text-amber-400" />
                          </span>
                        )}
                      </div>
                      <span className="font-mono text-xs font-bold text-zinc-100 shrink-0">
                        {p.score.toLocaleString('pt-BR')}
                      </span>
                    </div>

                    <div className="flex items-center justify-between mt-2 text-[10px] font-mono text-zinc-400">
                      <span>Precisão: {p.accuracy}%</span>
                      <span className="flex items-center gap-1">
                        <Flame className="w-3 h-3 text-orange-400" />
                        Combo {p.combo} (máx {p.maxCombo})
                      </span>
                    </div>

                    <div className="flex items-center gap-2 mt-1.5 text-[10px] font-mono">
                      <span className="text-emerald-400">P:{p.perfect}</span>
                      <span className="text-sky-400">G:{p.good}</span>
                      <span className="text-rose-400">M:{p.miss}</span>
                      {p.finished && (
                        <span className="ml-auto text-emerald-300 font-semibold">FINALIZADO</span>
                      )}
                    </div>
                  </div>
                );
              })}

              {players.length === 0 && (
                <div className="text-center py-8 text-xs text-zinc-500">
                  Conectando jogadores da sala...
                </div>
              )}
            </div>
          </aside>
        </div>
      </div>
    </div>
  );
};
