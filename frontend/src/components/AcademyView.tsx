import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Drum,
  FileMusic,
  Flame,
  Gamepad2,
  GraduationCap,
  Headphones,
  HelpCircle,
  Pause,
  Play,
  Repeat,
  RotateCcw,
  Sparkles,
  Square,
  Star,
  Trophy,
  Usb,
  Volume2,
} from 'lucide-react';
import {
  CanonicalDrumId,
  PlayScoreState,
  ProjectData,
  SongMetadata,
} from '../types/paradiddle';
import {
  COURSE_LESSONS,
  COURSE_WEEKS,
  CourseLesson,
  TOTAL_COURSE_LESSONS,
  TOTAL_COURSE_STARS,
} from '../data/drumCourse';
import { CourseLang, getLocalizedLesson } from '../data/drumCourseEn';
import {
  computeCourseAchievements,
  CourseProgressState,
  EMPTY_COURSE_PROGRESS,
  getLevelXpBounds,
  loadCourseProgress,
  submitLessonProgress,
} from '../firebase/courseService';
import { User } from '../firebase/config';
import { DEFAULT_TRANSCRIPTION_OPTIONS, DRUM_PIECE_MAP, KEY_TO_DRUM, MIDI_NOTE_TO_DRUM } from '../utils/drumKitConfig';
import { drumSynth } from '../audio/DrumSynthEngine';
import { startBackgroundAudioClock } from '../audio/backgroundClock';
import { DrumStage3D, DrumStage3DHandle } from './DrumStage3D';
import { DrumSheetMusic } from './DrumSheetMusic';

