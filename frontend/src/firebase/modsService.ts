import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  orderBy,
  query,
  where,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { getDownloadURL, ref, uploadBytesResumable } from 'firebase/storage';
import { db, functions, storage } from './config';

export type ModCategory =
  | 'pak_env'
  | 'pak_drum'
  | 'pak_sticks'
  | 'drum_layout'
  | 'pdf_pack'
  | 'course_pack';

export type ModPlatform = 'quest' | 'pcvr';

export interface CommunityModMeta {
  id: string;
  title: string;
  summary: string;
  description: string;
  category: ModCategory;
  platforms: ModPlatform[];
  modVersion: string;
  installSubfolder: string;
  coverDataUrl: string;
  screenshots: string[];
  fileName: string;
  fileUrl: string;
  fileSizeBytes: number;
  authorUid: string;
  authorName: string;
  authorPhoto: string;
  downloads: number;
  commentCount: number;
  ratingAvg: number;
  ratingCount: number;
  createdAtMs: number;
  isOfficial?: boolean;
  courseLang?: 'pt' | 'en';
  modKind?: 'course' | 'multiplayer';
  standalonePakUrl?: string;
  standalonePakName?: string;
  ue5KitUrl?: string;
}

export interface ModComment {
  id: string;
  uid: string;
  authorName: string;
  authorPhoto: string;
  text: string;
  createdAtMs: number;
}

export const MOD_CATEGORY_META: Record<
  ModCategory,
  {
    label: string;
    shortLabel: string;
    targetFolder: string;
    badgeClass: string;
    acceptHint: string;
  }
> = {
  pak_env: {
    label: 'Ambientes 3D (.pak)',
    shortLabel: 'Ambiente .pak',
    targetFolder: 'Mods/',
    badgeClass: 'bg-purple-500/15 text-purple-300 border-purple-500/30',
    acceptHint: '.pak ou .zip com .pak',
  },
  pak_drum: {
    label: 'Baterias & Peças (.pak)',
    shortLabel: 'Bateria .pak',
    targetFolder: 'Mods/',
    badgeClass: 'bg-orange-500/15 text-orange-300 border-orange-500/30',
    acceptHint: '.pak ou .zip com .pak',
  },
  pak_sticks: {
    label: 'Baquetas & Skins (.pak)',
    shortLabel: 'Baquetas / Skin',
    targetFolder: 'Mods/',
    badgeClass: 'bg-pink-500/15 text-pink-300 border-pink-500/30',
    acceptHint: '.pak ou .zip com .pak',
  },
  drum_layout: {
    label: 'Layouts de Kit',
    shortLabel: 'Layout de Kit',
    targetFolder: 'DrumLayouts/',
    badgeClass: 'bg-sky-500/15 text-sky-300 border-sky-500/30',
    acceptHint: '.rlrr ou .json',
  },
  pdf_pack: {
    label: 'Partituras PDF (VR)',
    shortLabel: 'Partitura PDF',
    targetFolder: 'PDFs/',
    badgeClass: 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30',
    acceptHint: '.pdf para estante 3D',
  },
  course_pack: {
    label: 'Cursos & Pacotes VR',
    shortLabel: 'Curso VR',
    targetFolder: 'Songs/ + PDFs/',
    badgeClass: 'bg-amber-500/15 text-amber-300 border-amber-500/30',
    acceptHint: '.zip completo de aulas',
  },
};

export const ALL_MOD_CATEGORIES: ModCategory[] = [
  'course_pack',
  'drum_layout',
  'pak_env',
  'pak_drum',
  'pak_sticks',
  'pdf_pack',
];

export const MAX_MOD_UPLOAD_BYTES = 80 * 1024 * 1024; // 80 MB
export const MAX_MOD_SCREENSHOTS = 5;

const STORAGE_COURSE_BASE =
  'https://firebasestorage.googleapis.com/v0/b/paradiddle-studio.firebasestorage.app/o/';

export function getCourseStorageUrl(path: string): string {
  return `${STORAGE_COURSE_BASE}${encodeURIComponent(path)}?alt=media`;
}

/**
 * Compresses any uploaded mod screenshot into lightweight 16:9-bounded WebP (~80% quality, <= 1280px)
 * so up to 5 screenshots stay fast and compact before uploading.
 */
export async function compressModScreenshotToWebp(file: File): Promise<string> {
  const bitmap = await createImageBitmap(file);
  const maxW = 1120;
  const maxH = 630;
  const scale = Math.min(1, maxW / bitmap.width, maxH / bitmap.height);
  const w = Math.max(1, Math.round(bitmap.width * scale));
  const h = Math.max(1, Math.round(bitmap.height * scale));
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('Canvas indisponível para comprimir imagem.');
  ctx.drawImage(bitmap, 0, 0, w, h);
  bitmap.close();

  // Try 0.78 -> 0.65 -> 0.52 quality so data URL stays comfortably under 150 KB
  for (const q of [0.78, 0.64, 0.5]) {
    const out = canvas.toDataURL('image/webp', q);
    if (out.startsWith('data:image/webp') && out.length <= 165_000) {
      return out;
    }
  }
  return canvas.toDataURL('image/jpeg', 0.72);
}

