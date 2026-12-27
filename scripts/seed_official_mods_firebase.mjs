#!/usr/bin/env node
/**
 * Seeds / updates the 6 Official Paradiddle Studio Mods directly into Cloud Firestore (`/mods/{modId}`)
 * so BOTH the Web App and the Native Rust Desktop App read 100% of mods from Firebase as a single source of truth!
 *
 * Preserves existing community engagement fields (`downloads`, `commentCount`, `ratingSum`, `ratingCount`, `ratingAvg`)
 * if a document already exists in Firestore.
 *
 * Usage:
 *   node scripts/seed_official_mods_firebase.mjs
 */

import { execSync } from 'node:child_process';

const PROJECT_ID = 'paradiddle-studio';
const STORAGE_BUCKET = 'paradiddle-studio.firebasestorage.app';

function storageUrl(objectPath) {
  return `https://firebasestorage.googleapis.com/v0/b/${STORAGE_BUCKET}/o/${encodeURIComponent(objectPath)}?alt=media`;
}

const UE5_KIT_URL = storageUrl('course/Paradiddle_Studio_UE5_Mod_Kit.zip');

const OFFICIAL_MODS = [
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
    coverDataUrl: storageUrl('mods/official_multiplayer_vr_mod/cover.jpg'),
    screenshots: [
      storageUrl('mods/official_multiplayer_vr_mod/cover.jpg'),
      storageUrl('mods/official_multiplayer_vr_mod/shot-2.jpg'),
    ],
    fileName: 'Paradiddle_Studio_UE5_Mod_Kit.zip',
    fileUrl: UE5_KIT_URL,
    fileSizeBytes: 3633095,
    authorUid: 'official',
    authorName: 'Paradiddle Studio',
    authorPhoto: '',
    isOfficial: true,
    ready: true,
    modKind: 'multiplayer',
    courseLang: '',
    ue5KitUrl: UE5_KIT_URL,
    createdAtIso: '2026-12-27T12:00:00.000Z',
  },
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
    coverDataUrl: storageUrl('mods/official_course_vr_bundle/cover.jpg'),
    screenshots: [
      storageUrl('mods/official_course_vr_bundle/cover.jpg'),
      storageUrl('mods/official_course_vr_bundle/shot-2.jpg'),
    ],
    fileName: 'Paradiddle_Studio_Curso_VR_8_Semanas.zip',
    fileUrl: storageUrl('course/Paradiddle_Studio_Curso_VR_8_Semanas.zip'),
    fileSizeBytes: 10517728,
    authorUid: 'official',
    authorName: 'Paradiddle Studio',
    authorPhoto: '',
    isOfficial: true,
    ready: true,
    modKind: 'course',
    courseLang: 'pt',
    ue5KitUrl: UE5_KIT_URL,
    createdAtIso: '2026-12-26T18:00:00.000Z',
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
    coverDataUrl: storageUrl('mods/official_course_vr_bundle_en/cover.jpg'),
    screenshots: [
      storageUrl('mods/official_course_vr_bundle_en/cover.jpg'),
      storageUrl('mods/official_course_vr_bundle_en/shot-2.jpg'),
    ],
    fileName: 'Paradiddle_Studio_VR_Drum_Course_8_Weeks_EN.zip',
    fileUrl: storageUrl('course/Paradiddle_Studio_VR_Drum_Course_8_Weeks_EN.zip'),
    fileSizeBytes: 8808354,
    authorUid: 'official',
    authorName: 'Paradiddle Studio',
    authorPhoto: '',
    isOfficial: true,
    ready: true,
    modKind: 'course',
    courseLang: 'en',
    ue5KitUrl: UE5_KIT_URL,
    createdAtIso: '2026-12-26T16:00:00.000Z',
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
    coverDataUrl: storageUrl('mods/official_layout_rock_studio/cover.jpg'),
    screenshots: [storageUrl('mods/official_layout_rock_studio/cover.jpg')],
    fileName: 'Studio_Rock_5pc.rlrr',
    fileUrl: storageUrl('mods/official_layout_rock_studio/Studio_Rock_5pc.rlrr'),
    fileSizeBytes: 1860,
    authorUid: 'official',
    authorName: 'Paradiddle Studio',
    authorPhoto: '',
    isOfficial: true,
    ready: true,
    modKind: '',
    courseLang: '',
    ue5KitUrl: '',
    createdAtIso: '2026-12-25T12:00:00.000Z',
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
    coverDataUrl: storageUrl('mods/official_layout_metal_pro/cover.jpg'),
    screenshots: [storageUrl('mods/official_layout_metal_pro/cover.jpg')],
    fileName: 'Studio_Metal_Pro.rlrr',
    fileUrl: storageUrl('mods/official_layout_metal_pro/Studio_Metal_Pro.rlrr'),
    fileSizeBytes: 1890,
    authorUid: 'official',
    authorName: 'Paradiddle Studio',
    authorPhoto: '',
    isOfficial: true,
    ready: true,
    modKind: '',
    courseLang: '',
    ue5KitUrl: '',
    createdAtIso: '2026-12-24T12:00:00.000Z',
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
    coverDataUrl: storageUrl('mods/official_layout_beginner_academy/cover.jpg'),
    screenshots: [storageUrl('mods/official_layout_beginner_academy/cover.jpg')],
    fileName: 'Studio_Academia_Iniciante.rlrr',
    fileUrl: storageUrl('mods/official_layout_beginner_academy/Studio_Academia_Iniciante.rlrr'),
    fileSizeBytes: 1875,
    authorUid: 'official',
    authorName: 'Paradiddle Studio',
    authorPhoto: '',
    isOfficial: true,
    ready: true,
    modKind: '',
    courseLang: '',
    ue5KitUrl: '',
    createdAtIso: '2026-12-23T12:00:00.000Z',
  },
];

