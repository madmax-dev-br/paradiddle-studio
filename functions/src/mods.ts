import { FieldValue, Firestore, Timestamp } from 'firebase-admin/firestore';
import { Storage } from 'firebase-admin/storage';
import { HttpsError } from 'firebase-functions/v2/https';
import { assertCleanCommunityText, moderateCoverImage } from './moderation';
import { enforceRateLimits, sha256Short, tryAcquireDedupLock } from './rateLimit';
import { validateCoverDataUrl, validateSongId } from './validation';

export const ALLOWED_MOD_CATEGORIES = new Set([
  'pak_env',
  'pak_drum',
  'pak_sticks',
  'drum_layout',
  'pdf_pack',
  'course_pack',
]);

export const ALLOWED_MOD_PLATFORMS = new Set(['quest', 'pcvr']);

export const OFFICIAL_MOD_IDS = new Set([
  'official_course_vr_bundle',
  'official_course_vr_bundle_en',
  'official_multiplayer_vr_mod',
  'official_layout_rock_studio',
  'official_layout_metal_pro',
  'official_layout_beginner_academy',
]);

const MAX_MODS_PER_USER = 30;
const MAX_MOD_SCREENSHOTS = 5;
const MAX_SCREENSHOT_DATA_URL_LEN = 180_000;
const MOD_PUBLISH_COOLDOWN_MS = 30 * 1000;
const MOD_PUBLISH_HOURLY_LIMIT = 5;
const MOD_PUBLISH_DAILY_LIMIT = 10;
const MOD_PUBLISH_IP_HOURLY_LIMIT = 10;
const MOD_UPLOAD_WINDOW_MS = 15 * 60 * 1000; // 15 min for up to 80 MB uploads
const MAX_MOD_FILE_BYTES = 80 * 1024 * 1024;
const ONE_MINUTE_MS = 60 * 1000;
const ONE_HOUR_MS = 60 * 60 * 1000;
const ONE_DAY_MS = 24 * 60 * 60 * 1000;
const DOWNLOAD_DEDUP_TTL_MS = 6 * 60 * 60 * 1000;

function stripControlChars(s: string): string {
  return s.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '');
}

function asCleanString(val: unknown, label: string, min: number, max: number): string {
  if (typeof val !== 'string') {
    if (min === 0 && (val === undefined || val === null)) return '';
    throw new HttpsError('invalid-argument', `Campo "${label}" inválido.`);
  }
  const clean = stripControlChars(val).trim();
  if (clean.length < min || clean.length > max) {
    throw new HttpsError('invalid-argument', `Campo "${label}" deve ter entre ${min} e ${max} caracteres.`);
  }
  return clean;
}

function sanitizeInstallSubfolder(raw: string, fallback: string): string {
  const cleaned = raw
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^A-Za-z0-9_-]+/g, '_')
    .replace(/^_+|_+$/g, '')
    .slice(0, 64);
  return cleaned || fallback;
}