function docToModMeta(id: string, d: Record<string, unknown>): CommunityModMeta {
  const createdAt = d.createdAt as { toMillis?: () => number } | undefined;
  const rawShots = Array.isArray(d.screenshots)
    ? d.screenshots.filter((x): x is string => typeof x === 'string' && x.length > 0)
    : [];
  const cover = String(d.coverDataUrl || '');
  const rawCourseLang = String(d.courseLang || '');
  const rawModKind = String(d.modKind || '');
  const rawStandalonePak = String(d.standalonePakUrl || '');
  const rawStandalonePakName = String(d.standalonePakName || '');
  const rawUe5Kit = String(d.ue5KitUrl || '');

  return {
    id,
    title: String(d.title || 'Mod sem título'),
    summary: String(d.summary || ''),
    description: String(d.description || ''),
    category: (d.category as ModCategory) || 'pak_env',
    platforms: Array.isArray(d.platforms)
      ? (d.platforms.filter((p) => p === 'quest' || p === 'pcvr') as ModPlatform[])
      : ['quest', 'pcvr'],
    modVersion: String(d.modVersion || '1.0.0'),
    installSubfolder: String(d.installSubfolder || id),
    coverDataUrl: cover,
    screenshots: rawShots.length > 0 ? rawShots : cover ? [cover] : [],
    fileName: String(d.fileName || ''),
    fileUrl: String(d.fileUrl || ''),
    fileSizeBytes: Number(d.fileSizeBytes || 0),
    authorUid: String(d.authorUid || ''),
    authorName: String(d.authorName || 'Criador'),
    authorPhoto: String(d.authorPhoto || ''),
    downloads: Number(d.downloads || 0),
    commentCount: Number(d.commentCount || 0),
    ratingAvg: Number(d.ratingAvg || 0),
    ratingCount: Number(d.ratingCount || 0),
    createdAtMs: createdAt?.toMillis ? createdAt.toMillis() : Date.now(),
    isOfficial: Boolean(d.isOfficial),
    courseLang: rawCourseLang === 'pt' || rawCourseLang === 'en' ? rawCourseLang : undefined,
    modKind: rawModKind === 'course' || rawModKind === 'multiplayer' ? rawModKind : undefined,
    standalonePakUrl: rawStandalonePak || undefined,
    standalonePakName: rawStandalonePakName || undefined,
    ue5KitUrl: rawUe5Kit || undefined,
  };
}

/**
 * Loads ALL published mods (official + community) 100% live from Cloud Firestore (`/mods`).
 */
export async function listAllModsMerged(maxItems = 80): Promise<CommunityModMeta[]> {
  const q = query(collection(db, 'mods'), where('ready', '==', true), limit(maxItems));
  const snap = await getDocs(q);

  const items: CommunityModMeta[] = [];
  snap.forEach((docSnap) => {
    items.push(docToModMeta(docSnap.id, docSnap.data() as Record<string, unknown>));
  });

  items.sort((a, b) => {
    if (Boolean(a.isOfficial) !== Boolean(b.isOfficial)) return a.isOfficial ? -1 : 1;
    return b.createdAtMs - a.createdAtMs;
  });
  return items;
}

export async function getModById(modId: string): Promise<CommunityModMeta | null> {
  const snap = await getDoc(doc(db, 'mods', modId)).catch(() => null);
  if (!snap || !snap.exists()) return null;
  return docToModMeta(snap.id, snap.data() as Record<string, unknown>);
}

export async function listModComments(modId: string): Promise<ModComment[]> {
  try {
    const q = query(
      collection(db, 'mods', modId, 'comments'),
      orderBy('createdAt', 'desc'),
      limit(60),
    );
    const snap = await getDocs(q);
    const items: ModComment[] = [];
    snap.forEach((docSnap) => {
      const d = docSnap.data();
      const ts = d.createdAt as { toMillis?: () => number } | undefined;
      items.push({
        id: docSnap.id,
        uid: String(d.uid || ''),
        authorName: String(d.authorName || 'Usuário'),
        authorPhoto: String(d.authorPhoto || ''),
        text: String(d.text || ''),
        createdAtMs: ts?.toMillis ? ts.toMillis() : Date.now(),
      });
    });
    return items;
  } catch {
    return [];
  }
}

export async function getUserModRating(modId: string, uid: string): Promise<number> {
  try {
    const snap = await getDoc(doc(db, 'mods', modId, 'ratings', uid));
    if (!snap.exists()) return 0;
    return Number(snap.data()?.rating || 0);
  } catch {
    return 0;
  }
}

