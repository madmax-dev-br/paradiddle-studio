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

function previewUrl(file: string): string {
  return `${import.meta.env.BASE_URL}mod-previews/${file}`;
}

/**
 * Curated official Paradiddle Studio VR Courses & Drum Layouts with studio covers & screenshots.
 */
export const OFFICIAL_STUDIO_MODS: CommunityModMeta[] = [
  {
    id: 'official_course_vr_bundle',
    title: 'Curso Completo de Bateria VR — 8 Semanas (Português)',
    summary:
      '24 aulas progressivas do 0 ao Expert com voz em PT-BR (ElevenLabs), trilhas .rlrr sincronizadas e Guia de Partitura PAS em PDF.',
    description:
      'Mod oficial do curso completo de bateria e leitura musical do Paradiddle Studio em Português! Instala todas as 24 aulas diretamente em Songs/ (com narração real do professor em português + 4 cliques de contagem + metrônomo sincronizado às notas 3D) e o Guia de Partitura PAS 5 linhas em PDFs/ para abrir na estante virtual 3D dentro do Paradiddle VR. Você também pode explorar, ouvir e praticar todas as aulas interativamente clicando em "Abrir Curso Interativo" abaixo.',
    category: 'course_pack',
    platforms: ['quest', 'pcvr'],
    modVersion: '1.1.0',
    installSubfolder: 'Paradiddle_Studio_Curso_8_Semanas_PT',
    coverDataUrl: previewUrl('course-pt-1.svg'),
    screenshots: [previewUrl('course-pt-1.svg'), previewUrl('course-pt-2.svg')],
    fileName: 'Paradiddle_Studio_Curso_VR_8_Semanas.zip',
    fileUrl: getCourseStorageUrl('course/Paradiddle_Studio_Curso_VR_8_Semanas.zip'),
    fileSizeBytes: 10_517_728,
    authorUid: 'official',
    authorName: 'Paradiddle Studio',
    authorPhoto: '',
    downloads: 0,
    commentCount: 0,
    ratingAvg: 5.0,
    ratingCount: 1,
    createdAtMs: Date.UTC(2026, 11, 27),
    isOfficial: true,
    courseLang: 'pt',
    modKind: 'course',
    ue5KitUrl: getCourseStorageUrl('course/Paradiddle_Studio_UE5_Mod_Kit.zip'),
  },
  {
    id: 'official_course_vr_bundle_en',
    title: 'Complete VR Drum Course — 8 Weeks (English)',
    summary:
      '24 progressive lessons from Zero to Expert with native English ElevenLabs voice coaching, synced .rlrr charts & 5-line PAS PDF guide.',
    description:
      'Official English edition of the Paradiddle Studio Complete 8-Week Drum & Sheet Music Course! Automatically installs all 24 English-narrated lessons into Songs/ (real ElevenLabs English drum coach intro + 4-beat woodblock count-in + synced practice tracks) plus the 5-page PAS Drum Notation PDF Guide into PDFs/ for Paradiddle VR’s built-in 3D music stand. Includes interactive 3D practice, PAS sheet music, and 48 theory quizzes right inside this mod.',
    category: 'course_pack',
    platforms: ['quest', 'pcvr'],
    modVersion: '1.1.0',
    installSubfolder: 'Paradiddle_Studio_VR_Course_8_Weeks_EN',
    coverDataUrl: previewUrl('course-en-1.svg'),
    screenshots: [previewUrl('course-en-1.svg'), previewUrl('course-en-2.svg')],
    fileName: 'Paradiddle_Studio_VR_Drum_Course_8_Weeks_EN.zip',
    fileUrl: getCourseStorageUrl('course/Paradiddle_Studio_VR_Drum_Course_8_Weeks_EN.zip'),
    fileSizeBytes: 8_808_354,
    authorUid: 'official',
    authorName: 'Paradiddle Studio',
    authorPhoto: '',
    downloads: 0,
    commentCount: 0,
    ratingAvg: 5.0,
    ratingCount: 1,
    createdAtMs: Date.UTC(2026, 11, 26),
    isOfficial: true,
    courseLang: 'en',
    modKind: 'course',
    ue5KitUrl: getCourseStorageUrl('course/Paradiddle_Studio_UE5_Mod_Kit.zip'),
  },
  {
    id: 'official_multiplayer_vr_mod',
    title: 'Mod Multiplayer Customizável VR — 6 Jogadores & 10 Cenários (.pak)',
    summary:
      'Mod nativo UE 5.4 para até 6 bateristas simultâneos em 10 cenários 3D (Estádio, Festival, Espaço, Marte, Cyberpunk, Vulcão, Jazz, Aurora, Cânion e Synthwave).',
    description:
      'Mod oficial Multiplayer Customizável para Paradiddle VR (Meta Quest 2/3/3S e PCVR)! Jogue com até 6 bateristas simultâneos e escolha entre 10 cenários 3D customizáveis (Arena Rock Stadium, Festival ao Ar Livre, Estação Orbital no Espaço, Colônia em Marte, Cobertura Cyberpunk Neon, Caldeira Vulcânica, Clube de Jazz, Fiorde Ártico com Aurora Boreal, Deserto Red Rock e Horizonte Synthwave 80s), com 4 formações de palco (Semicírculo, 3 vs 3, Linha de Show e Arena 360°), luzes DMX, pirotecnia e clima.\n\nPersonalize também as regras de cada partida entre 5 modos (Batalha Pontuada, Sobrevivência / Morte Súbita, Co-op Banda Unida, Revezamento Passa-a-Baqueta e Duelo Livre de Rudimentos) e 25 parâmetros configuráveis. O pacote traz o Kit completo Unreal Engine 5.4 (ParadiddleWorkshop SDK · Chunk ID 21) com DataTables dos 10 cenários, Blueprints HttpBlueprint e scripts de 1 comando prontos para compilar o .pak nativo.',
    category: 'pak_env',
    platforms: ['quest', 'pcvr'],
    modVersion: '1.1.0',
    installSubfolder: 'ParadiddleMultiplayer',
    coverDataUrl: previewUrl('multiplayer-mod-1.svg'),
    screenshots: [previewUrl('multiplayer-mod-1.svg'), previewUrl('multiplayer-mod-2.svg')],
    fileName: 'Paradiddle_Studio_UE5_Mod_Kit.zip',
    fileUrl: getCourseStorageUrl('course/Paradiddle_Studio_UE5_Mod_Kit.zip'),
    fileSizeBytes: 3_633_095,
    authorUid: 'official',
    authorName: 'Paradiddle Studio',
    authorPhoto: '',
    downloads: 0,
    commentCount: 0,
    ratingAvg: 5.0,
    ratingCount: 1,
    createdAtMs: Date.UTC(2026, 11, 28),
    isOfficial: true,
    modKind: 'multiplayer',
    ue5KitUrl: getCourseStorageUrl('course/Paradiddle_Studio_UE5_Mod_Kit.zip'),
  },
  {
    id: 'official_layout_rock_studio',
    title: 'Layout Rock Estúdio 5 Peças (Ergonômico)',
    summary:
      'Posicionamento balanceado para Quest 2/3/3S com caixa central, 3 tons em arco natural, 2 crashes e ride.',
    description:
      'Layout oficial calibrado para alcance confortável sem bater os controles no visor. Posiciona bumbo, caixa, chimbal, 3 tons em arco ergonômico, 2 crashes e ride em altura natural para sessões longas de Rock, Pop e músicas geradas no Paradiddle Studio.',
    category: 'drum_layout',
    platforms: ['quest', 'pcvr'],
    modVersion: '1.0.0',
    installSubfolder: 'Studio_Rock_5pc',
    coverDataUrl: previewUrl('layout-rock-1.svg'),
    screenshots: [previewUrl('layout-rock-1.svg')],
    fileName: 'Studio_Rock_5pc.rlrr',
    fileUrl: '',
    fileSizeBytes: 2450,
    authorUid: 'official',
    authorName: 'Paradiddle Studio',
    authorPhoto: '',
    downloads: 0,
    commentCount: 0,
    ratingAvg: 4.9,
    ratingCount: 1,
    createdAtMs: Date.UTC(2026, 11, 25),
    isOfficial: true,
  },
  {
    id: 'official_layout_metal_pro',
    title: 'Layout Metal Pro (Compacto & Veloz)',
    summary:
      'Tons próximos, pratos inclinados para ataques rápidos e ride acessível para viradas em alta velocidade.',
    description:
      'Configuração voltada para Metal e Hard Rock: 3 tons compactos em curva fechada para reduzir deslocamento de braço em viradas de semicolcheia, Ride Bell elevado e crashes simétricos para galopes e breakdowns.',
    category: 'drum_layout',
    platforms: ['quest', 'pcvr'],
    modVersion: '1.0.0',
    installSubfolder: 'Studio_Metal_Pro',
    coverDataUrl: previewUrl('layout-metal-1.svg'),
    screenshots: [previewUrl('layout-metal-1.svg')],
    fileName: 'Studio_Metal_Pro.rlrr',
    fileUrl: '',
    fileSizeBytes: 2620,
    authorUid: 'official',
    authorName: 'Paradiddle Studio',
    authorPhoto: '',
    downloads: 0,
    commentCount: 0,
    ratingAvg: 4.9,
    ratingCount: 1,
    createdAtMs: Date.UTC(2026, 11, 24),
    isOfficial: true,
  },
  {
    id: 'official_layout_beginner_academy',
    title: 'Layout Academia Iniciante (Foco em Groove)',
    summary:
      'Peças ligeiramente ampliadas e bem espaçadas para evitar esbarrões durante as primeiras semanas.',
    description:
      'Desenhado especialmente para acompanhar as Semanas 1 a 4 do Curso Completo de Bateria VR: bumbo, caixa e chimbal 10% maiores e espaçados para acertar cada nota com conforto desde o primeiro dia no Meta Quest.',
    category: 'drum_layout',
    platforms: ['quest', 'pcvr'],
    modVersion: '1.0.0',
    installSubfolder: 'Studio_Academia_Iniciante',
    coverDataUrl: previewUrl('layout-beginner-1.svg'),
    screenshots: [previewUrl('layout-beginner-1.svg')],
    fileName: 'Studio_Academia_Iniciante.rlrr',
    fileUrl: '',
    fileSizeBytes: 2380,
    authorUid: 'official',
    authorName: 'Paradiddle Studio',
    authorPhoto: '',
    downloads: 0,
    commentCount: 0,
    ratingAvg: 5.0,
    ratingCount: 1,
    createdAtMs: Date.UTC(2026, 11, 23),
    isOfficial: true,
  },
];