export async function handlePublishMod(params: {
  db: Firestore;
  uid: string;
  ipHash: string;
  authorName: string;
  authorPhoto: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; modId: string; uploadTicketExpiresAtMs: number }> {
  const { db, uid, ipHash, authorName, authorPhoto, payload } = params;

  const title = asCleanString(payload.title, 'título do mod', 2, 80);
  const summary = asCleanString(payload.summary, 'resumo', 4, 160);
  const description = asCleanString(payload.description ?? '', 'descrição', 0, 800);
  const modVersion = asCleanString(payload.modVersion ?? '1.0.0', 'versão', 1, 24);
  const category = asCleanString(payload.category, 'categoria', 2, 32);

  if (!ALLOWED_MOD_CATEGORIES.has(category)) {
    throw new HttpsError('invalid-argument', 'Categoria de mod inválida.');
  }

  let platforms: string[] = ['quest', 'pcvr'];
  if (Array.isArray(payload.platforms) && payload.platforms.length > 0) {
    const picked = new Set<string>();
    for (const p of payload.platforms) {
      const s = typeof p === 'string' ? p.trim().toLowerCase() : '';
      if (ALLOWED_MOD_PLATFORMS.has(s)) picked.add(s);
    }
    if (picked.size === 0) {
      throw new HttpsError('invalid-argument', 'Selecione pelo menos uma plataforma (Quest ou PCVR).');
    }
    platforms = ['quest', 'pcvr'].filter((p) => picked.has(p));
  }

  const coverDataUrl = validateCoverDataUrl(payload.coverDataUrl);

  // Validate up to 5 compressed screenshots (WebP/JPEG/PNG)
  const screenshots: string[] = [];
  if (Array.isArray(payload.screenshots)) {
    for (const item of payload.screenshots.slice(0, MAX_MOD_SCREENSHOTS)) {
      if (typeof item !== 'string' || !item.trim()) continue;
      if (item.length > MAX_SCREENSHOT_DATA_URL_LEN) {
        throw new HttpsError(
          'invalid-argument',
          'Cada print do mod deve estar comprimido (máx. ~130 KB em WebP).',
        );
      }
      const validShot = validateCoverDataUrl(item);
      if (validShot) screenshots.push(validShot);
    }
  }

  // Content moderation BEFORE consuming rate-limit budget
  assertCleanCommunityText(title, 'título do mod');
  assertCleanCommunityText(summary, 'resumo do mod');
  if (description) assertCleanCommunityText(description, 'descrição do mod');
  if (coverDataUrl) await moderateCoverImage(coverDataUrl);
  for (const shot of screenshots) {
    await moderateCoverImage(shot);
  }

  // Per-account quota
  const countSnap = await db.collection('mods').where('authorUid', '==', uid).count().get();
  if (countSnap.data().count >= MAX_MODS_PER_USER) {
    throw new HttpsError(
      'resource-exhausted',
      `Limite de ${MAX_MODS_PER_USER} mods por conta atingido. Exclua um mod antigo antes de enviar outro.`,
    );
  }

  await enforceRateLimits(db, [
    {
      bucketId: `modpub_u_1h_${uid}`,
      maxRequests: MOD_PUBLISH_HOURLY_LIMIT,
      windowMs: ONE_HOUR_MS,
      cooldownMs: MOD_PUBLISH_COOLDOWN_MS,
      actionLabel: 'publicar mods',
    },
    {
      bucketId: `modpub_u_24h_${uid}`,
      maxRequests: MOD_PUBLISH_DAILY_LIMIT,
      windowMs: ONE_DAY_MS,
      actionLabel: 'publicar mods (máximo 10 por dia)',
    },
    {
      bucketId: `modpub_ip_1h_${ipHash}`,
      maxRequests: MOD_PUBLISH_IP_HOURLY_LIMIT,
      windowMs: ONE_HOUR_MS,
      actionLabel: 'publicar mods a partir desta rede',
    },
  ]);

  const modRef = db.collection('mods').doc();
  const now = FieldValue.serverTimestamp();
  const ticketExpiresAtMs = Date.now() + MOD_UPLOAD_WINDOW_MS;
  const installSubfolder = sanitizeInstallSubfolder(
    typeof payload.installSubfolder === 'string' && payload.installSubfolder.trim()
      ? payload.installSubfolder
      : title,
    `Mod_${modRef.id.slice(0, 8)}`,
  );

  await modRef.set({
    title,
    summary,
    description,
    category,
    platforms,
    modVersion,
    installSubfolder,
    coverDataUrl,
    screenshots,
    fileName: '',
    fileUrl: '',
    fileSizeBytes: 0,
    ready: false,
    authorUid: uid,
    authorName,
    authorPhoto,
    downloads: 0,
    commentCount: 0,
    ratingSum: 0,
    ratingCount: 0,
    ratingAvg: 0,
    modUploadUntil: Timestamp.fromMillis(ticketExpiresAtMs),
    createdAt: now,
    updatedAt: now,
  });

  return { ok: true, modId: modRef.id, uploadTicketExpiresAtMs: ticketExpiresAtMs };
}

export async function handleFinalizeModFile(params: {
  db: Firestore;
  storage: Storage;
  storageBucket: string;
  uid: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; modId: string; fileUrl: string; fileSizeBytes: number }> {
  const { db, storage, storageBucket, uid, payload } = params;
  const modId = validateSongId(payload.modId);
  const fileName = asCleanString(payload.fileName, 'arquivo', 3, 96);
  const downloadUrl = asCleanString(payload.downloadUrl, 'URL do arquivo', 20, 1200);

  if (!/^[A-Za-z0-9._-]{1,96}\.(pak|zip|json|rlrr|pdf)$/i.test(fileName)) {
    throw new HttpsError(
      'invalid-argument',
      'Formato inválido. Envie apenas .pak, .zip, .json, .rlrr ou .pdf.',
    );
  }

  const modRef = db.collection('mods').doc(modId);
  const modSnap = await modRef.get();
  if (!modSnap.exists) {
    throw new HttpsError('not-found', 'Mod não encontrado.');
  }
  const modData = modSnap.data() as Record<string, unknown>;
  if (modData.authorUid !== uid) {
    throw new HttpsError('permission-denied', 'Sem permissão para finalizar este mod.');
  }

  const bucket = storage.bucket(storageBucket);
  const objectPath = `mods/${modId}/${fileName}`;
  const fileRef = bucket.file(objectPath);
  const [exists] = await fileRef.exists();
  if (!exists) {
    throw new HttpsError('failed-precondition', 'Arquivo do mod não encontrado no Storage.');
  }

  const [meta] = await fileRef.getMetadata();
  const size = Number(meta.size || 0);
  if (size <= 0 || size > MAX_MOD_FILE_BYTES) {
    await fileRef.delete({ ignoreNotFound: true }).catch(() => {});
    throw new HttpsError('invalid-argument', 'Arquivo excede o limite de 80 MB.');
  }

  // Validate downloadUrl belongs strictly to our own Firebase Storage bucket and this exact object path
  const expectedPrefix = `https://firebasestorage.googleapis.com/v0/b/${storageBucket}/o/`;
  if (!downloadUrl.startsWith(expectedPrefix) || !decodeURIComponent(downloadUrl).includes(objectPath)) {
    throw new HttpsError('invalid-argument', 'URL do arquivo não pertence ao mod enviado.');
  }

  // Lightweight header magic check for .zip / .pdf / .json/.rlrr
  const lower = fileName.toLowerCase();
  const [headBuf] = await fileRef.download({ start: 0, end: Math.min(31, size - 1) });
  if (lower.endsWith('.zip')) {
    if (headBuf.length < 4 || headBuf[0] !== 0x50 || headBuf[1] !== 0x4b) {
      await fileRef.delete({ ignoreNotFound: true }).catch(() => {});
      throw new HttpsError('invalid-argument', 'Arquivo .zip inválido ou corrompido.');
    }
  } else if (lower.endsWith('.pdf')) {
    if (headBuf.subarray(0, 5).toString('ascii') !== '%PDF-') {
      await fileRef.delete({ ignoreNotFound: true }).catch(() => {});
      throw new HttpsError('invalid-argument', 'Arquivo .pdf inválido ou corrompido.');
    }
  } else if (lower.endsWith('.json') || lower.endsWith('.rlrr')) {
    const trimmed = headBuf.toString('utf8').replace(/^\uFEFF/, '').trimStart();
    if (!trimmed.startsWith('{') && !trimmed.startsWith('[')) {
      await fileRef.delete({ ignoreNotFound: true }).catch(() => {});
      throw new HttpsError('invalid-argument', 'Arquivo JSON / .rlrr inválido.');
    }
  }

  await modRef.update({
    fileName,
    fileUrl: downloadUrl,
    fileSizeBytes: size,
    ready: true,
    modUploadUntil: FieldValue.delete(),
    updatedAt: FieldValue.serverTimestamp(),
  });

  return { ok: true, modId, fileUrl: downloadUrl, fileSizeBytes: size };
}

export async function handleDeleteMod(params: {
  db: Firestore;
  storage: Storage;
  storageBucket: string;
  uid: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; modId: string }> {
  const { db, storage, storageBucket, uid, payload } = params;
  const modId = validateSongId(payload.modId);

  await enforceRateLimits(db, [
    {
      bucketId: `moddel_u_1h_${uid}`,
      maxRequests: 20,
      windowMs: ONE_HOUR_MS,
      actionLabel: 'excluir mods',
    },
  ]);

  const modRef = db.collection('mods').doc(modId);
  const snap = await modRef.get();
  if (!snap.exists) {
    throw new HttpsError('not-found', 'Mod não encontrado.');
  }
  const data = snap.data() as Record<string, unknown>;
  if (data.authorUid !== uid) {
    throw new HttpsError('permission-denied', 'Você só pode excluir mods publicados por você.');
  }

  await db.recursiveDelete(modRef);
  try {
    await storage.bucket(storageBucket).deleteFiles({ prefix: `mods/${modId}/`, force: true });
  } catch {
    // non-fatal
  }
  return { ok: true, modId };
}

export async function handleRecordModDownload(params: {
  db: Firestore;
  ipHash: string;
  payload: Record<string, unknown>;
}): Promise<{ counted: boolean; downloads: number }> {
  const { db, ipHash, payload } = params;
  const modId = validateSongId(payload.modId);

  await enforceRateLimits(db, [
    {
      bucketId: `moddl_ip_1m_${ipHash}`,
      maxRequests: 30,
      windowMs: ONE_MINUTE_MS,
      actionLabel: 'baixar mods',
    },
  ]);

  const modRef = db.collection('mods').doc(modId);
  const snap = await modRef.get();
  const isOfficial = OFFICIAL_MOD_IDS.has(modId);
  if (!snap.exists && !isOfficial) {
    throw new HttpsError('not-found', 'Mod não encontrado.');
  }
  const curDownloads = snap.exists ? Number(snap.data()?.downloads || 0) : 0;
  const dedupKey = `moddl_dedup_${sha256Short(`${ipHash}|${modId}`)}`;
  const acquired = await tryAcquireDedupLock(db, dedupKey, DOWNLOAD_DEDUP_TTL_MS);
  if (!acquired) {
    return { counted: false, downloads: curDownloads };
  }

  if (snap.exists) {
    await modRef.update({ downloads: FieldValue.increment(1) });
  } else {
    await modRef.set(
      {
        isOfficial: true,
        ready: true,
        downloads: 1,
        commentCount: 0,
        ratingSum: 0,
        ratingCount: 0,
        ratingAvg: 0,
        updatedAt: FieldValue.serverTimestamp(),
      },
      { merge: true },
    );
  }
  return { counted: true, downloads: curDownloads + 1 };
}

export async function handleRateMod(params: {
  db: Firestore;
  uid: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; ratingAvg: number; ratingCount: number; userRating: number }> {
  const { db, uid, payload } = params;
  const modId = validateSongId(payload.modId);
  const rating = Number(payload.rating);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) {
    throw new HttpsError('invalid-argument', 'A avaliação deve ser entre 1 e 5 estrelas.');
  }

  await enforceRateLimits(db, [
    {
      bucketId: `modrate_u_1h_${uid}`,
      maxRequests: 30,
      windowMs: ONE_HOUR_MS,
      cooldownMs: 2000,
      actionLabel: 'avaliar mods',
    },
  ]);

  const modRef = db.collection('mods').doc(modId);
  const ratingRef = modRef.collection('ratings').doc(uid);
  const isOfficial = OFFICIAL_MOD_IDS.has(modId);

  const result = await db.runTransaction(async (tx) => {
    const [modSnap, ratingSnap] = await Promise.all([tx.get(modRef), tx.get(ratingRef)]);
    if (!modSnap.exists && !isOfficial) {
      throw new HttpsError('not-found', 'Mod não encontrado.');
    }
    const data = (modSnap.exists ? modSnap.data() : {}) as Record<string, unknown>;
    let ratingSum = Number(data.ratingSum || 0);
    let ratingCount = Number(data.ratingCount || 0);

    if (ratingSnap.exists) {
      const prev = Number(ratingSnap.data()?.rating || 0);
      ratingSum = Math.max(0, ratingSum - prev) + rating;
    } else {
      ratingCount += 1;
      ratingSum += rating;
    }
    const ratingAvg = ratingCount > 0 ? Number((ratingSum / ratingCount).toFixed(2)) : 0;
    tx.set(ratingRef, { uid, rating, updatedAt: FieldValue.serverTimestamp() });
    if (modSnap.exists) {
      tx.update(modRef, { ratingSum, ratingCount, ratingAvg });
    } else {
      tx.set(
        modRef,
        {
          isOfficial: true,
          ready: true,
          downloads: 0,
          commentCount: 0,
          ratingSum,
          ratingCount,
          ratingAvg,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }
    return { ratingAvg, ratingCount, userRating: rating };
  });

  return { ok: true, ...result };
}

export async function handleAddModComment(params: {
  db: Firestore;
  uid: string;
  ipHash: string;
  authorName: string;
  authorPhoto: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; commentId: string; commentCount: number }> {
  const { db, uid, ipHash, authorName, authorPhoto, payload } = params;
  const modId = validateSongId(payload.modId);
  const text = asCleanString(payload.text, 'comentário', 2, 500);
  assertCleanCommunityText(text, 'comentário');

  await enforceRateLimits(db, [
    {
      bucketId: `modcmt_u_1h_${uid}`,
      maxRequests: 15,
      windowMs: ONE_HOUR_MS,
      cooldownMs: 10_000,
      actionLabel: 'comentar em mods',
    },
    {
      bucketId: `modcmt_ip_1h_${ipHash}`,
      maxRequests: 30,
      windowMs: ONE_HOUR_MS,
      actionLabel: 'comentar a partir desta rede',
    },
  ]);

  const modRef = db.collection('mods').doc(modId);
  const isOfficial = OFFICIAL_MOD_IDS.has(modId);
  const commentRef = modRef.collection('comments').doc();

  const commentCount = await db.runTransaction(async (tx) => {
    const modSnap = await tx.get(modRef);
    if (!modSnap.exists && !isOfficial) {
      throw new HttpsError('not-found', 'Mod não encontrado.');
    }
    const prevCount = modSnap.exists ? Number(modSnap.data()?.commentCount || 0) : 0;
    const nextCount = prevCount + 1;
    tx.set(commentRef, {
      uid,
      authorName,
      authorPhoto,
      text,
      createdAt: FieldValue.serverTimestamp(),
    });
    if (modSnap.exists) {
      tx.update(modRef, { commentCount: nextCount });
    } else {
      tx.set(
        modRef,
        {
          isOfficial: true,
          ready: true,
          downloads: 0,
          commentCount: nextCount,
          ratingSum: 0,
          ratingCount: 0,
          ratingAvg: 0,
          updatedAt: FieldValue.serverTimestamp(),
        },
        { merge: true },
      );
    }
    return nextCount;
  });

  return { ok: true, commentId: commentRef.id, commentCount };
}

export async function handleDeleteModComment(params: {
  db: Firestore;
  uid: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; commentCount: number }> {
  const { db, uid, payload } = params;
  const modId = validateSongId(payload.modId);
  const commentId = validateSongId(payload.commentId);

  const modRef = db.collection('mods').doc(modId);
  const commentRef = modRef.collection('comments').doc(commentId);

  const commentCount = await db.runTransaction(async (tx) => {
    const [modSnap, cSnap] = await Promise.all([tx.get(modRef), tx.get(commentRef)]);
    if (!cSnap.exists) {
      throw new HttpsError('not-found', 'Comentário não encontrado.');
    }
    const cData = cSnap.data() as Record<string, unknown>;
    const mData = (modSnap.exists ? modSnap.data() : {}) as Record<string, unknown>;
    if (cData.uid !== uid && mData.authorUid !== uid) {
      throw new HttpsError('permission-denied', 'Sem permissão para excluir este comentário.');
    }
    const prevCount = Number(mData.commentCount || 0);
    const nextCount = Math.max(0, prevCount - 1);
    tx.delete(commentRef);
    if (modSnap.exists) {
      tx.update(modRef, { commentCount: nextCount });
    }
    return nextCount;
  });

  return { ok: true, commentCount };
}