export async function addModComment(
  modId: string,
  text: string,
): Promise<{ commentId: string; commentCount: number }> {
  const fn = httpsCallable<
    { modId: string; text: string },
    { ok: boolean; commentId: string; commentCount: number }
  >(functions, 'addModComment');
  const res = await fn({ modId, text });
  return { commentId: res.data.commentId, commentCount: res.data.commentCount };
}

export async function deleteModComment(
  modId: string,
  commentId: string,
): Promise<{ commentCount: number }> {
  const fn = httpsCallable<
    { modId: string; commentId: string },
    { ok: boolean; commentCount: number }
  >(functions, 'deleteModComment');
  const res = await fn({ modId, commentId });
  return { commentCount: res.data.commentCount };
}

export async function publishCommunityMod(params: {
  title: string;
  summary: string;
  description: string;
  category: ModCategory;
  platforms: ModPlatform[];
  modVersion: string;
  installSubfolder?: string;
  coverDataUrl?: string;
  screenshots?: string[];
  file: File;
  onProgress?: (pct: number, stage: string) => void;
}): Promise<{ modId: string }> {
  const { file, onProgress, ...metaPayload } = params;
  if (file.size <= 0 || file.size > MAX_MOD_UPLOAD_BYTES) {
    throw new Error('O arquivo do mod deve ter no máximo 80 MB.');
  }

  onProgress?.(8, 'Validando metadados, capa e prints...');
  const publishFn = httpsCallable<
    typeof metaPayload,
    { ok: boolean; modId: string; uploadTicketExpiresAtMs: number }
  >(functions, 'publishMod');
  const { data } = await publishFn(metaPayload);
  const modId = data.modId;

  const cleanFileName =
    file.name
      .normalize('NFD')
      .replace(/[\u0300-\u036f]/g, '')
      .replace(/[^A-Za-z0-9._-]+/g, '_')
      .slice(-96) || 'mod.zip';

  onProgress?.(16, `Enviando ${cleanFileName}...`);
  const storageRef = ref(storage, `mods/${modId}/${cleanFileName}`);
  const uploadTask = uploadBytesResumable(storageRef, file, {
    contentType: file.type || 'application/octet-stream',
  });

  const downloadUrl = await new Promise<string>((resolve, reject) => {
    uploadTask.on(
      'state_changed',
      (snap) => {
        const frac = snap.totalBytes > 0 ? snap.bytesTransferred / snap.totalBytes : 0;
        onProgress?.(Math.round(16 + frac * 76), `Enviando arquivo (${Math.round(frac * 100)}%)...`);
      },
      (err) => reject(err),
      async () => {
        try {
          const url = await getDownloadURL(uploadTask.snapshot.ref);
          resolve(url);
        } catch (e) {
          reject(e);
        }
      },
    );
  });

  onProgress?.(95, 'Verificando integridade e publicando mod...');
  const finalizeFn = httpsCallable<
    { modId: string; fileName: string; downloadUrl: string },
    { ok: boolean; modId: string; fileUrl: string; fileSizeBytes: number }
  >(functions, 'finalizeModFile');
  await finalizeFn({ modId, fileName: cleanFileName, downloadUrl });
  onProgress?.(100, 'Mod publicado na comunidade!');
  return { modId };
}

export async function deleteCommunityMod(modId: string): Promise<void> {
  const fn = httpsCallable<{ modId: string }, { ok: boolean }>(functions, 'deleteMod');
  await fn({ modId });
}

export async function rateCommunityMod(
  modId: string,
  rating: number,
): Promise<{ ratingAvg: number; ratingCount: number; userRating: number }> {
  const fn = httpsCallable<
    { modId: string; rating: number },
    { ok: boolean; ratingAvg: number; ratingCount: number; userRating: number }
  >(functions, 'rateMod');
  const res = await fn({ modId, rating });
  return {
    ratingAvg: res.data.ratingAvg,
    ratingCount: res.data.ratingCount,
    userRating: res.data.userRating,
  };
}

export async function recordModDownload(modId: string): Promise<{ downloads: number } | null> {
  try {
    const fn = httpsCallable<{ modId: string }, { counted: boolean; downloads: number }>(
      functions,
      'recordModDownload',
    );
    const res = await fn({ modId });
    return { downloads: res.data.downloads };
  } catch {
    return null;
  }
}

export async function triggerModBrowserDownload(mod: CommunityModMeta): Promise<void> {
  if (!mod.fileUrl) return;
  void recordModDownload(mod.id);
  const a = document.createElement('a');
  a.href = mod.fileUrl;
  a.download = mod.fileName || 'mod.zip';
  a.target = '_blank';
  a.rel = 'noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();
}