/** Builds a valid Paradiddle DrumLayout JSON for official built-in layouts. */
export function buildOfficialLayoutJson(modId: string): string | null {
  const presets: Record<string, { scale: number; tomSpread: number; cymbalHeight: number }> = {
    official_layout_rock_studio: { scale: 1.0, tomSpread: 1.0, cymbalHeight: 132 },
    official_layout_metal_pro: { scale: 0.94, tomSpread: 0.84, cymbalHeight: 124 },
    official_layout_beginner_academy: { scale: 1.1, tomSpread: 1.12, cymbalHeight: 126 },
  };
  const cfg = presets[modId];
  if (!cfg) return null;
  const s = cfg.scale;
  const sp = cfg.tomSpread;
  const ch = cfg.cymbalHeight;
  return JSON.stringify(
    {
      version: 0.7,
      authoringTool: 'Paradiddle Studio Official Layouts',
      instruments: [
        { name: 'BP_HiHat_C_1', class: 'BP_HiHat_C', location: [17, -34 * sp, 94], rotation: [14, 18, 6], scale: [s, s, s] },
        { name: 'BP_Kick_C_1', class: 'BP_Kick_C', location: [-68, 58, 34], rotation: [-96, 2, 38], scale: [s, s, s] },
        { name: 'BP_Snare_C_1', class: 'BP_Snare_C', location: [17, -2, 69], rotation: [3, 14, 1], scale: [s, s, s] },
        { name: 'BP_Tom1_C_1', class: 'BP_Tom1_C', location: [40, -3 * sp, 95], rotation: [-36, 34, -50], scale: [s, s, s] },
        { name: 'BP_Tom2_C_2', class: 'BP_Tom2_C', location: [30, 32 * sp, 94], rotation: [14, 48, 46], scale: [s, s, s] },
        { name: 'BP_FloorTom_C_1', class: 'BP_FloorTom_C', location: [-2, 43 * sp, 62], rotation: [1, 26, 70], scale: [s, s, s] },
        { name: 'BP_Crash15_C_1', class: 'BP_Crash15_C', location: [27, -38 * sp, ch], rotation: [16, 36, -18], scale: [s, s, s] },
        { name: 'BP_Crash17_C_1', class: 'BP_Crash17_C', location: [26, 51 * sp, ch + 3], rotation: [-10, 40, 24], scale: [s, s, s] },
        { name: 'BP_Ride17_C_1', class: 'BP_Ride17_C', location: [-14, 60 * sp, 106], rotation: [-24, 18, 15], scale: [s, s, s] },
      ],
    },
    null,
    2,
  );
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
  };
}

