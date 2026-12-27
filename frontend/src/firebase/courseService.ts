import { doc, getDoc } from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { db, functions, User } from './config';

export interface LessonProgressRecord {
  stars: number; // 0..3
  bestAccuracy: number; // 0..100
  quizPassed: boolean;
  completed: boolean;
  updatedAtMs: number;
}

export interface CourseProgressState {
  xp: number;
  level: number;
  rank: string;
  streakDays: number;
  lastPracticeDate: string;
  completedCount: number;
  totalStars: number;
  lessons: Record<string, LessonProgressRecord>;
}

export interface CourseAchievement {
  id: string;
  title: string;
  description: string;
  unlocked: boolean;
}

const LOCAL_STORAGE_KEY = 'paradiddle_studio_course_progress_v1';

export const EMPTY_COURSE_PROGRESS: CourseProgressState = {
  xp: 0,
  level: 1,
  rank: 'Iniciante',
  streakDays: 0,
  lastPracticeDate: '',
  completedCount: 0,
  totalStars: 0,
  lessons: {},
};

function computeRankFromLevel(level: number): string {
  if (level >= 12) return 'Lenda da Bateria';
  if (level >= 9) return 'Mestre Expert';
  if (level >= 6) return 'Baterista Avançado';
  if (level >= 4) return 'Groove Intermediário';
  if (level >= 2) return 'Aprendiz de Ritmo';
  return 'Iniciante';
}

function getBrazilDateKey(nowMs: number): string {
  const brt = new Date(nowMs - 3 * 60 * 60 * 1000);
  return brt.toISOString().slice(0, 10);
}

function recomputeLocalProgress(
  prev: CourseProgressState,
  lessonId: string,
  patch: { stars: number; bestAccuracy: number; quizPassed: boolean; completed: boolean },
): CourseProgressState {
  const now = Date.now();
  const prevRec = prev.lessons[lessonId] || {
    stars: 0,
    bestAccuracy: 0,
    quizPassed: false,
    completed: false,
    updatedAtMs: 0,
  };
  const nextRec: LessonProgressRecord = {
    stars: Math.max(prevRec.stars, Math.min(3, Math.max(0, Math.round(patch.stars)))),
    bestAccuracy: Math.max(prevRec.bestAccuracy, Math.min(100, Math.max(0, Math.round(patch.bestAccuracy)))),
    quizPassed: prevRec.quizPassed || patch.quizPassed,
    completed: prevRec.completed || patch.completed || patch.stars > 0,
    updatedAtMs: now,
  };
  const lessons = { ...prev.lessons, [lessonId]: nextRec };
  let totalStars = 0;
  let completedCount = 0;
  let xp = 0;
  for (const r of Object.values(lessons)) {
    totalStars += r.stars;
    if (r.completed) completedCount += 1;
    xp += r.stars * 45 + (r.quizPassed ? 35 : 0) + (r.completed ? 20 : 0);
  }
  const today = getBrazilDateKey(now);
  const yesterday = getBrazilDateKey(now - 24 * 60 * 60 * 1000);
  let streakDays = prev.streakDays || 0;
  if (prev.lastPracticeDate === today) {
    streakDays = Math.max(1, streakDays);
  } else if (prev.lastPracticeDate === yesterday) {
    streakDays += 1;
  } else {
    streakDays = 1;
  }
  const level = Math.max(1, Math.floor(xp / 220) + 1);
  return {
    xp,
    level,
    rank: computeRankFromLevel(level),
    streakDays,
    lastPracticeDate: today,
    completedCount,
    totalStars,
    lessons,
  };
}

function readLocalCourseProgress(): CourseProgressState {
  try {
    const raw = window.localStorage.getItem(LOCAL_STORAGE_KEY);
    if (!raw) return EMPTY_COURSE_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<CourseProgressState>;
    return {
      ...EMPTY_COURSE_PROGRESS,
      ...parsed,
      lessons: parsed.lessons || {},
    };
  } catch {
    return EMPTY_COURSE_PROGRESS;
  }
}