function toFsValue(v) {
  if (v === null || v === undefined) return { nullValue: null };
  if (typeof v === 'boolean') return { booleanValue: v };
  if (typeof v === 'number') {
    return Number.isInteger(v) ? { integerValue: String(v) } : { doubleValue: v };
  }
  if (typeof v === 'string') return { stringValue: v };
  if (Array.isArray(v)) {
    return { arrayValue: { values: v.map(toFsValue) } };
  }
  return { stringValue: String(v) };
}

async function main() {
  const token = execSync('gcloud auth print-access-token', { encoding: 'utf8' }).trim();
  const baseUrl = `https://firestore.googleapis.com/v1/projects/${PROJECT_ID}/databases/(default)/documents/mods`;

  for (const mod of OFFICIAL_MODS) {
    const docUrl = `${baseUrl}/${encodeURIComponent(mod.id)}`;

    // Preserve existing community stats if the doc already exists (e.g. stars, comments, downloads)
    let existingFields = {};
    const getRes = await fetch(docUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (getRes.ok) {
      const existing = await getRes.json();
      existingFields = existing.fields || {};
    }

    const fields = {
      title: toFsValue(mod.title),
      summary: toFsValue(mod.summary),
      description: toFsValue(mod.description),
      category: toFsValue(mod.category),
      platforms: toFsValue(mod.platforms),
      modVersion: toFsValue(mod.modVersion),
      installSubfolder: toFsValue(mod.installSubfolder),
      coverDataUrl: toFsValue(mod.coverDataUrl),
      screenshots: toFsValue(mod.screenshots),
      fileName: toFsValue(mod.fileName),
      fileUrl: toFsValue(mod.fileUrl),
      fileSizeBytes: toFsValue(mod.fileSizeBytes),
      authorUid: toFsValue(mod.authorUid),
      authorName: toFsValue(mod.authorName),
      authorPhoto: toFsValue(mod.authorPhoto),
      isOfficial: toFsValue(true),
      ready: toFsValue(true),
      modKind: toFsValue(mod.modKind),
      courseLang: toFsValue(mod.courseLang),
      ue5KitUrl: toFsValue(mod.ue5KitUrl),
      downloads: existingFields.downloads ?? toFsValue(0),
      commentCount: existingFields.commentCount ?? toFsValue(0),
      ratingSum: existingFields.ratingSum ?? toFsValue(5),
      ratingCount: existingFields.ratingCount ?? toFsValue(1),
      ratingAvg: existingFields.ratingAvg ?? toFsValue(5.0),
      createdAt: existingFields.createdAt ?? { timestampValue: mod.createdAtIso },
      updatedAt: { timestampValue: new Date().toISOString() },
    };

    const patchRes = await fetch(docUrl, {
      method: 'PATCH',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ fields }),
    });
    if (!patchRes.ok) {
      const errText = await patchRes.text();
      throw new Error(`Failed to upsert ${mod.id}: HTTP ${patchRes.status} ${errText}`);
    }
    console.log(`✓ Synced Firestore /mods/${mod.id}`);
  }

  console.log(`\nDone! All ${OFFICIAL_MODS.length} official mods are now live in Firestore.`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