/**
 * Loads all ready community mods PLUS merges live ratings/comments/downloads stats
 * from Firestore onto the 5 curated Official Mods!
 */
export async function listAllModsMerged(maxItems = 80): Promise<CommunityModMeta[]> {
  const q = query(collection(db, 'mods'), where('ready', '==', true), limit(maxItems));
  const snap = await getDocs(q);

  const officialIds = new Set(OFFICIAL_STUDIO_MODS.map((m) => m.id));
  const officialStats = new Map<string, Record<string, unknown>>();
  const community: CommunityModMeta[] = [];

  snap.forEach((docSnap) => {
    const data = docSnap.data() as Record<string, unknown>;
    if (officialIds.has(docSnap.id) || data.isOfficial === true) {
      officialStats.set(docSnap.id, data);
    } else {
      community.push(docToModMeta(docSnap.id, data));
    }
  });

  const mergedOfficial = OFFICIAL_STUDIO_MODS.map((base) => {
    const live = officialStats.get(base.id);
    if (!live) return base;
    return {
      ...base,
      downloads: Number(live.downloads ?? base.downloads),
      commentCount: Number(live.commentCount ?? base.commentCount),
      ratingAvg: Number(live.ratingCount ? live.ratingAvg : base.ratingAvg),
      ratingCount: Number(live.ratingCount ?? base.ratingCount),
    };
  });

  community.sort((a, b) => b.createdAtMs - a.createdAtMs);
  return [...mergedOfficial, ...community];
}

export async function getModById(modId: string): Promise<CommunityModMeta | null> {
  const officialBase = OFFICIAL_STUDIO_MODS.find((m) => m.id === modId);
  const snap = await getDoc(doc(db, 'mods', modId)).catch(() => null);
  if (officialBase) {
    if (snap && snap.exists()) {
      const live = snap.data() as Record<string, unknown>;
      return {
        ...officialBase,
        downloads: Number(live.downloads ?? officialBase.downloads),
        commentCount: Number(live.commentCount ?? officialBase.commentCount),
        ratingAvg: Number(live.ratingCount ? live.ratingAvg : officialBase.ratingAvg),
        ratingCount: Number(live.ratingCount ?? officialBase.ratingCount),
      };
    }
    return officialBase;
  }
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
  const builtInJson = buildOfficialLayoutJson(mod.id);
  if (builtInJson) {
    const blob = new Blob([builtInJson], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = mod.fileName || `${mod.installSubfolder}.rlrr`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    void recordModDownload(mod.id);
    return;
  }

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