function writeLocalCourseProgress(state: CourseProgressState) {
  try {
    window.localStorage.setItem(LOCAL_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // ignore storage quota
  }
}

export async function loadCourseProgress(user: User | null): Promise<CourseProgressState> {
  const local = readLocalCourseProgress();
  if (!user) return local;

  try {
    const snap = await getDoc(doc(db, 'users', user.uid, 'courseProgress', 'main'));
    if (!snap.exists()) return local;
    const d = snap.data();
    const remote: CourseProgressState = {
      xp: Number(d.xp || 0),
      level: Number(d.level || 1),
      rank: String(d.rank || computeRankFromLevel(Number(d.level || 1))),
      streakDays: Number(d.streakDays || 0),
      lastPracticeDate: String(d.lastPracticeDate || ''),
      completedCount: Number(d.completedCount || 0),
      totalStars: Number(d.totalStars || 0),
      lessons: (d.lessons as Record<string, LessonProgressRecord>) || {},
    };
    if (remote.xp >= local.xp) {
      writeLocalCourseProgress(remote);
      return remote;
    }
    return local;
  } catch {
    return local;
  }
}

export async function submitLessonProgress(
  user: User | null,
  current: CourseProgressState,
  payload: {
    lessonId: string;
    stars: number;
    bestAccuracy: number;
    quizPassed: boolean;
    completed: boolean;
  },
): Promise<{ progress: CourseProgressState; xpGained: number; syncedToCloud: boolean }> {
  const optimistic = recomputeLocalProgress(current, payload.lessonId, payload);
  writeLocalCourseProgress(optimistic);

  if (!user) {
    return {
      progress: optimistic,
      xpGained: Math.max(0, optimistic.xp - current.xp),
      syncedToCloud: false,
    };
  }

  try {
    const fn = httpsCallable<
      typeof payload,
      {
        xp: number;
        xpGained: number;
        level: number;
        rank: string;
        streakDays: number;
        completedCount: number;
        totalStars: number;
        lessons: Record<string, LessonProgressRecord>;
      }
    >(functions, 'saveCourseProgress');
    const res = await fn(payload);
    const serverState: CourseProgressState = {
      xp: res.data.xp,
      level: res.data.level,
      rank: res.data.rank,
      streakDays: res.data.streakDays,
      lastPracticeDate: getBrazilDateKey(Date.now()),
      completedCount: res.data.completedCount,
      totalStars: res.data.totalStars,
      lessons: res.data.lessons,
    };
    writeLocalCourseProgress(serverState);
    return {
      progress: serverState,
      xpGained: res.data.xpGained,
      syncedToCloud: true,
    };
  } catch {
    return {
      progress: optimistic,
      xpGained: Math.max(0, optimistic.xp - current.xp),
      syncedToCloud: false,
    };
  }
}

export function getLevelXpBounds(xp: number, level: number): {
  inLevelXp: number;
  neededXp: number;
  percent: number;
} {
  const floor = (level - 1) * 220;
  const neededXp = 220;
  const inLevelXp = Math.max(0, xp - floor);
  return {
    inLevelXp: Math.min(neededXp, inLevelXp),
    neededXp,
    percent: Math.min(100, Math.round((inLevelXp / neededXp) * 100)),
  };
}

export function computeCourseAchievements(p: CourseProgressState): CourseAchievement[] {
  const quizzesPassed = Object.values(p.lessons).filter((l) => l.quizPassed).length;
  const hasParadiddle = Boolean(p.lessons['w4_l2']?.completed);
  const hasExam = Boolean(p.lessons['w8_l3']?.completed);
  return [
    {
      id: 'first_pulse',
      title: 'Primeiro Pulso',
      description: 'Complete sua 1ª aula na Academia',
      unlocked: p.completedCount >= 1,
    },
    {
      id: 'sheet_reader',
      title: 'Leitor de Partitura',
      description: 'Passe em 5 quizzes de teoria e leitura PAS',
      unlocked: quizzesPassed >= 5,
    },
    {
      id: 'paradiddle_master',
      title: 'Mestre do Paradiddle',
      description: 'Conclua a aula de Single Paradiddle (Semana 4)',
      unlocked: hasParadiddle,
    },
    {
      id: 'streak_3',
      title: 'Consistência de Ferro',
      description: 'Mantenha 3 dias seguidos de estudo',
      unlocked: p.streakDays >= 3,
    },
    {
      id: 'stars_30',
      title: 'Colecionador 30★',
      description: 'Conquiste 30 estrelas no modo prática',
      unlocked: p.totalStars >= 30,
    },
    {
      id: 'halfway',
      title: 'Meio Caminho',
      description: 'Complete 12 aulas (4 semanas)',
      unlocked: p.completedCount >= 12,
    },
    {
      id: 'expert_grad',
      title: 'Lenda da Bateria',
      description: 'Conclua o Exame Final Expert (Semana 8)',
      unlocked: hasExam,
    },
  ];
}
