import {
  collection,
  getDocs,
  limit,
  orderBy,
  query,
  Timestamp,
} from 'firebase/firestore';
import { httpsCallable } from 'firebase/functions';
import { getDownloadURL, ref as storageRef, uploadBytesResumable } from 'firebase/storage';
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
  fileName: string;
  fileUrl: string;
  fileSizeBytes: number;
  authorUid: string;
  authorName: string;
  authorPhoto: string;
  downloads: number;
  ratingAvg: number;
  ratingCount: number;
  createdAtMs: number;
  isOfficial?: boolean;
}

export const MOD_CATEGORY_META: Record<
  ModCategory,
  { label: string; shortLabel: string; targetFolder: string; badgeClass: string; acceptHint: string }
> = {
  pak_env: {
    label: 'Ambientes 3D (.pak)',
    shortLabel: 'Ambiente 3D',
    targetFolder: 'Mods/',
    badgeClass: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    acceptHint: '.pak ou .zip com .pak',
  },
  pak_drum: {
    label: 'Baterias & Peças (.pak)',
    shortLabel: 'Bateria Custom',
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
  'pak_env',
  'pak_drum',
  'pak_sticks',
  'drum_layout',
  'pdf_pack',
  'course_pack',
];

export const MAX_MOD_UPLOAD_BYTES = 80 * 1024 * 1024; // 80 MB

const STORAGE_COURSE_BASE =
  'https://firebasestorage.googleapis.com/v0/b/paradiddle-studio.firebasestorage.app/o/';

export function getCourseStorageUrl(path: string): string {
  return `${STORAGE_COURSE_BASE}${encodeURIComponent(path)}?alt=media`;
}

/**
 * Curated official Paradiddle Studio layouts & packs installable immediately on Quest 2/3/3S & PCVR.
 */
export const OFFICIAL_STUDIO_MODS: CommunityModMeta[] = [
  {
    id: 'official_course_vr_bundle',
    title: 'Curso Completo de Bateria VR (8 Semanas)',
    summary: '24 aulas progressivas do 0 ao Expert com voz do instrutor (ElevenLabs), trilhas .rlrr e partituras PDF.',
    description:
      'Instala as aulas interativas da Academia Paradiddle Studio direto em Songs/ (com narração PT-BR sincronizada no áudio) e o guia de leitura de partitura na estante virtual PDFs/ do Paradiddle VR.',
    category: 'course_pack',
    platforms: ['quest', 'pcvr'],
    modVersion: '1.0.0',
    installSubfolder: 'Paradiddle_Studio_Curso_8_Semanas',
    coverDataUrl: '',
    fileName: 'Paradiddle_Studio_Curso_VR_8_Semanas.zip',
    fileUrl: getCourseStorageUrl('course/Paradiddle_Studio_Curso_VR_8_Semanas.zip'),
    fileSizeBytes: 10_517_728,
    authorUid: 'official',
    authorName: 'Paradiddle Studio',
    authorPhoto: '',
    downloads: 0,
    ratingAvg: 5.0,
    ratingCount: 1,
    createdAtMs: Date.UTC(2026, 11, 26),
    isOfficial: true,
  },
  {
    id: 'official_layout_rock_studio',
    title: 'Layout Rock Estúdio 5 Peças (Ergonômico)',
    summary: 'Posicionamento balanceado para Quest 2/3/3S com caixa central, 3 tons em arco natural, 2 crashes e ride.',
    description:
      'Layout oficial calibrado para alcance confortável sem bater controles no visor. Ideal para rock, pop e músicas geradas no Paradiddle Studio.',
    category: 'drum_layout',
    platforms: ['quest', 'pcvr'],
    modVersion: '1.0.0',
    installSubfolder: 'Studio_Rock_5pc',
    coverDataUrl: '',
    fileName: 'Studio_Rock_5pc.rlrr',
    fileUrl: '',
    fileSizeBytes: 2450,
    authorUid: 'official',
    authorName: 'Paradiddle Studio',
    authorPhoto: '',
    downloads: 0,
    ratingAvg: 4.9,
    ratingCount: 1,
    createdAtMs: Date.UTC(2026, 11, 25),
    isOfficial: true,
  },
  {
    id: 'official_layout_metal_pro',
    title: 'Layout Metal Pro (Compacto & Veloz)',
    summary: 'Tons próximos, pratos inclinados para ataques rápidos e ride acessível para viradas em alta velocidade.',
    description:
      'Configuração voltada para metal e rock pesado: ângulos otimizados para reduzir deslocamento de braço em viradas de semicolcheia.',
    category: 'drum_layout',
    platforms: ['quest', 'pcvr'],
    modVersion: '1.0.0',
    installSubfolder: 'Studio_Metal_Pro',
    coverDataUrl: '',
    fileName: 'Studio_Metal_Pro.rlrr',
    fileUrl: '',
    fileSizeBytes: 2620,
    authorUid: 'official',
    authorName: 'Paradiddle Studio',
    authorPhoto: '',
    downloads: 0,
    ratingAvg: 4.9,
    ratingCount: 1,
    createdAtMs: Date.UTC(2026, 11, 24),
    isOfficial: true,
  },
  {
    id: 'official_layout_beginner_academy',
    title: 'Layout Academia Iniciante (Foco em Groove)',
    summary: 'Peças ligeiramente ampliadas e bem espaçadas para evitar esbarrões durante as primeiras semanas.',
    description:
      'Desenhado para acompanhar a Semana 1 a 4 da Academia Paradiddle Studio: bumbo, caixa, chimbal, 3 tons e pratos fáceis de acertar no VR.',
    category: 'drum_layout',
    platforms: ['quest', 'pcvr'],
    modVersion: '1.0.0',
    installSubfolder: 'Studio_Academia_Iniciante',
    coverDataUrl: '',
    fileName: 'Studio_Academia_Iniciante.rlrr',
    fileUrl: '',
    fileSizeBytes: 2380,
    authorUid: 'official',
    authorName: 'Paradiddle Studio',
    authorPhoto: '',
    downloads: 0,
    ratingAvg: 5.0,
    ratingCount: 1,
    createdAtMs: Date.UTC(2026, 11, 23),
    isOfficial: true,
  },
];

/** Builds a valid Paradiddle DrumLayout JSON for official built-in layouts. */
export function buildOfficialLayoutJson(modId: string): string {
  const scale = modId === 'official_layout_beginner_academy' ? 1.12 : modId === 'official_layout_metal_pro' ? 0.94 : 1.0;
  const spread = modId === 'official_layout_beginner_academy' ? 1.12 : modId === 'official_layout_metal_pro' ? 0.90 : 1.0;

  const layout = {
    version: 0.7,
    name:
      OFFICIAL_STUDIO_MODS.find((m) => m.id === modId)?.title || 'Paradiddle Studio Kit',
    creator: 'Paradiddle Studio',
    instruments: [
      { class: 'BP_Kick_C', location: [0, 58 * spread, 24], rotation: [0, 0, 0], scale },
      { class: 'BP_Snare_C', location: [-16 * spread, 34 * spread, 74], rotation: [8, 0, 0], scale },
      { class: 'BP_HiHat_C', location: [-46 * spread, 34 * spread, 98], rotation: [4, 0, 0], scale },
      { class: 'BP_Tom1_C', location: [-18 * spread, 62 * spread, 102], rotation: [26, 0, 0], scale },
      { class: 'BP_Tom2_C', location: [16 * spread, 62 * spread, 100], rotation: [26, 0, 0], scale },
      { class: 'BP_FloorTom_C', location: [44 * spread, 34 * spread, 72], rotation: [8, 0, 0], scale },
      { class: 'BP_Crash15_C', location: [-42 * spread, 68 * spread, 126], rotation: [18, 0, 0], scale },
      { class: 'BP_Crash17_C', location: [42 * spread, 68 * spread, 128], rotation: [18, 0, 0], scale },
      { class: 'BP_Ride20_C', location: [56 * spread, 50 * spread, 106], rotation: [20, 0, 0], scale },
    ],
  };
  return JSON.stringify(layout, null, 2);
}

// ---- Cloud Functions v2 Callables ----

const publishModFn = httpsCallable<
  Record<string, unknown>,
  { ok: boolean; modId: string; uploadTicketExpiresAtMs: number }
>(functions, 'publishMod');

const finalizeModFileFn = httpsCallable<
  { modId: string; fileName: string; downloadUrl: string },
  { ok: boolean; modId: string; fileUrl: string; fileSizeBytes: number }
>(functions, 'finalizeModFile');

const deleteModFn = httpsCallable<{ modId: string }, { ok: boolean; modId: string }>(
  functions,
  'deleteMod',
);

const recordModDownloadFn = httpsCallable<
  { modId: string },
  { counted: boolean; downloads: number }
>(functions, 'recordModDownload');

const rateModFn = httpsCallable<
  { modId: string; rating: number },
  { ok: boolean; ratingAvg: number; ratingCount: number; userRating: number }
>(functions, 'rateMod');

export async function listCommunityMods(): Promise<CommunityModMeta[]> {
  const q = query(collection(db, 'mods'), orderBy('createdAt', 'desc'), limit(80));
  const snap = await getDocs(q);
  const out: CommunityModMeta[] = [];

  snap.forEach((docSnap) => {
    const d = docSnap.data() as Record<string, unknown>;
    if (d.ready === false || !d.fileUrl) return;
    const rawCat = String(d.category || 'pak_env') as ModCategory;
    const category: ModCategory = rawCat in MOD_CATEGORY_META ? rawCat : 'pak_env';
    const rawPlats = Array.isArray(d.platforms) ? d.platforms : ['quest', 'pcvr'];
    const platforms = rawPlats
      .map((p) => String(p).toLowerCase())
      .filter((p): p is ModPlatform => p === 'quest' || p === 'pcvr');

    out.push({
      id: docSnap.id,
      title: String(d.title || 'Mod sem título'),
      summary: String(d.summary || ''),
      description: String(d.description || ''),
      category,
      platforms: platforms.length > 0 ? platforms : ['quest', 'pcvr'],
      modVersion: String(d.modVersion || '1.0.0'),
      installSubfolder: String(d.installSubfolder || docSnap.id),
      coverDataUrl: String(d.coverDataUrl || ''),
      fileName: String(d.fileName || 'mod.zip'),
      fileUrl: String(d.fileUrl || ''),
      fileSizeBytes: Number(d.fileSizeBytes || 0),
      authorUid: String(d.authorUid || ''),
      authorName: String(d.authorName || 'Criador'),
      authorPhoto: String(d.authorPhoto || ''),
      downloads: Number(d.downloads || 0),
      ratingAvg: Number(d.ratingAvg || 0),
      ratingCount: Number(d.ratingCount || 0),
      createdAtMs: d.createdAt instanceof Timestamp ? d.createdAt.toMillis() : Date.now(),
    });
  });

  return out;
}

export interface PublishModInput {
  title: string;
  summary: string;
  description: string;
  category: ModCategory;
  platforms: ModPlatform[];
  modVersion: string;
  installSubfolder: string;
  coverDataUrl: string;
  file: File;
}

function sanitizeModStorageFileName(rawName: string): string {
  const extMatch = /\.(pak|zip|json|rlrr|pdf)$/i.exec(rawName.trim());
  const ext = extMatch ? extMatch[1].toLowerCase() : 'zip';
  const stem = rawName
    .replace(/\.[^.]+$/, '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9._-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 72);
  return `${stem || 'mod'}.${ext}`;
}

export async function publishCommunityMod(
  input: PublishModInput,
  onProgress?: (pct: number, label: string) => void,
): Promise<string> {
  onProgress?.(8, 'Validando dados e capa (SafeSearch IA)...');
  const createRes = await publishModFn({
    title: input.title,
    summary: input.summary,
    description: input.description,
    category: input.category,
    platforms: input.platforms,
    modVersion: input.modVersion,
    installSubfolder: input.installSubfolder,
    coverDataUrl: input.coverDataUrl,
  });

  const modId = createRes.data.modId;
  const safeFileName = sanitizeModStorageFileName(input.file.name);
  const objectRef = storageRef(storage, `mods/${modId}/${safeFileName}`);

  onProgress?.(20, `Enviando ${safeFileName}...`);
  const downloadUrl = await new Promise<string>((resolve, reject) => {
    const task = uploadBytesResumable(objectRef, input.file, {
      contentType: input.file.type || 'application/octet-stream',
    });
    task.on(
      'state_changed',
      (snap) => {
        const frac = snap.totalBytes > 0 ? snap.bytesTransferred / snap.totalBytes : 0;
        const pct = Math.round(20 + frac * 70);
        onProgress?.(pct, `Enviando ${safeFileName} (${Math.round(frac * 100)}%)...`);
      },
      (err) => reject(err),
      async () => {
        try {
          resolve(await getDownloadURL(task.snapshot.ref));
        } catch (err) {
          reject(err);
        }
      },
    );
  });

  onProgress?.(94, 'Verificando integridade do arquivo no servidor...');
  await finalizeModFileFn({ modId, fileName: safeFileName, downloadUrl });
  onProgress?.(100, 'Mod publicado com sucesso!');
  return modId;
}

export async function deleteCommunityMod(modId: string): Promise<void> {
  await deleteModFn({ modId });
}

export async function rateCommunityMod(
  modId: string,
  rating: number,
): Promise<{ ratingAvg: number; ratingCount: number; userRating: number }> {
  const res = await rateModFn({ modId, rating });
  return res.data;
}

export async function recordCommunityModDownload(
  modId: string,
): Promise<{ counted: boolean; downloads: number } | null> {
  try {
    const res = await recordModDownloadFn({ modId });
    return res.data;
  } catch {
    return null;
  }
}

export function triggerModBrowserDownload(mod: CommunityModMeta): void {
  if (mod.isOfficial && mod.category === 'drum_layout') {
    const json = buildOfficialLayoutJson(mod.id);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = mod.fileName || `${mod.installSubfolder}.rlrr`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    return;
  }

  if (!mod.fileUrl) return;
  const a = document.createElement('a');
  a.href = mod.fileUrl;
  a.download = mod.fileName || `${mod.installSubfolder}.zip`;
  a.target = '_blank';
  a.rel = 'noreferrer';
  document.body.appendChild(a);
  a.click();
  a.remove();

  if (!mod.isOfficial) {
    void recordCommunityModDownload(mod.id);
  }
}
