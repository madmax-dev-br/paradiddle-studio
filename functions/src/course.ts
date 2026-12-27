import { FieldValue, Firestore } from 'firebase-admin/firestore';
import { HttpsError } from 'firebase-functions/v2/https';
import { enforceRateLimits } from './rateLimit';

const ONE_HOUR_MS = 60 * 60 * 1000;

export interface LessonProgressEntry {
  completed: boolean;
  stars: number;
  bestAccuracy: number;
  bestScore: number;
  quizPassed: boolean;
  completedAtMs: number;
}

export interface CourseProgressDoc {
  xp: number;
  level: number;
  rankTitle: string;
  streakDays: number;
  lastPracticeDate: string;
  completedCount: number;
  totalStars: number;
  lessons: Record<string, LessonProgressEntry>;
}

function getBrazilDateKey(nowMs: number): string {
  // UTC-3 (America/Sao_Paulo) calendar date key YYYY-MM-DD
  const d = new Date(nowMs - 3 * 60 * 60 * 1000);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getYesterdayBrazilDateKey(nowMs: number): string {
  return getBrazilDateKey(nowMs - 24 * 60 * 60 * 1000);
}

function computeRank(xp: number): { level: number; rankTitle: string } {
  const level = Math.max(1, Math.floor(xp / 350) + 1);
  if (xp >= 4800) return { level, rankTitle: 'Mestre da Bateria' };
  if (xp >= 3400) return { level, rankTitle: 'Virtuoso' };
  if (xp >= 2100) return { level, rankTitle: 'Session Drummer' };
  if (xp >= 1000) return { level, rankTitle: 'Groover' };
  if (xp >= 350) return { level, rankTitle: 'Baterista em Evolução' };
  return { level, rankTitle: 'Iniciante' };
}

export async function handleSaveCourseProgress(params: {
  db: Firestore;
  uid: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; progress: CourseProgressDoc }> {
  const { db, uid, payload } = params;

  const lessonId = typeof payload.lessonId === 'string' ? payload.lessonId.trim() : '';
  if (!/^[a-z0-9_-]{2,48}$/.test(lessonId)) {
    throw new HttpsError('invalid-argument', 'ID de aula inválido.');
  }

  const stars = Math.max(0, Math.min(3, Math.round(Number(payload.stars ?? 0))));
  const bestAccuracy = Math.max(0, Math.min(100, Math.round(Number(payload.bestAccuracy ?? 0))));
  const bestScore = Math.max(0, Math.min(500_000, Math.round(Number(payload.bestScore ?? 0))));
  const quizPassed = payload.quizPassed === true;
  const completed = payload.completed === true || stars > 0 || quizPassed;

  await enforceRateLimits(db, [
    {
      bucketId: `course_u_1h_${uid}`,
      maxRequests: 120,
      windowMs: ONE_HOUR_MS,
      cooldownMs: 1000,
      actionLabel: 'salvar progresso da academia',
    },
  ]);

  const progressRef = db
    .collection('users')
    .doc(uid)
    .collection('courseProgress')
    .doc('main');

  const nowMs = Date.now();
  const todayKey = getBrazilDateKey(nowMs);
  const yesterdayKey = getYesterdayBrazilDateKey(nowMs);

  const progress = await db.runTransaction(async (tx) => {
    const snap = await tx.get(progressRef);
    const existing = snap.exists ? (snap.data() as Record<string, unknown>) : {};
    const prevLessons =
      existing.lessons && typeof existing.lessons === 'object'
        ? ({ ...(existing.lessons as Record<string, LessonProgressEntry>) })
        : {};

    // Cap total stored lesson keys to prevent abuse
    if (!prevLessons[lessonId] && Object.keys(prevLessons).length >= 80) {
      throw new HttpsError('resource-exhausted', 'Limite de aulas registradas atingido.');
    }

    const prevEntry = prevLessons[lessonId];
    prevLessons[lessonId] = {
      completed: Boolean(prevEntry?.completed || completed),
      stars: Math.max(prevEntry?.stars ?? 0, stars),
      bestAccuracy: Math.max(prevEntry?.bestAccuracy ?? 0, bestAccuracy),
      bestScore: Math.max(prevEntry?.bestScore ?? 0, bestScore),
      quizPassed: Boolean(prevEntry?.quizPassed || quizPassed),
      completedAtMs: prevEntry?.completedAtMs || nowMs,
    };

    const prevDate = typeof existing.lastPracticeDate === 'string' ? existing.lastPracticeDate : '';
    let streakDays = Number(existing.streakDays || 0);
    if (prevDate === todayKey) {
      streakDays = Math.max(1, streakDays);
    } else if (prevDate === yesterdayKey) {
      streakDays += 1;
    } else {
      streakDays = 1;
    }

    let completedCount = 0;
    let totalStars = 0;
    let xp = Math.min(30, streakDays) * 25;
    for (const entry of Object.values(prevLessons)) {
      if (entry.completed) {
        completedCount += 1;
        xp += 100;
      }
      totalStars += Math.max(0, Math.min(3, Number(entry.stars || 0)));
      xp += Math.max(0, Math.min(3, Number(entry.stars || 0))) * 50;
      if (entry.quizPassed) xp += 75;
    }

    const { level, rankTitle } = computeRank(xp);
    const nextDoc: CourseProgressDoc = {
      xp,
      level,
      rankTitle,
      streakDays,
      lastPracticeDate: todayKey,
      completedCount,
      totalStars,
      lessons: prevLessons,
    };

    tx.set(progressRef, {
      ...nextDoc,
      updatedAt: FieldValue.serverTimestamp(),
    });

    return nextDoc;
  });

  return { ok: true, progress };
}