interface AcademyViewProps {
  user: User | null;
  initialLang?: CourseLang;
  embeddedInMod?: boolean;
  onBackToMod?: () => void;
  onRequireAuth: (reason?: string) => void;
  onInstallCourseVrMod: (lang: CourseLang) => void;
  onOpenLessonInStudio?: (project: ProjectData) => void;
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

function formatAudioClock(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${m}:${String(r).padStart(2, '0')}`;
}

function levelBadgeStyle(level: CourseLesson['level']): string {
  switch (level) {
    case 'Iniciante':
      return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
    case 'Básico':
      return 'bg-sky-500/15 text-sky-300 border-sky-500/30';
    case 'Intermediário':
      return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
    case 'Avançado':
      return 'bg-orange-500/15 text-orange-300 border-orange-500/30';
    case 'Expert':
      return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
  }
}

export const AcademyView: React.FC<AcademyViewProps> = ({
  user,
  initialLang = 'pt',
  embeddedInMod = false,
  onBackToMod,
  onRequireAuth,
  onInstallCourseVrMod,
  onOpenLessonInStudio,
}) => {
  const [lang, setLang] = useState<CourseLang>(initialLang);
  const [progress, setProgress] = useState<CourseProgressState>(EMPTY_COURSE_PROGRESS);
  const [selectedLessonId, setSelectedLessonId] = useState<string>(COURSE_LESSONS[0].id);
  const [expandedWeek, setExpandedWeek] = useState<number>(1);
  const [practiceTab, setPracticeTab] = useState<'3d' | 'sheet'>('3d');
  const [practiceMode, setPracticeMode] = useState<boolean>(false);
  const [loopEnabled, setLoopEnabled] = useState<boolean>(true);
  const [metronomeEnabled, setMetronomeEnabled] = useState<boolean>(true);
  const [playbackRate, setPlaybackRate] = useState<number>(1.0);
  const [isPlaying, setIsPlaying] = useState<boolean>(false);
  const [displayTime, setDisplayTime] = useState<number>(0);
  const [playScore, setPlayScore] = useState<PlayScoreState>(INITIAL_SCORE);
  const [completionBanner, setCompletionBanner] = useState<{
    stars: number;
    accuracy: number;
    xpGained: number;
    label: string;
  } | null>(null);

  // Instructor ElevenLabs Audio state
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [voicePlaying, setVoicePlaying] = useState(false);
  const [voiceCurrent, setVoiceCurrent] = useState(0);
  const [voiceDuration, setVoiceDuration] = useState(0);
  const [voiceRate, setVoiceRate] = useState<1 | 1.15>(1);
  const [voiceError, setVoiceError] = useState(false);
  const [showTranscript, setShowTranscript] = useState(false);

  // Quiz state per lesson
  const [quizAnswers, setQuizAnswers] = useState<Record<string, number>>({});
  const [quizSubmitted, setQuizSubmitted] = useState(false);

  const stageRef = useRef<DrumStage3DHandle | null>(null);
  const visualTimeRef = useRef(0);
  const audioTimeRef = useRef(0);
  const isPlayingRef = useRef(false);
  const lastAudioIdxRef = useRef(-1);
  const lastVisualIdxRef = useRef(-1);
  const lastBeatNumRef = useRef(-1);
  const hitNoteIdsRef = useRef<Set<string>>(new Set());
  const missedNoteIdsRef = useRef<Set<string>>(new Set());
  const mutedLanesRef = useRef<Set<CanonicalDrumId>>(new Set());

  const localizedLessons = useMemo(
    () => COURSE_LESSONS.map((l) => getLocalizedLesson(l, lang)),
    [lang],
  );
  const localizedWeeks = useMemo(
    () =>
      COURSE_WEEKS.map((wk) => {
        const items = localizedLessons.filter((l) => l.week === wk.week);
        return {
          ...wk,
          title: items[0]?.weekTitle ?? wk.title,
          goal: items[0]?.weekGoal ?? wk.goal,
          levelLabel: items[0]?.levelLabel ?? wk.level,
          lessons: items,
        };
      }),
    [localizedLessons],
  );

  const activeLesson = useMemo(
    () => localizedLessons.find((l) => l.id === selectedLessonId) || localizedLessons[0],
    [localizedLessons, selectedLessonId],
  );
  const activeLessonIndex = useMemo(
    () => localizedLessons.findIndex((l) => l.id === activeLesson.id),
    [localizedLessons, activeLesson.id],
  );
  const lessonRef = useRef(activeLesson);
  lessonRef.current = activeLesson;
  const practiceModeRef = useRef(practiceMode);
  practiceModeRef.current = practiceMode;
  const loopRef = useRef(loopEnabled);
  loopRef.current = loopEnabled;
  const metroRef = useRef(metronomeEnabled);
  metroRef.current = metronomeEnabled;
  const rateRef = useRef(playbackRate);
  rateRef.current = playbackRate;
  const progressRef = useRef(progress);
  progressRef.current = progress;
  const userRef = useRef(user);
  userRef.current = user;

  // Load saved progress from Firebase / localStorage
  useEffect(() => {
    let active = true;
    void loadCourseProgress(user).then((p) => {
      if (active) setProgress(p);
    });
    return () => {
      active = false;
    };
  }, [user]);

  // Reset playback & quiz when switching lessons
  useEffect(() => {
    isPlayingRef.current = false;
    setIsPlaying(false);
    drumSynth.cancelScheduled();
    visualTimeRef.current = 0;
    audioTimeRef.current = 0;
    lastAudioIdxRef.current = -1;
    lastVisualIdxRef.current = -1;
    lastBeatNumRef.current = -1;
    hitNoteIdsRef.current.clear();
    missedNoteIdsRef.current.clear();
    setDisplayTime(0);
    setPlayScore(INITIAL_SCORE);
    setCompletionBanner(null);
    setQuizAnswers({});
    setQuizSubmitted(false);
    setExpandedWeek(activeLesson.week);

    // Stop instructor voice on lesson OR language change
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current.currentTime = 0;
    }
    setVoicePlaying(false);
    setVoiceCurrent(0);
    setVoiceDuration(0);
    setVoiceError(false);
  }, [activeLesson.id, activeLesson.week, lang]);

  // Cleanup audio on unmount
  useEffect(() => {
    return () => {
      isPlayingRef.current = false;
      drumSynth.cancelScheduled();
      if (audioRef.current) {
        audioRef.current.pause();
      }
    };
  }, []);

  const recordPracticeFinish = useCallback(
    async (scoreSnapshot: PlayScoreState, totalNotes: number) => {
      const lesson = lessonRef.current;
      const accuracy =
        totalNotes > 0
          ? Math.round(((scoreSnapshot.perfect + scoreSnapshot.good * 0.7) / totalNotes) * 100)
          : 100;
      const stars = accuracy >= 93 ? 3 : accuracy >= 78 ? 2 : accuracy >= 55 ? 1 : 0;
      const completed = stars >= 1;
      const existing = progressRef.current.lessons[lesson.id];

      const res = await submitLessonProgress(userRef.current, progressRef.current, {
        lessonId: lesson.id,
        stars: Math.max(stars, existing?.stars ?? 0),
        bestAccuracy: Math.max(accuracy, existing?.bestAccuracy ?? 0),
        quizPassed: existing?.quizPassed ?? false,
        completed: completed || Boolean(existing?.completed),
      });
      setProgress(res.progress);
      setCompletionBanner({
        stars,
        accuracy,
        xpGained: res.xpGained,
        label:
          stars === 3
            ? 'Execução Perfeita! 3 Estrelas conquistadas!'
            : stars === 2
              ? 'Ótimo groove! 2 Estrelas conquistadas!'
              : stars === 1
                ? 'Aula concluída! Tente novamente para 3 estrelas!'
                : 'Continue praticando! Reduza para 0.75× e tente de novo.',
      });
    },
    [],
  );

  // Stop & seek helpers
  const seekTo = useCallback((t: number) => {
    const clamped = Math.max(0, Math.min(lessonRef.current.durationSec, t));
    drumSynth.cancelScheduled();
    visualTimeRef.current = clamped;
    audioTimeRef.current = clamped;
    setDisplayTime(clamped);

    const events = lessonRef.current.events;
    let idx = -1;
    for (let i = 0; i < events.length; i++) {
      if (events[i].time <= clamped + 0.002) idx = i;
      else break;
    }
    lastAudioIdxRef.current = idx;
    lastVisualIdxRef.current = idx;
    lastBeatNumRef.current = Math.floor((clamped * lessonRef.current.bpm) / 60);
    hitNoteIdsRef.current.clear();
    missedNoteIdsRef.current.clear();
  }, []);

  const stopPlayback = useCallback(() => {
    isPlayingRef.current = false;
    setIsPlaying(false);
    drumSynth.cancelScheduled();
    seekTo(0);
  }, [seekTo]);

  const togglePlay = useCallback(() => {
    if (isPlayingRef.current) {
      isPlayingRef.current = false;
      setIsPlaying(false);
      drumSynth.cancelScheduled();
      return;
    }
    // Pause narrator voice when starting drum playback
    if (audioRef.current && !audioRef.current.paused) {
      audioRef.current.pause();
      setVoicePlaying(false);
    }
    drumSynth.ensureContext();
    if (visualTimeRef.current >= lessonRef.current.durationSec - 0.15) {
      seekTo(0);
    }
    if (practiceModeRef.current && visualTimeRef.current < 0.05) {
      setPlayScore(INITIAL_SCORE);
      setCompletionBanner(null);
      hitNoteIdsRef.current.clear();
      missedNoteIdsRef.current.clear();
    }
    isPlayingRef.current = true;
    setIsPlaying(true);
  }, [seekTo]);

  // Background-safe Web Worker audio clock + 3D visual loop
  const playScoreRef = useRef(playScore);
  playScoreRef.current = playScore;

  useEffect(() => {
    let lastPerf = performance.now();
    let lastUiSync = 0;
    const LOOKAHEAD_SEC = 0.065;

    const tick = () => {
      const now = performance.now();
      const dt = Math.min(0.1, (now - lastPerf) / 1000);
      lastPerf = now;

      if (!isPlayingRef.current) return;

      const lesson = lessonRef.current;
      const events = lesson.events;
      const rate = rateRef.current;
      const curTime = audioTimeRef.current + dt * rate;

      if (curTime >= lesson.durationSec) {
        if (practiceModeRef.current) {
          isPlayingRef.current = false;
          setIsPlaying(false);
          drumSynth.cancelScheduled();
          visualTimeRef.current = lesson.durationSec;
          audioTimeRef.current = lesson.durationSec;
          setDisplayTime(lesson.durationSec);
          void recordPracticeFinish(playScoreRef.current, events.length);
          return;
        }
        if (loopRef.current) {
          drumSynth.cancelScheduled();
          audioTimeRef.current = 0;
          visualTimeRef.current = 0;
          lastAudioIdxRef.current = -1;
          lastVisualIdxRef.current = -1;
          lastBeatNumRef.current = -1;
          setDisplayTime(0);
          return;
        }
        isPlayingRef.current = false;
        setIsPlaying(false);
        drumSynth.cancelScheduled();
        return;
      }

      audioTimeRef.current = curTime;
      visualTimeRef.current = curTime;

      // Metronome click
      if (metroRef.current) {
        const beatNum = Math.floor((curTime * lesson.bpm) / 60);
        if (beatNum > lastBeatNumRef.current) {
          lastBeatNumRef.current = beatNum;
          drumSynth.triggerMetronome(beatNum % 4 === 0, 0.42);
        }
      }

      // Schedule drum hits in Demo mode (in Practice mode, user plays the drums!)
      const horizon = curTime + LOOKAHEAD_SEC * rate;
      let aIdx = lastAudioIdxRef.current + 1;
      while (aIdx < events.length && events[aIdx].time <= horizon) {
        const ev = events[aIdx];
        if (!practiceModeRef.current) {
          const delaySec = Math.max(0, (ev.time - curTime) / rate);
          drumSynth.trigger(ev.instrument, ev.velocity, drumSynth.currentTime + delaySec);
        }
        lastAudioIdxRef.current = aIdx;
        aIdx++;
      }

      // Visual animations in Demo mode OR missed-note detection in Practice mode
      let vIdx = lastVisualIdxRef.current + 1;
      while (vIdx < events.length && events[vIdx].time <= curTime) {
        const ev = events[vIdx];
        if (!practiceModeRef.current) {
          stageRef.current?.triggerHitVisual(ev.instrument, ev.velocity, false);
        }
        lastVisualIdxRef.current = vIdx;
        vIdx++;
      }

      if (practiceModeRef.current) {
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
      }

      if (now - lastUiSync > 50) {
        lastUiSync = now;
        setDisplayTime(curTime);
      }
    };

    const stopClock = startBackgroundAudioClock(tick, 12);
    return stopClock;
  }, [recordPracticeFinish]);

  // Interactive user hit handler (keyboard, pad click, or Web MIDI e-drums)
  const handleUserPadHit = useCallback((instrument: CanonicalDrumId, velocity = 112) => {
    drumSynth.ensureContext();
    drumSynth.trigger(instrument, velocity);
    stageRef.current?.triggerHitVisual(instrument, velocity, true);

    if (!practiceModeRef.current || !isPlayingRef.current) return;

    const nowTime = visualTimeRef.current;
    const events = lessonRef.current.events;
    let bestIdx = -1;
    let bestDiff = 0.16; // 160ms forgiveness window for learning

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
          score: prev.score + (isPerfect ? 100 : 60) + Math.min(combo * 5, 100),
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

  // Keyboard & Web MIDI input while in Academy
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.repeat) return;
      const tag = (e.target as HTMLElement | null)?.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
      const k = e.key.toLowerCase();
      if (k === 'p') {
        e.preventDefault();
        togglePlay();
        return;
      }
      const mapped = KEY_TO_DRUM[k];
      if (mapped) {
        e.preventDefault();
        handleUserPadHit(mapped, 114);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleUserPadHit, togglePlay]);

  useEffect(() => {
    if (!navigator.requestMIDIAccess) return;
    let accessRef: MIDIAccess | null = null;
    const onMidiMessage = (msg: MIDIMessageEvent) => {
      const data = msg.data;
      if (!data || data.length < 3) return;
      const [status, note, velocity] = data;
      if ((status & 0xf0) === 0x90 && velocity > 0) {
        const mapped = MIDI_NOTE_TO_DRUM[note];
        if (mapped) handleUserPadHit(mapped, velocity);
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
  }, [handleUserPadHit]);

  // ElevenLabs instructor audio toggle
  const toggleVoiceNarration = () => {
    const el = audioRef.current;
    if (!el) return;
    if (voicePlaying) {
      el.pause();
      setVoicePlaying(false);
    } else {
      if (isPlayingRef.current) {
        isPlayingRef.current = false;
        setIsPlaying(false);
        drumSynth.cancelScheduled();
      }
      el.playbackRate = voiceRate;
      void el.play().then(() => {
        setVoicePlaying(true);
        setVoiceError(false);
      }).catch(() => {
        setVoiceError(true);
        setVoicePlaying(false);
      });
    }
  };

  const handleSubmitQuiz = async () => {
    setQuizSubmitted(true);
    const allCorrect = activeLesson.quiz.every((q) => quizAnswers[q.id] === q.correctIndex);
    if (!allCorrect) return;
    const existing = progress.lessons[activeLesson.id];
    const res = await submitLessonProgress(user, progress, {
      lessonId: activeLesson.id,
      stars: Math.max(1, existing?.stars ?? 0),
      bestAccuracy: Math.max(existing?.bestAccuracy ?? 0, 80),
      quizPassed: true,
      completed: true,
    });
    setProgress(res.progress);
  };

  const handleMarkCompletedOnQuest = async () => {
    const existing = progress.lessons[activeLesson.id];
    const res = await submitLessonProgress(user, progress, {
      lessonId: activeLesson.id,
      stars: Math.max(2, existing?.stars ?? 0),
      bestAccuracy: Math.max(85, existing?.bestAccuracy ?? 0),
      quizPassed: existing?.quizPassed ?? false,
      completed: true,
    });
    setProgress(res.progress);
    setCompletionBanner({
      stars: Math.max(2, existing?.stars ?? 0),
      accuracy: Math.max(85, existing?.bestAccuracy ?? 0),
      xpGained: res.xpGained,
      label: 'Treino no Quest VR registrado! Progresso salvo.',
    });
  };

  const handleOpenInStudio = () => {
    if (!onOpenLessonInStudio) return;
    const stats: Record<string, number> = { total_notes: activeLesson.events.length };
    for (const ev of activeLesson.events) {
      stats[ev.instrument] = (stats[ev.instrument] || 0) + 1;
    }
    const project: ProjectData = {
      project_id: `course_${activeLesson.id}`,
      source_type: 'demo',
      metadata: {
        title: `S${activeLesson.week}A${activeLesson.lessonNum} · ${activeLesson.title}`,
        artist: 'Academia Paradiddle Studio',
        creator: 'Paradiddle Studio',
        description: activeLesson.subtitle,
        bpm: activeLesson.bpm,
        length: activeLesson.durationSec,
        complexity: Math.min(5, Math.ceil(activeLesson.week / 2)),
        youtube_url: '',
        youtube_offset_ms: 0,
        calibration_offset_ms: 0,
      },
      events: activeLesson.events,
      bpm_events: [{ time: 0, bpm: activeLesson.bpm }],
      stats,
      waveform: {
        drums: [],
        song: [],
        duration: activeLesson.durationSec,
        peaks_per_second: 10,
      },
      stems: {},
      options: DEFAULT_TRANSCRIPTION_OPTIONS,
      has_activations: false,
    };
    onOpenLessonInStudio(project);
  };

  const levelBounds = getLevelXpBounds(progress.xp, progress.level);
  const achievements = useMemo(() => computeCourseAchievements(progress), [progress]);
  const activeLessonProg = progress.lessons[activeLesson.id];
  const lessonMetadata: SongMetadata = useMemo(
    () => ({
      title: activeLesson.title,
      artist: activeLesson.weekTitle,
      creator: 'Academia Paradiddle Studio',
      description: activeLesson.subtitle,
      bpm: activeLesson.bpm,
      length: activeLesson.durationSec,
      complexity: Math.min(5, Math.ceil(activeLesson.week / 2)),
      youtube_url: '',
      youtube_offset_ms: 0,
      calibration_offset_ms: 0,
    }),
    [activeLesson],
  );

  const allQuizAnswered = activeLesson.quiz.every((q) => quizAnswers[q.id] !== undefined);
  const allQuizCorrect = activeLesson.quiz.every((q) => quizAnswers[q.id] === q.correctIndex);

  return (
    <div className="flex-1 overflow-y-auto bg-[#09090b]">
      <div className="max-w-[1380px] mx-auto px-5 py-6 space-y-6">
        {/* Top Gamified Academy Header */}
        {embeddedInMod && onBackToMod && (
          <button
            type="button"
            onClick={onBackToMod}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{lang === 'en' ? 'Back to Mod Details' : 'Voltar aos detalhes do Mod'}</span>
          </button>
        )}

        <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            <div className="space-y-1.5">
              <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-zinc-500">
                <span className="w-1.5 h-1.5 rounded-full bg-[#ff4d2e]" />
                <span>
                  {lang === 'en'
                    ? 'Official Course Mod · Zero to Expert in 8 Weeks'
                    : 'Mod Oficial do Curso · Do Zero ao Expert em 8 Semanas'}
                </span>
              </div>
              <h1 className="text-2xl font-bold tracking-tight text-zinc-100 flex items-center gap-2.5">
                <GraduationCap className="w-6 h-6 text-[#ff6448]" />
                <span>
                  {lang === 'en'
                    ? 'Complete VR Drum & Sheet Music Course'
                    : 'Curso Completo de Bateria & Partitura'}
                </span>
              </h1>
              <p className="text-xs text-zinc-400 max-w-2xl">
                {lang === 'en'
                  ? '24 progressive lessons with native English ElevenLabs audio coaching, 5-line PAS sheet music reading, interactive 3D practice for stars, and 1-click Meta Quest 2/3/3S VR Mod installation.'
                  : '24 aulas progressivas com narração em português (ElevenLabs), leitura de partitura PAS em 5 linhas, prática interativa 3D valendo estrelas e pacote Mod oficial jogável no Meta Quest 2 / 3 / 3S.'}
              </p>
            </div>

            <div className="flex flex-wrap items-center gap-2 shrink-0">
              {/* Language Switcher: PT-BR | English */}
              <div className="inline-flex bg-[#09090b] border border-white/[0.1] rounded-lg p-0.5">
                <button
                  type="button"
                  onClick={() => setLang('pt')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                    lang === 'pt' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  🇧🇷 PT-BR
                </button>
                <button
                  type="button"
                  onClick={() => setLang('en')}
                  className={`px-2.5 py-1.5 rounded-md text-xs font-semibold transition cursor-pointer ${
                    lang === 'en' ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  🇺🇸 English
                </button>
              </div>

              {!user && (
                <button
                  type="button"
                  onClick={() =>
                    onRequireAuth(
                      lang === 'en'
                        ? 'Sign in to sync your XP, stars, and streak to the cloud.'
                        : 'Entre na sua conta para sincronizar seu XP, estrelas e ofensiva na nuvem.',
                    )
                  }
                  className="px-3.5 py-2 rounded-lg bg-[#18181c] hover:bg-[#222228] border border-white/[0.1] text-xs font-medium text-zinc-200 transition"
                >
                  {lang === 'en' ? 'Sync progress' : 'Salvar progresso'}
                </button>
              )}
              <button
                type="button"
                onClick={() => onInstallCourseVrMod(lang)}
                className="flex items-center gap-2 px-4 py-2 rounded-lg bg-[#ff4d2e] hover:bg-[#ff5e42] text-white text-xs font-semibold transition cursor-pointer"
              >
                <Usb className="w-4 h-4" />
                <span>
                  {lang === 'en'
                    ? 'Install EN Course Mod on Quest'
                    : 'Instalar Mod PT-BR no Quest'}
                </span>
              </button>
            </div>
          </div>

          {/* Gamified Stats Row */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 pt-2 border-t border-white/[0.06]">
            {/* Level + XP */}
            <div className="rounded-lg bg-[#09090b] border border-white/[0.07] p-3 space-y-1.5">
              <div className="flex items-center justify-between">
                <span className="text-[11px] font-semibold text-zinc-100 flex items-center gap-1.5">
                  <Trophy className="w-3.5 h-3.5 text-[#ff6448]" />
                  {lang === 'en' ? `Level ${progress.level}` : `Nível ${progress.level}`} · {progress.rank}
                </span>
                <span className="text-[10px] font-mono text-zinc-400">{progress.xp} XP</span>
              </div>
              <div className="h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                <div
                  className="h-full bg-gradient-to-r from-[#ff4d2e] to-amber-400 transition-all duration-300"
                  style={{ width: `${levelBounds.percent}%` }}
                />
              </div>
              <div className="text-[10px] font-mono text-zinc-500">
                {levelBounds.inLevelXp} / {levelBounds.neededXp} XP{' '}
                {lang === 'en' ? `to Level ${progress.level + 1}` : `para o Nível ${progress.level + 1}`}
              </div>
            </div>

            {/* Stars */}
            <div className="rounded-lg bg-[#09090b] border border-white/[0.07] p-3 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono uppercase text-zinc-500">
                  {lang === 'en' ? 'Stars' : 'Estrelas'}
                </div>
                <div className="text-lg font-bold font-mono text-amber-300 mt-0.5">
                  {progress.totalStars}
                  <span className="text-xs text-zinc-500 font-normal"> / {TOTAL_COURSE_STARS}</span>
                </div>
              </div>
              <Star className="w-6 h-6 text-amber-400 fill-amber-400/20" />
            </div>

            {/* Lessons Completed */}
            <div className="rounded-lg bg-[#09090b] border border-white/[0.07] p-3 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono uppercase text-zinc-500">
                  {lang === 'en' ? 'Progress' : 'Progresso'}
                </div>
                <div className="text-lg font-bold font-mono text-emerald-300 mt-0.5">
                  {progress.completedCount}
                  <span className="text-xs text-zinc-500 font-normal">
                    {' '}
                    / {TOTAL_COURSE_LESSONS} {lang === 'en' ? 'lessons' : 'aulas'}
                  </span>
                </div>
              </div>
              <CheckCircle2 className="w-6 h-6 text-emerald-400" />
            </div>

            {/* Daily Streak */}
            <div className="rounded-lg bg-[#09090b] border border-white/[0.07] p-3 flex items-center justify-between">
              <div>
                <div className="text-[10px] font-mono uppercase text-zinc-500">
                  {lang === 'en' ? 'Streak' : 'Ofensiva'}
                </div>
                <div className="text-lg font-bold font-mono text-orange-300 mt-0.5">
                  {progress.streakDays}{' '}
                  <span className="text-xs text-zinc-500 font-normal">
                    {lang === 'en'
                      ? progress.streakDays === 1
                        ? 'day'
                        : 'days'
                      : progress.streakDays === 1
                        ? 'dia'
                        : 'dias'}
                  </span>
                </div>
              </div>
              <Flame className="w-6 h-6 text-orange-400" />
            </div>
          </div>

          {/* Achievements Strip */}
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-[10px] font-mono uppercase text-zinc-500 mr-1 flex items-center gap-1">
              <Award className="w-3.5 h-3.5" /> {lang === 'en' ? 'Badges:' : 'Conquistas:'}
            </span>
            {achievements.map((a) => (
              <span
                key={a.id}
                title={a.description}
                className={`px-2 py-0.5 rounded-full text-[10px] font-medium border transition ${
                  a.unlocked
                    ? 'bg-amber-500/15 text-amber-200 border-amber-500/35'
                    : 'bg-zinc-900 text-zinc-600 border-white/[0.05]'
                }`}
              >
                {a.unlocked ? '★ ' : '○ '}
                {a.title}
              </span>
            ))}
          </div>
        </div>

        {/* Main 2-Column Academy Layout */}
        <div className="grid grid-cols-1 lg:grid-cols-[310px_minmax(0,1fr)] gap-5 items-start">
          {/* Left Column: 8-Week Interactive Roadmap */}
          <aside className="rounded-xl bg-[#111114] border border-white/[0.08] overflow-hidden">
            <div className="px-4 py-3 border-b border-white/[0.07] flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200">
                {lang === 'en' ? 'Course Roadmap (8 Weeks)' : 'Grade do Curso (8 Semanas)'}
              </span>
              <span className="text-[10px] font-mono text-zinc-500">
                {Math.round((progress.completedCount / TOTAL_COURSE_LESSONS) * 100)}%
              </span>
            </div>

            <div className="divide-y divide-white/[0.05] max-h-[760px] overflow-y-auto">
              {localizedWeeks.map((wk) => {
                const isOpen = expandedWeek === wk.week;
                const doneInWeek = wk.lessons.filter((l) => progress.lessons[l.id]?.completed).length;
                return (
                  <div key={wk.week}>
                    <button
                      type="button"
                      onClick={() => setExpandedWeek(isOpen ? 0 : wk.week)}
                      className="w-full px-3.5 py-2.5 flex items-center justify-between gap-2 text-left hover:bg-white/[0.03] transition"
                    >
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                          <span className="text-xs font-semibold text-zinc-100 truncate">
                            {wk.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-2 mt-1">
                          <span
                            className={`text-[9px] font-mono px-1.5 py-0.5 rounded border ${levelBadgeStyle(
                              wk.level,
                            )}`}
                          >
                            {wk.levelLabel}
                          </span>
                          <span className="text-[10px] font-mono text-zinc-500">
                            {doneInWeek}/{wk.lessons.length}{' '}
                            {lang === 'en' ? 'completed' : 'concluídas'}
                          </span>
                        </div>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-zinc-500 shrink-0 transition-transform ${
                          isOpen ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {isOpen && (
                      <div className="bg-[#0b0b0e] px-2 py-1.5 space-y-1">
                        {wk.lessons.map((lesson) => {
                          const active = lesson.id === activeLesson.id;
                          const rec = progress.lessons[lesson.id];
                          const stars = rec?.stars ?? 0;
                          return (
                            <button
                              key={lesson.id}
                              type="button"
                              onClick={() => setSelectedLessonId(lesson.id)}
                              className={`w-full text-left px-2.5 py-2 rounded-lg border transition ${
                                active
                                  ? 'bg-[#18181c] border-[#ff4d2e]/60 text-zinc-100'
                                  : 'bg-transparent border-transparent hover:bg-white/[0.04] text-zinc-400 hover:text-zinc-200'
                              }`}
                            >
                              <div className="flex items-start justify-between gap-2">
                                <span className="text-[11px] font-medium leading-snug">
                                  {lesson.week}.{lesson.lessonNum} · {lesson.title}
                                </span>
                                {rec?.completed && (
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                                )}
                              </div>
                              <div className="flex items-center justify-between mt-1.5">
                                <span className="text-[10px] font-mono text-zinc-500">
                                  {lesson.bpm} BPM · {lesson.bars} comp.
                                </span>
                                <div className="flex items-center gap-0.5">
                                  {[1, 2, 3].map((s) => (
                                    <Star
                                      key={s}
                                      className={`w-3 h-3 ${
                                        s <= stars
                                          ? 'text-amber-400 fill-amber-400'
                                          : 'text-zinc-700'
                                      }`}
                                    />
                                  ))}
                                </div>
                              </div>
                            </button>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </aside>

          {/* Right Column: Active Lesson Studio Workspace */}
          <div className="space-y-4 min-w-0">
            {/* Lesson Header Card */}
            <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-5 space-y-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[10px] font-mono uppercase tracking-wider text-[#ff6448]">
                      {lang === 'en'
                        ? `Week ${activeLesson.week} · Lesson ${activeLesson.lessonNum} of 3`
                        : `Semana ${activeLesson.week} · Aula ${activeLesson.lessonNum} de 3`}
                    </span>
                    <span
                      className={`text-[10px] font-mono px-2 py-0.5 rounded border ${levelBadgeStyle(
                        activeLesson.level,
                      )}`}
                    >
                      {activeLesson.levelLabel}
                    </span>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-zinc-900 border border-white/[0.08] text-zinc-300">
                      {activeLesson.bpm} BPM · {activeLesson.events.length} notas
                    </span>
                  </div>
                  <h2 className="text-lg font-bold text-zinc-100">{activeLesson.title}</h2>
                  <p className="text-xs text-zinc-400">{activeLesson.subtitle}</p>
                </div>

                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    disabled={activeLessonIndex <= 0}
                    onClick={() =>
                      activeLessonIndex > 0 &&
                      setSelectedLessonId(COURSE_LESSONS[activeLessonIndex - 1].id)
                    }
                    className="p-2 rounded-lg bg-[#18181c] hover:bg-[#222228] border border-white/[0.08] text-zinc-300 disabled:opacity-35 transition"
                    title="Aula anterior"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    disabled={activeLessonIndex >= COURSE_LESSONS.length - 1}
                    onClick={() =>
                      activeLessonIndex < COURSE_LESSONS.length - 1 &&
                      setSelectedLessonId(COURSE_LESSONS[activeLessonIndex + 1].id)
                    }
                    className="p-2 rounded-lg bg-[#18181c] hover:bg-[#222228] border border-white/[0.08] text-zinc-300 disabled:opacity-35 transition"
                    title="Próxima aula"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* ElevenLabs PT-BR Narrator Audio Bar */}
              <div className="rounded-xl bg-[#09090b] border border-white/[0.08] p-3.5 space-y-2.5">
                <audio
                  key={activeLesson.audioUrl}
                  ref={audioRef}
                  src={activeLesson.audioUrl}
                  preload="metadata"
                  onTimeUpdate={() => {
                    if (audioRef.current) setVoiceCurrent(audioRef.current.currentTime);
                  }}
                  onLoadedMetadata={() => {
                    if (audioRef.current) setVoiceDuration(audioRef.current.duration || 0);
                  }}
                  onEnded={() => setVoicePlaying(false)}
                  onError={() => setVoiceError(true)}
                />
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={toggleVoiceNarration}
                    className={`flex items-center gap-2 px-3.5 py-2 rounded-lg text-xs font-semibold transition cursor-pointer shrink-0 ${
                      voicePlaying
                        ? 'bg-[#ff4d2e] text-white'
                        : 'bg-zinc-100 hover:bg-white text-zinc-950'
                    }`}
                  >
                    {voicePlaying ? (
                      <>
                        <Pause className="w-3.5 h-3.5 fill-current" />
                        <span>{lang === 'en' ? 'Pause Coach' : 'Pausar Professor'}</span>
                      </>
                    ) : (
                      <>
                        <Headphones className="w-3.5 h-3.5" />
                        <span>
                          {lang === 'en' ? 'Listen to Lesson Coaching' : 'Ouvir Explicação da Aula'}
                        </span>
                      </>
                    )}
                  </button>

                  <div className="flex-1 min-w-[160px] space-y-1">
                    <div className="flex items-center justify-between gap-2 text-[10px] font-mono text-zinc-400">
                      <span className="flex items-center gap-1.5 min-w-0 truncate">
                        <Volume2 className="w-3 h-3 text-[#ff6448] shrink-0" />
                        <span className="truncate">
                          {lang === 'en'
                            ? 'English Voice Coaching · ElevenLabs AI'
                            : 'Narração em Português · ElevenLabs AI'}
                        </span>
                      </span>
                      <span className="whitespace-nowrap shrink-0 tabular-nums">
                        {formatAudioClock(voiceCurrent)} / {formatAudioClock(voiceDuration)}
                      </span>
                    </div>
                    <input
                      type="range"
                      min={0}
                      max={Math.max(1, voiceDuration)}
                      step={0.1}
                      value={voiceCurrent}
                      onChange={(e) => {
                        const v = Number(e.target.value);
                        if (audioRef.current) audioRef.current.currentTime = v;
                        setVoiceCurrent(v);
                      }}
                      className="w-full h-1.5 accent-[#ff4d2e] cursor-pointer"
                    />
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => {
                        const next = voiceRate === 1 ? 1.15 : 1;
                        setVoiceRate(next);
                        if (audioRef.current) audioRef.current.playbackRate = next;
                      }}
                      className="px-2 py-1 rounded bg-[#18181c] border border-white/[0.08] text-[10px] font-mono text-zinc-300 hover:text-white"
                      title="Velocidade da narração"
                    >
                      {voiceRate}×
                    </button>
                    <button
                      type="button"
                      onClick={() => setShowTranscript((v) => !v)}
                      className="px-2.5 py-1 rounded bg-[#18181c] border border-white/[0.08] text-[10px] font-medium text-zinc-300 hover:text-white"
                    >
                      {lang === 'en'
                        ? showTranscript
                          ? 'Hide script'
                          : 'Show script'
                        : showTranscript
                          ? 'Ocultar roteiro'
                          : 'Ver roteiro'}
                    </button>
                  </div>
                </div>

                {voiceError && (
                  <div className="text-[11px] text-amber-300/90">
                    Áudio da narração indisponível no momento — você pode ler o roteiro completo clicando em “Ver roteiro”.
                  </div>
                )}

                {showTranscript && (
                  <p className="text-xs text-zinc-300 leading-relaxed pt-2 border-t border-white/[0.06]">
                    “{activeLesson.narrationScript}”
                  </p>
                )}
              </div>

              {/* Visual Sticking & Counting Bar + Focus Pieces */}
              <div className="space-y-2.5">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold uppercase tracking-wider text-zinc-400">
                    {lang === 'en'
                      ? 'Counting & Sticking (R = Right · L = Left · KICK = Foot)'
                      : 'Contagem & Manulação (D = Direita · E = Esquerda · PÉ = Bumbo)'}
                  </span>
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeLesson.focusPieces.map((pid) => {
                      const spec = DRUM_PIECE_MAP[pid];
                      if (!spec) return null;
                      return (
                        <button
                          key={pid}
                          type="button"
                          onClick={() => handleUserPadHit(pid, 110)}
                          className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-md bg-[#18181c] hover:bg-[#222228] border border-white/[0.08] text-[10px] font-mono text-zinc-200 transition cursor-pointer"
                          title={`Clique para ouvir ${spec.label} (Tecla ${spec.keyDisplay})`}
                        >
                          <span
                            className="w-2 h-2 rounded-full"
                            style={{ backgroundColor: spec.color }}
                          />
                          <span>{spec.shortLabel}</span>
                          <span className="text-zinc-500">[{spec.keyDisplay}]</span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                <div className="grid grid-cols-2 sm:grid-cols-4 lg:grid-cols-8 gap-1.5">
                  {activeLesson.sticking.map((st, idx) => (
                    <div
                      key={idx}
                      className={`rounded-lg px-2.5 py-2 border text-center ${
                        st.accent
                          ? 'bg-[#ff4d2e]/12 border-[#ff4d2e]/40'
                          : 'bg-[#09090b] border-white/[0.07]'
                      }`}
                    >
                      <div className="text-[11px] font-mono font-bold text-zinc-100">{st.count}</div>
                      <div
                        className={`text-[10px] font-mono mt-0.5 ${
                          st.accent ? 'text-[#ff7860] font-semibold' : 'text-zinc-400'
                        }`}
                      >
                        {st.hand}
                      </div>
                      {st.piece && (
                        <div className="text-[9px] text-zinc-500 truncate mt-0.5">{st.piece}</div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              {/* 3 Theory & Sheet-Music Guide Cards */}
              <div className="grid grid-cols-1 md:grid-cols-3 gap-2.5">
                {activeLesson.theoryCards.map((card, i) => (
                  <div
                    key={i}
                    className="rounded-lg bg-[#09090b] border border-white/[0.07] p-3 space-y-1"
                  >
                    <div className="flex items-center gap-1.5 text-[10px] font-mono uppercase tracking-wider text-zinc-500">
                      {card.kind === 'technique' && <Drum className="w-3 h-3 text-[#ff6448]" />}
                      {card.kind === 'notation' && <FileMusic className="w-3 h-3 text-sky-400" />}
                      {card.kind === 'vr_tip' && <Sparkles className="w-3 h-3 text-emerald-400" />}
                      <span>
                        {card.kind === 'technique'
                          ? lang === 'en'
                            ? 'Technique'
                            : 'Técnica'
                          : card.kind === 'notation'
                            ? lang === 'en'
                              ? 'PAS Notation'
                              : 'Partitura PAS'
                            : lang === 'en'
                              ? 'Practice Tip'
                              : 'Dica Prática'}
                      </span>
                    </div>
                    <div className="text-xs font-semibold text-zinc-100">{card.title}</div>
                    <p className="text-[11px] text-zinc-400 leading-relaxed">{card.body}</p>
                  </div>
                ))}
              </div>
            </div>

            {/* Interactive 3D & Sheet Practice Studio */}
            <div className="rounded-xl bg-[#111114] border border-white/[0.08] overflow-hidden">
              {/* Practice Toolbar */}
              <div className="px-4 py-2.5 bg-[#0d0d10] border-b border-white/[0.07] flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  {/* Bateria 3D | Partitura Switch */}
                  <div className="inline-flex bg-[#09090b] border border-white/[0.08] rounded-md p-0.5">
                    <button
                      type="button"
                      onClick={() => setPracticeTab('3d')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium transition ${
                        practiceTab === '3d'
                          ? 'bg-zinc-100 text-zinc-950 font-semibold'
                          : 'text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      <Drum className="w-3.5 h-3.5" />
                      <span>{lang === 'en' ? '3D Drums' : 'Bateria 3D'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPracticeTab('sheet')}
                      className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded text-[11px] font-medium transition ${
                        practiceTab === 'sheet'
                          ? 'bg-zinc-100 text-zinc-950 font-semibold'
                          : 'text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      <FileMusic className="w-3.5 h-3.5" />
                      <span>{lang === 'en' ? 'PAS Sheet' : 'Partitura PAS'}</span>
                    </button>
                  </div>

                  {/* Demo vs Graded Practice Mode */}
                  <div className="inline-flex bg-[#09090b] border border-white/[0.08] rounded-md p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setPracticeMode(false);
                        setCompletionBanner(null);
                      }}
                      className={`px-2.5 py-1 rounded text-[11px] font-medium transition ${
                        !practiceMode
                          ? 'bg-zinc-800 text-zinc-100 font-semibold'
                          : 'text-zinc-500 hover:text-zinc-200'
                      }`}
                    >
                      {lang === 'en' ? 'Demo' : 'Demonstração'}
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPracticeMode(true);
                        setLoopEnabled(false);
                        setPlayScore(INITIAL_SCORE);
                        setCompletionBanner(null);
                        seekTo(0);
                      }}
                      className={`inline-flex items-center gap-1 px-2.5 py-1 rounded text-[11px] font-medium transition ${
                        practiceMode
                          ? 'bg-[#ff4d2e] text-white font-semibold'
                          : 'text-zinc-400 hover:text-zinc-100'
                      }`}
                    >
                      <Gamepad2 className="w-3.5 h-3.5" />
                      <span>{lang === 'en' ? 'Practice (Earn ★)' : 'Praticar (Valendo ★)'}</span>
                    </button>
                  </div>
                </div>

                {/* Speed, Metronome, Loop & Studio shortcut */}
                <div className="flex flex-wrap items-center gap-1.5">
                  <div className="inline-flex bg-[#09090b] border border-white/[0.08] rounded-md p-0.5">
                    {[0.5, 0.75, 0.9, 1.0].map((r) => (
                      <button
                        key={r}
                        type="button"
                        onClick={() => setPlaybackRate(r)}
                        className={`px-2 py-0.5 rounded text-[10px] font-mono transition ${
                          playbackRate === r
                            ? 'bg-zinc-800 text-zinc-100 font-semibold'
                            : 'text-zinc-500 hover:text-zinc-200'
                        }`}
                      >
                        {r}×
                      </button>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => setMetronomeEnabled((v) => !v)}
                    className={`px-2.5 py-1 rounded-md border text-[10px] font-mono transition ${
                      metronomeEnabled
                        ? 'bg-emerald-500/15 border-emerald-500/35 text-emerald-300'
                        : 'bg-[#09090b] border-white/[0.08] text-zinc-500'
                    }`}
                  >
                    Metrônomo {metronomeEnabled ? 'ON' : 'OFF'}
                  </button>

                  {!practiceMode && (
                    <button
                      type="button"
                      onClick={() => setLoopEnabled((v) => !v)}
                      className={`inline-flex items-center gap-1 px-2 py-1 rounded-md border text-[10px] font-mono transition ${
                        loopEnabled
                          ? 'bg-sky-500/15 border-sky-500/35 text-sky-300'
                          : 'bg-[#09090b] border-white/[0.08] text-zinc-500'
                      }`}
                      title="Repetir exercício automaticamente"
                    >
                      <Repeat className="w-3 h-3" />
                      <span>Loop</span>
                    </button>
                  )}

                  {onOpenLessonInStudio && (
                    <button
                      type="button"
                      onClick={handleOpenInStudio}
                      className="px-2.5 py-1 rounded-md bg-[#18181c] hover:bg-[#222228] border border-white/[0.1] text-[10px] font-medium text-zinc-200 transition"
                    >
                      Abrir no Studio
                    </button>
                  )}
                </div>
              </div>

              {/* Completion / Stars Result Banner */}
              {completionBanner && (
                <div className="px-4 py-3 bg-emerald-500/10 border-b border-emerald-500/25 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <div className="flex items-center gap-0.5">
                      {[1, 2, 3].map((s) => (
                        <Star
                          key={s}
                          className={`w-5 h-5 ${
                            s <= completionBanner.stars
                              ? 'text-amber-400 fill-amber-400'
                              : 'text-zinc-700'
                          }`}
                        />
                      ))}
                    </div>
                    <div>
                      <div className="text-xs font-semibold text-emerald-200">
                        {completionBanner.label}
                      </div>
                      <div className="text-[11px] font-mono text-zinc-400">
                        Precisão: {completionBanner.accuracy}%
                        {completionBanner.xpGained > 0 && ` · +${completionBanner.xpGained} XP`}
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setCompletionBanner(null);
                      setPlayScore(INITIAL_SCORE);
                      seekTo(0);
                      togglePlay();
                    }}
                    className="px-3 py-1.5 rounded-md bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold transition"
                  >
                    Tocar novamente
                  </button>
                </div>
              )}

              {/* Stage Viewport */}
              <div className="h-[400px] relative bg-[#09090b]">
                <div className={practiceTab === '3d' ? 'w-full h-full relative' : 'hidden'}>
                  <DrumStage3D
                    ref={stageRef}
                    events={activeLesson.events}
                    bpm={activeLesson.bpm}
                    visualTimeRef={visualTimeRef}
                    hitNoteIdsRef={hitNoteIdsRef}
                    isPlaying={isPlaying}
                    displayTime={displayTime}
                    duration={activeLesson.durationSec}
                    stemsLoading={false}
                    playbackRate={playbackRate}
                    difficulty="Expert"
                    availableDifficulties={['Expert']}
                    onSeekStart={() => seekTo(0)}
                    onTogglePlay={togglePlay}
                    onStop={stopPlayback}
                    onChangePlaybackRate={setPlaybackRate}
                    onChangeDifficulty={() => {}}
                    playMode={practiceMode}
                    onTogglePlayMode={() => setPracticeMode((v) => !v)}
                    onPadHit={handleUserPadHit}
                    playScore={playScore}
                    mutedLanes={mutedLanesRef.current}
                    softPreview
                  />
                </div>
                {practiceTab === 'sheet' && (
                  <div className="w-full h-full flex flex-col">
                    <div className="flex-1 min-h-0">
                      <DrumSheetMusic
                        events={activeLesson.events}
                        metadata={lessonMetadata}
                        difficulty="Expert"
                        currentTimeRef={visualTimeRef}
                        isPlaying={isPlaying}
                        variant="sheet"
                        embedded
                        onSeek={seekTo}
                        onPreviewHit={handleUserPadHit}
                      />
                    </div>
                    <div className="px-3 py-1.5 bg-[#111114] border-t border-white/[0.08] flex items-center justify-between gap-2 shrink-0">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => seekTo(0)}
                          className="p-1.5 rounded text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={togglePlay}
                          className={`px-3 py-1 rounded flex items-center gap-1.5 text-[11px] font-semibold transition ${
                            isPlaying
                              ? 'bg-[#ff4d2e] text-white'
                              : 'bg-zinc-100 text-zinc-950 hover:bg-white'
                          }`}
                        >
                          {isPlaying ? (
                            <Pause className="w-3.5 h-3.5 fill-current" />
                          ) : (
                            <Play className="w-3.5 h-3.5 fill-current" />
                          )}
                          <span>{isPlaying ? 'Pausar' : 'Tocar'}</span>
                        </button>
                        <button
                          type="button"
                          onClick={stopPlayback}
                          className="p-1.5 rounded text-zinc-400 hover:text-zinc-100 hover:bg-white/[0.06]"
                        >
                          <Square className="w-3 h-3 fill-current" />
                        </button>
                      </div>
                      <span className="text-[11px] font-mono text-zinc-400">
                        {displayTime.toFixed(1)}s / {activeLesson.durationSec.toFixed(1)}s
                      </span>
                    </div>
                  </div>
                )}
              </div>

              {/* Bottom Action Strip for Quest VR learners */}
              <div className="px-4 py-2.5 bg-[#0d0d10] border-t border-white/[0.07] flex flex-wrap items-center justify-between gap-2 text-[11px] text-zinc-400">
                <span>
                  Pratique com teclado (<code className="font-mono text-zinc-300">Espaço, S, A, E, W, R, F, Q, J, K</code>),
                  clicando nos pads ou com bateria eletrônica USB MIDI.
                </span>
                <button
                  type="button"
                  onClick={() => void handleMarkCompletedOnQuest()}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#18181c] hover:bg-[#222228] border border-white/[0.1] text-zinc-200 text-[11px] font-medium transition cursor-pointer"
                >
                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-400" />
                  <span>Já treinei no Quest VR (Marcar concluída)</span>
                </button>
              </div>
            </div>

            {/* Interactive Music Theory & Sheet-Reading Quiz */}
            <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  <HelpCircle className="w-4 h-4 text-[#ff6448]" />
                  <h3 className="text-sm font-semibold text-zinc-100">
                    {lang === 'en'
                      ? 'Music Theory & Sheet-Reading Quiz (+35 XP)'
                      : 'Desafio de Teoria & Leitura de Partitura (+35 XP)'}
                  </h3>
                </div>
                {activeLessonProg?.quizPassed && (
                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-500/35 text-[11px] font-medium text-emerald-300">
                    <CheckCircle2 className="w-3.5 h-3.5" />{' '}
                    {lang === 'en' ? 'Quiz passed!' : 'Quiz aprovado!'}
                  </span>
                )}
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                {activeLesson.quiz.map((q, qIdx) => {
                  const chosen = quizAnswers[q.id];
                  const isCorrect = chosen === q.correctIndex;
                  return (
                    <div
                      key={q.id}
                      className="rounded-lg bg-[#09090b] border border-white/[0.07] p-3.5 space-y-2.5"
                    >
                      <div className="text-xs font-medium text-zinc-100 leading-snug">
                        <span className="font-mono text-[#ff6448] mr-1.5">Q{qIdx + 1}.</span>
                        {q.question}
                      </div>
                      <div className="space-y-1.5">
                        {q.options.map((opt, optIdx) => {
                          const selected = chosen === optIdx;
                          let cls =
                            'bg-[#111114] border-white/[0.07] text-zinc-300 hover:border-white/20';
                          if (quizSubmitted) {
                            if (optIdx === q.correctIndex) {
                              cls = 'bg-emerald-500/15 border-emerald-500/45 text-emerald-200';
                            } else if (selected && !isCorrect) {
                              cls = 'bg-rose-500/15 border-rose-500/45 text-rose-200';
                            }
                          } else if (selected) {
                            cls = 'bg-[#ff4d2e]/15 border-[#ff4d2e]/60 text-zinc-100';
                          }
                          return (
                            <button
                              key={optIdx}
                              type="button"
                              onClick={() => {
                                setQuizSubmitted(false);
                                setQuizAnswers((prev) => ({ ...prev, [q.id]: optIdx }));
                              }}
                              className={`w-full text-left px-3 py-2 rounded-md border text-[11px] transition cursor-pointer ${cls}`}
                            >
                              {opt}
                            </button>
                          );
                        })}
                      </div>
                      {quizSubmitted && (
                        <div
                          className={`text-[11px] leading-relaxed pt-1 ${
                            isCorrect ? 'text-emerald-300' : 'text-amber-300'
                          }`}
                        >
                          <BookOpen className="w-3 h-3 inline mr-1" />
                          {q.explanation}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                {quizSubmitted && (
                  <div className="text-xs">
                    {allQuizCorrect ? (
                      <span className="text-emerald-300 font-semibold">
                        Excelente! Você acertou todas e garantiu +35 XP na sua conta!
                      </span>
                    ) : (
                      <span className="text-amber-300">
                        Revise a explicação acima e tente novamente para conquistar o bônus de XP.
                      </span>
                    )}
                  </div>
                )}
                <button
                  type="button"
                  disabled={!allQuizAnswered}
                  onClick={() => void handleSubmitQuiz()}
                  className="ml-auto px-4 py-2 rounded-lg bg-[#ff4d2e] hover:bg-[#ff5e42] disabled:opacity-40 text-white text-xs font-semibold transition cursor-pointer"
                >
                  {lang === 'en' ? 'Check Answers' : 'Verificar Respostas'}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
