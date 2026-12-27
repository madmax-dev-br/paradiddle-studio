import React, { useEffect, useState } from 'react';
import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Cpu,
  Download,
  ExternalLink,
  FolderOpen,
  GraduationCap,
  Image as ImageIcon,
  Loader2,
  Maximize2,
  MessageSquare,
  Package,
  Send,
  Star,
  Swords,
  Trash2,
  Usb,
  X,
} from 'lucide-react';
import { User } from '../firebase/config';
import {
  addModComment,
  CommunityModMeta,
  deleteCommunityMod,
  deleteModComment,
  getModById,
  getUserModRating,
  listModComments,
  MOD_CATEGORY_META,
  ModComment,
  rateCommunityMod,
  triggerModBrowserDownload,
} from '../firebase/modsService';
import { formatBytesCompact } from '../utils/localMediaStore';
import { ProjectData } from '../types/paradiddle';
import { AcademyView } from './AcademyView';
import { MultiplayerModStudio } from './MultiplayerModStudio';

interface ModPageViewProps {
  modId: string;
  initialMeta?: CommunityModMeta | null;
  initialOpenCourse?: boolean;
  initialOpenMultiplayer?: boolean;
  initialRoomCode?: string | null;
  user: User | null;
  onBack: () => void;
  onRequireAuth: (reason?: string) => void;
  onInstallModInQuestApp: (mod: CommunityModMeta) => void;
  onSyncRoomToQuestApp?: (roomCode: string, roomName: string) => void;
  onMultiplayerRoomCodeChange?: (code: string | null) => void;
  onOpenLessonInStudio?: (project: ProjectData) => void;
  onModMutated?: (patch: Partial<CommunityModMeta> & { id: string }) => void;
  onModDeleted?: (modId: string) => void;
}

function formatDatePt(ms: number): string {
  try {
    return new Intl.DateTimeFormat('pt-BR', {
      day: '2-digit',
      month: 'short',
      year: 'numeric',
    }).format(new Date(ms));
  } catch {
    return '';
  }
}

export const ModPageView: React.FC<ModPageViewProps> = ({
  modId,
  initialMeta,
  initialOpenCourse = false,
  initialOpenMultiplayer = false,
  initialRoomCode = null,
  user,
  onBack,
  onRequireAuth,
  onInstallModInQuestApp,
  onSyncRoomToQuestApp,
  onMultiplayerRoomCodeChange,
  onOpenLessonInStudio,
  onModMutated,
  onModDeleted,
}) => {
  const [mod, setMod] = useState<CommunityModMeta | null>(initialMeta ?? null);
  const [loading, setLoading] = useState(!initialMeta);
  const [comments, setComments] = useState<ModComment[]>([]);
  const [loadingComments, setLoadingComments] = useState(true);
  const [userRating, setUserRating] = useState(0);
  const [hoverRating, setHoverRating] = useState(0);
  const [ratingBusy, setRatingBusy] = useState(false);

  const [commentText, setCommentText] = useState('');
  const [commentBusy, setCommentBusy] = useState(false);
  const [commentError, setCommentError] = useState<string | null>(null);
  const [deletingCommentId, setDeletingCommentId] = useState<string | null>(null);
  const [deletingMod, setDeletingMod] = useState(false);
  const [confirmDeleteMod, setConfirmDeleteMod] = useState(false);

  const [activeShotIdx, setActiveShotIdx] = useState(0);
  const [lightboxOpen, setLightboxOpen] = useState(false);
  const [showInteractiveCourse, setShowInteractiveCourse] = useState(initialOpenCourse);
  const [showMultiplayerStudio, setShowMultiplayerStudio] = useState(
    initialOpenMultiplayer || Boolean(initialRoomCode),
  );

  useEffect(() => {
    let active = true;
    setLoading(!initialMeta);
    setActiveShotIdx(0);
    setShowInteractiveCourse(initialOpenCourse);
    setShowMultiplayerStudio(initialOpenMultiplayer || Boolean(initialRoomCode));

    void getModById(modId).then((loaded) => {
      if (!active) return;
      setMod(loaded);
      setLoading(false);
    });

    setLoadingComments(true);
    void listModComments(modId).then((items) => {
      if (!active) return;
      setComments(items);
      setLoadingComments(false);
    });

    if (user) {
      void getUserModRating(modId, user.uid).then((r) => {
        if (active) setUserRating(r);
      });
    } else {
      setUserRating(0);
    }

    return () => {
      active = false;
    };
  }, [modId, initialMeta, initialOpenCourse, initialOpenMultiplayer, initialRoomCode, user]);

  if (loading) {
    return (
      <div className="flex-1 flex items-center justify-center bg-[#09090b] text-zinc-400 text-xs gap-2">
        <Loader2 className="w-4 h-4 animate-spin" />
        <span>Carregando detalhes do mod...</span>
      </div>
    );
  }

  if (!mod) {
    return (
      <div className="flex-1 flex flex-col items-center justify-center bg-[#09090b] text-zinc-400 gap-3 p-6">
        <Package className="w-10 h-10 text-zinc-600" />
        <p className="text-sm font-medium text-zinc-200">Mod não encontrado.</p>
        <button
          type="button"
          onClick={onBack}
          className="px-4 py-2 rounded-lg bg-[#18181c] border border-white/10 text-xs text-zinc-200 hover:bg-[#222228]"
        >
          Voltar para Mods
        </button>
      </div>
    );
  }

  const isCourseMod = mod.category === 'course_pack' || mod.modKind === 'course';
  const isMultiplayerMod =
    mod.modKind === 'multiplayer' || mod.id === 'official_multiplayer_vr_mod';

  // Full interactive Course Mode inside the Mod Page (no separate sidebar tab!)
  if (isCourseMod && showInteractiveCourse) {
    return (
      <AcademyView
        user={user}
        initialLang={mod.courseLang === 'en' ? 'en' : 'pt'}
        embeddedInMod
        onBackToMod={() => setShowInteractiveCourse(false)}
        onRequireAuth={onRequireAuth}
        onInstallCourseVrMod={(lang) => {
          const target =
            lang === 'en' && mod.courseLang !== 'en'
              ? {
                  ...mod,
                  id: 'official_course_vr_bundle_en',
                  title: 'Complete VR Drum Course — 8 Weeks (English)',
                }
              : lang === 'pt' && mod.courseLang === 'en'
                ? {
                    ...mod,
                    id: 'official_course_vr_bundle',
                    title: 'Curso Completo de Bateria VR — 8 Semanas (Português)',
                  }
                : mod;
          onInstallModInQuestApp(target);
        }}
        onOpenLessonInStudio={onOpenLessonInStudio}
      />
    );
  }

  // Full Customizable VR Multiplayer Mod Configurator & Live Rooms inside the Mod Page!
  if (isMultiplayerMod && showMultiplayerStudio) {
    return (
      <MultiplayerModStudio
        user={user}
        initialRoomCode={initialRoomCode}
        onBackToMod={() => setShowMultiplayerStudio(false)}
        onSyncRoomToQuestApp={(code, name) => onSyncRoomToQuestApp?.(code, name)}
        onRoomCodeChange={onMultiplayerRoomCodeChange}
      />
    );
  }

  const catMeta = MOD_CATEGORY_META[mod.category];
  const gallery =
    mod.screenshots && mod.screenshots.length > 0
      ? mod.screenshots
      : mod.coverDataUrl
        ? [mod.coverDataUrl]
        : [];
  const safeIdx = Math.min(activeShotIdx, Math.max(0, gallery.length - 1));
  const isOwner = Boolean(user && !mod.isOfficial && mod.authorUid === user.uid);

  const handleRate = async (stars: number) => {
    if (!user) {
      onRequireAuth('Entre na sua conta para avaliar este mod com estrelas.');
      return;
    }
    setRatingBusy(true);
    try {
      const res = await rateCommunityMod(mod.id, stars);
      setUserRating(res.userRating);
      setMod((prev) =>
        prev ? { ...prev, ratingAvg: res.ratingAvg, ratingCount: res.ratingCount } : prev,
      );
      onModMutated?.({
        id: mod.id,
        ratingAvg: res.ratingAvg,
        ratingCount: res.ratingCount,
      });
    } catch {
      // ignore transient
    } finally {
      setRatingBusy(false);
    }
  };

  const handleAddComment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth('Entre na sua conta para comentar neste mod.');
      return;
    }
    const clean = commentText.trim();
    if (clean.length < 2) return;
    setCommentBusy(true);
    setCommentError(null);
    try {
      const res = await addModComment(mod.id, clean);
      const created: ModComment = {
        id: res.commentId,
        uid: user.uid,
        authorName: user.displayName || user.email?.split('@')[0] || 'Usuário',
        authorPhoto: user.photoURL || '',
        text: clean,
        createdAtMs: Date.now(),
      };
      setComments((prev) => [created, ...prev]);
      setCommentText('');
      setMod((prev) => (prev ? { ...prev, commentCount: res.commentCount } : prev));
      onModMutated?.({ id: mod.id, commentCount: res.commentCount });
    } catch (err) {
      setCommentError(err instanceof Error ? err.message : 'Erro ao enviar comentário.');
    } finally {
      setCommentBusy(false);
    }
  };

  const handleDeleteComment = async (commentId: string) => {
    setDeletingCommentId(commentId);
    try {
      const res = await deleteModComment(mod.id, commentId);
      setComments((prev) => prev.filter((c) => c.id !== commentId));
      setMod((prev) => (prev ? { ...prev, commentCount: res.commentCount } : prev));
      onModMutated?.({ id: mod.id, commentCount: res.commentCount });
    } catch {
      // ignore
    } finally {
      setDeletingCommentId(null);
    }
  };

  const handleDeleteMod = async () => {
    setDeletingMod(true);
    try {
      await deleteCommunityMod(mod.id);
      onModDeleted?.(mod.id);
      onBack();
    } catch {
      setDeletingMod(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#09090b]">
      <div className="max-w-5xl mx-auto px-5 py-6 space-y-6">
        {/* Top Back Navigation */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-zinc-100 transition cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Voltar para catálogo de Mods</span>
          </button>

          {isOwner && (
            <div className="flex items-center gap-2">
              {confirmDeleteMod ? (
                <>
                  <button
                    type="button"
                    onClick={() => setConfirmDeleteMod(false)}
                    className="px-2.5 py-1 rounded-md bg-[#18181c] border border-white/10 text-[11px] text-zinc-300"
                  >
                    Cancelar
                  </button>
                  <button
                    type="button"
                    disabled={deletingMod}
                    onClick={() => void handleDeleteMod()}
                    className="px-3 py-1 rounded-md bg-rose-600 hover:bg-rose-500 text-white text-[11px] font-semibold"
                  >
                    {deletingMod ? 'Excluindo...' : 'Confirmar exclusão'}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => setConfirmDeleteMod(true)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-[#18181c] hover:bg-rose-500/20 border border-white/[0.08] text-[11px] text-zinc-400 hover:text-rose-300 transition"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Excluir mod</span>
                </button>
              )}
            </div>
          )}
        </div>

        {/* Hero Summary & Install Actions */}
        <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-start justify-between gap-4">
            <div className="space-y-2 min-w-0">
              <div className="flex flex-wrap items-center gap-1.5">
                {mod.isOfficial && (
                  <span className="px-2 py-0.5 rounded bg-[#ff4d2e]/15 border border-[#ff4d2e]/35 text-[10px] font-mono font-semibold text-[#ff7860]">
                    OFICIAL
                  </span>
                )}
                <span className={`px-2 py-0.5 rounded border text-[10px] font-medium ${catMeta.badgeClass}`}>
                  {isMultiplayerMod ? 'Multiplayer VR (.pak · UE 5.4)' : catMeta.label}
                </span>
                {mod.courseLang && (
                  <span className="px-2 py-0.5 rounded bg-zinc-800 border border-white/10 text-[10px] font-mono text-zinc-200">
                    {mod.courseLang === 'en' ? '🇺🇸 English Audio (ElevenLabs)' : '🇧🇷 Áudio PT-BR (ElevenLabs)'}
                  </span>
                )}
                <span className="px-2 py-0.5 rounded bg-zinc-900 border border-white/[0.07] text-[10px] font-mono text-zinc-400">
                  v{mod.modVersion}
                </span>
                {mod.fileSizeBytes > 0 && (
                  <span className="px-2 py-0.5 rounded bg-zinc-900 border border-white/[0.07] text-[10px] font-mono text-zinc-400">
                    {formatBytesCompact(mod.fileSizeBytes)}
                  </span>
                )}
              </div>

              <h1 className="text-2xl font-bold tracking-tight text-zinc-100">{mod.title}</h1>
              <p className="text-xs text-zinc-400 leading-relaxed max-w-2xl">{mod.summary}</p>

              <div className="flex flex-wrap items-center gap-3 pt-1 text-[11px] text-zinc-400">
                <div className="flex items-center gap-1.5">
                  {mod.authorPhoto ? (
                    <img
                      src={mod.authorPhoto}
                      alt=""
                      className="w-4 h-4 rounded-full object-cover border border-white/15"
                    />
                  ) : (
                    <span className="w-4 h-4 rounded-full bg-zinc-800 border border-white/15 flex items-center justify-center text-[9px] text-zinc-200 font-semibold">
                      {mod.authorName.slice(0, 1).toUpperCase()}
                    </span>
                  )}
                  <span className="text-zinc-200 font-medium">{mod.authorName}</span>
                </div>
                <span className="text-zinc-600">·</span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <Star className="w-3.5 h-3.5 text-amber-400 fill-amber-400" />
                  <b className="text-zinc-100">
                    {mod.ratingCount > 0 ? mod.ratingAvg.toFixed(1) : '—'}
                  </b>
                  <span className="text-zinc-500">({mod.ratingCount})</span>
                </span>
                <span className="text-zinc-600">·</span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <MessageSquare className="w-3.5 h-3.5 text-zinc-500" />
                  <span>{mod.commentCount}</span>
                </span>
                <span className="text-zinc-600">·</span>
                <span className="inline-flex items-center gap-1 font-mono">
                  <Download className="w-3.5 h-3.5 text-zinc-500" />
                  <span>{mod.downloads}</span>
                </span>
              </div>
            </div>

            {/* Primary Install & Launch Buttons */}
            <div className="flex flex-col sm:flex-row lg:flex-col gap-2 shrink-0 lg:min-w-[255px]">
              {isCourseMod && (
                <button
                  type="button"
                  onClick={() => setShowInteractiveCourse(true)}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold transition cursor-pointer"
                >
                  <GraduationCap className="w-4 h-4" />
                  <span>
                    {mod.courseLang === 'en'
                      ? 'Open Interactive Course (EN / PT)'
                      : 'Abrir Curso Interativo (PT / EN)'}
                  </span>
                </button>
              )}
              {isMultiplayerMod && (
                <button
                  type="button"
                  onClick={() => setShowMultiplayerStudio(true)}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold transition cursor-pointer"
                >
                  <Swords className="w-4 h-4" />
                  <span>Configurar Partida &amp; Regras Multiplayer</span>
                </button>
              )}
              {isMultiplayerMod ? (
                <button
                  type="button"
                  onClick={() => {
                    void triggerModBrowserDownload(mod);
                    setMod((prev) => (prev ? { ...prev, downloads: prev.downloads + 1 } : prev));
                  }}
                  className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#ff4d2e] hover:bg-[#ff5e42] text-white text-xs font-semibold transition cursor-pointer"
                >
                  <Cpu className="w-4 h-4" />
                  <span>Baixar Kit UE 5.4 (.pak Builder)</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    onClick={() => onInstallModInQuestApp(mod)}
                    className="flex items-center justify-center gap-2 px-4 py-2.5 rounded-lg bg-[#ff4d2e] hover:bg-[#ff5e42] text-white text-xs font-semibold transition cursor-pointer"
                  >
                    <Usb className="w-4 h-4" />
                    <span>Instalar no Quest 2 / 3 (App)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      void triggerModBrowserDownload(mod);
                      setMod((prev) => (prev ? { ...prev, downloads: prev.downloads + 1 } : prev));
                    }}
                    className="flex items-center justify-center gap-2 px-4 py-2 rounded-lg bg-[#18181c] hover:bg-[#222228] border border-white/[0.1] text-zinc-200 text-xs font-medium transition cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Baixar arquivo ({mod.fileName.split('.').pop()?.toUpperCase() || 'ZIP'})</span>
                  </button>
                </>
              )}
              {isCourseMod && mod.ue5KitUrl && (
                <a
                  href={mod.ue5KitUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg bg-[#0d0d10] hover:bg-[#18181c] border border-white/[0.08] text-zinc-400 hover:text-zinc-100 text-[11px] font-medium transition"
                >
                  <Cpu className="w-3.5 h-3.5 text-[#ff6448]" />
                  <span>Baixar Kit UE 5.4 (.pak nativo · 3,5 MB)</span>
                </a>
              )}
            </div>
          </div>
        </div>

        {/* Screenshot Gallery (up to 5 compressed prints) */}
        {gallery.length > 0 && (
          <div className="rounded-xl bg-[#111114] border border-white/[0.08] overflow-hidden">
            <div className="px-4 py-2.5 bg-[#0d0d10] border-b border-white/[0.07] flex items-center justify-between">
              <span className="text-xs font-semibold text-zinc-200 flex items-center gap-1.5">
                <ImageIcon className="w-3.5 h-3.5 text-[#ff6448]" />
                <span>Prévias &amp; Prints do Mod ({gallery.length})</span>
              </span>
              <button
                type="button"
                onClick={() => setLightboxOpen(true)}
                className="inline-flex items-center gap-1 text-[11px] text-zinc-400 hover:text-zinc-100 cursor-pointer"
              >
                <Maximize2 className="w-3.5 h-3.5" />
                <span>Ampliar</span>
              </button>
            </div>

            <div className="relative bg-[#09090b] aspect-video max-h-[440px] w-full flex items-center justify-center overflow-hidden">
              <img
                src={gallery[safeIdx]}
                alt={`${mod.title} preview ${safeIdx + 1}`}
                onClick={() => setLightboxOpen(true)}
                className="w-full h-full object-contain cursor-zoom-in"
              />
              {gallery.length > 1 && (
                <>
                  <button
                    type="button"
                    onClick={() =>
                      setActiveShotIdx((i) => (i - 1 + gallery.length) % gallery.length)
                    }
                    className="absolute left-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/70 hover:bg-black border border-white/15 text-white transition cursor-pointer"
                  >
                    <ChevronLeft className="w-4 h-4" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveShotIdx((i) => (i + 1) % gallery.length)}
                    className="absolute right-3 top-1/2 -translate-y-1/2 p-2 rounded-full bg-black/70 hover:bg-black border border-white/15 text-white transition cursor-pointer"
                  >
                    <ChevronRight className="w-4 h-4" />
                  </button>
                  <div className="absolute bottom-3 right-3 px-2.5 py-1 rounded-full bg-black/75 border border-white/15 text-[10px] font-mono text-zinc-200">
                    {safeIdx + 1} / {gallery.length}
                  </div>
                </>
              )}
            </div>

            {gallery.length > 1 && (
              <div className="p-3 bg-[#0d0d10] border-t border-white/[0.06] flex items-center gap-2 overflow-x-auto">
                {gallery.map((src, i) => (
                  <button
                    key={i}
                    type="button"
                    onClick={() => setActiveShotIdx(i)}
                    className={`relative h-14 w-24 rounded-md overflow-hidden border shrink-0 transition cursor-pointer ${
                      i === safeIdx
                        ? 'border-[#ff4d2e] ring-1 ring-[#ff4d2e]'
                        : 'border-white/10 opacity-60 hover:opacity-100'
                    }`}
                  >
                    <img src={src} alt="" className="w-full h-full object-cover" />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Details & Installation Info + Interactive Star Rating */}
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1fr)_320px] gap-5 items-start">
          {/* Description & Comments */}
          <div className="space-y-5 min-w-0">
            <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-5 space-y-3">
              <h2 className="text-sm font-semibold text-zinc-100">Sobre este Mod</h2>
              <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-line">
                {mod.description || mod.summary}
              </p>
              <div className="pt-3 border-t border-white/[0.06] flex flex-wrap items-center gap-3 text-[11px] text-zinc-400">
                <span className="inline-flex items-center gap-1.5 font-mono text-emerald-300 bg-emerald-500/10 border border-emerald-500/25 px-2.5 py-1 rounded-md">
                  <FolderOpen className="w-3.5 h-3.5" />
                  /sdcard/Paradiddle/{catMeta.targetFolder}
                </span>
                <span className="font-mono text-zinc-500">
                  Plataformas: {mod.platforms.map((p) => (p === 'quest' ? 'Meta Quest 2/3/3S' : 'PCVR')).join(' · ')}
                </span>
              </div>

              {(isMultiplayerMod || isCourseMod) && mod.ue5KitUrl && (
                <div className="mt-3 rounded-lg bg-[#09090b] border border-white/[0.07] p-3.5 space-y-1.5 text-[11px] text-zinc-400">
                  <div className="font-semibold text-zinc-200 flex items-center gap-1.5">
                    <Cpu className="w-3.5 h-3.5 text-[#ff6448]" />
                    <span>
                      Compilação Nativa UE 5.4 (.pak para Quest Android_ASTC &amp; PCVR Win64)
                    </span>
                  </div>
                  <p className="leading-relaxed">
                    O arquivo <span className="font-mono text-zinc-200">Paradiddle_Studio_UE5_Mod_Kit.zip</span>{' '}
                    traz os projetos prontos do <span className="font-mono text-zinc-200">ParadiddleWorkshop</span>{' '}
                    (Chunk <span className="font-mono text-zinc-200">20</span> Curso · Chunk{' '}
                    <span className="font-mono text-zinc-200">21</span> Multiplayer), DataTables JSON, texturas PNG,
                    downloader dos 48 áudios WAV do ElevenLabs e o script automatizado{' '}
                    <span className="font-mono text-zinc-200">./build_mods.sh</span> /{' '}
                    <span className="font-mono text-zinc-200">build_mods.ps1</span> para gerar os arquivos{' '}
                    <span className="font-mono text-zinc-200">.pak</span> assim que o Unreal Engine 5.4 estiver instalado.
                  </p>
                </div>
              )}
            </div>

            {/* Comments Section */}
            <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-5 space-y-4">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-zinc-100 flex items-center gap-2">
                  <MessageSquare className="w-4 h-4 text-[#ff6448]" />
                  <span>Comentários ({mod.commentCount})</span>
                </h2>
              </div>

              {/* Add Comment Form */}
              {user ? (
                <form onSubmit={handleAddComment} className="space-y-2">
                  <textarea
                    rows={2}
                    maxLength={500}
                    value={commentText}
                    onChange={(e) => setCommentText(e.target.value)}
                    placeholder="Conte o que achou deste mod, dicas de uso no Quest ou sugestões..."
                    className="w-full px-3 py-2 rounded-lg bg-[#09090b] border border-white/[0.09] text-xs text-zinc-100 focus:outline-none focus:border-[#ff4d2e] resize-none"
                  />
                  {commentError && <div className="text-[11px] text-rose-300">{commentError}</div>}
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-mono text-zinc-500">
                      {commentText.length}/500
                    </span>
                    <button
                      type="submit"
                      disabled={commentBusy || commentText.trim().length < 2}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-md bg-[#ff4d2e] hover:bg-[#ff5e42] disabled:opacity-40 text-white text-xs font-semibold transition cursor-pointer"
                    >
                      {commentBusy ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Send className="w-3.5 h-3.5" />
                      )}
                      <span>Publicar comentário</span>
                    </button>
                  </div>
                </form>
              ) : (
                <div className="rounded-lg bg-[#09090b] border border-white/[0.07] px-4 py-3 flex items-center justify-between gap-3">
                  <span className="text-xs text-zinc-400">
                    Entre na sua conta para avaliar e comentar neste mod.
                  </span>
                  <button
                    type="button"
                    onClick={() => onRequireAuth('Entre na sua conta para avaliar e comentar nos mods.')}
                    className="px-3 py-1.5 rounded-md bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold shrink-0 cursor-pointer"
                  >
                    Entrar
                  </button>
                </div>
              )}

              {/* Comments List */}
              {loadingComments ? (
                <div className="py-6 text-center text-xs text-zinc-500">Carregando comentários...</div>
              ) : comments.length === 0 ? (
                <div className="py-6 text-center text-xs text-zinc-500">
                  Nenhum comentário ainda. Seja o primeiro a opinar!
                </div>
              ) : (
                <div className="space-y-2.5">
                  {comments.map((c) => {
                    const canDelete = Boolean(user && (user.uid === c.uid || isOwner));
                    return (
                      <div
                        key={c.id}
                        className="rounded-lg bg-[#09090b] border border-white/[0.07] p-3.5 space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-2 min-w-0">
                            {c.authorPhoto ? (
                              <img
                                src={c.authorPhoto}
                                alt=""
                                className="w-5 h-5 rounded-full object-cover border border-white/15"
                              />
                            ) : (
                              <div className="w-5 h-5 rounded-full bg-zinc-800 border border-white/15 flex items-center justify-center text-[10px] font-semibold text-zinc-200">
                                {c.authorName.slice(0, 1).toUpperCase()}
                              </div>
                            )}
                            <span className="text-xs font-semibold text-zinc-200 truncate">
                              {c.authorName}
                            </span>
                            <span className="text-[10px] font-mono text-zinc-500">
                              {formatDatePt(c.createdAtMs)}
                            </span>
                          </div>
                          {canDelete && (
                            <button
                              type="button"
                              disabled={deletingCommentId === c.id}
                              onClick={() => void handleDeleteComment(c.id)}
                              className="p-1 rounded text-zinc-500 hover:text-rose-400 transition"
                              title="Excluir comentário"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                        <p className="text-xs text-zinc-300 leading-relaxed whitespace-pre-wrap">
                          {c.text}
                        </p>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>

          {/* Right Sidebar: Star Rating + File Metadata */}
          <aside className="space-y-4">
            <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-4 space-y-3">
              <div className="text-xs font-semibold text-zinc-100">Avaliação da Comunidade</div>
              <div className="flex items-baseline gap-2">
                <span className="text-3xl font-bold font-mono text-amber-300">
                  {mod.ratingCount > 0 ? mod.ratingAvg.toFixed(1) : '—'}
                </span>
                <span className="text-xs text-zinc-500">
                  / 5.0 · {mod.ratingCount}{' '}
                  {mod.ratingCount === 1 ? 'avaliação' : 'avaliações'}
                </span>
              </div>

              <div className="pt-2 border-t border-white/[0.06] space-y-1.5">
                <div className="text-[11px] text-zinc-400">
                  {userRating > 0
                    ? `Sua nota atual: ${userRating} estrela(s)`
                    : 'Clique para dar sua nota:'}
                </div>
                <div className="flex items-center gap-1">
                  {[1, 2, 3, 4, 5].map((s) => {
                    const active = s <= (hoverRating || userRating);
                    return (
                      <button
                        key={s}
                        type="button"
                        disabled={ratingBusy}
                        onMouseEnter={() => setHoverRating(s)}
                        onMouseLeave={() => setHoverRating(0)}
                        onClick={() => void handleRate(s)}
                        className="p-1 rounded hover:bg-white/[0.06] transition cursor-pointer"
                        title={`Dar ${s} estrela(s)`}
                      >
                        <Star
                          className={`w-5 h-5 transition ${
                            active ? 'text-amber-400 fill-amber-400' : 'text-zinc-600'
                          }`}
                        />
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>

            <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-4 space-y-2.5 text-xs">
              <div className="font-semibold text-zinc-100">Informações do Pacote</div>
              <div className="flex justify-between text-zinc-400">
                <span>Arquivo</span>
                <span className="font-mono text-zinc-200 truncate max-w-[175px]">{mod.fileName}</span>
              </div>
              <div className="flex justify-between text-zinc-400">
                <span>Versão</span>
                <span className="font-mono text-zinc-200">v{mod.modVersion}</span>
              </div>
              {mod.fileSizeBytes > 0 && (
                <div className="flex justify-between text-zinc-400">
                  <span>Tamanho</span>
                  <span className="font-mono text-zinc-200">
                    {formatBytesCompact(mod.fileSizeBytes)}
                  </span>
                </div>
              )}
              <div className="flex justify-between text-zinc-400">
                <span>Downloads</span>
                <span className="font-mono text-zinc-200">{mod.downloads}</span>
              </div>
              {!isCourseMod && mod.category.startsWith('pak_') && (
                <a
                  href="https://github.com/kasapoli/ParadiddleWorkshop"
                  target="_blank"
                  rel="noreferrer"
                  className="pt-2 border-t border-white/[0.06] inline-flex items-center gap-1 text-[11px] text-[#ff6448] hover:underline"
                >
                  <span>SDK ParadiddleWorkshop (UE 5.4)</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              )}
            </div>
          </aside>
        </div>
      </div>

      {/* Fullscreen Lightbox Modal for Screenshots */}
      {lightboxOpen && gallery[safeIdx] && (
        <div
          onClick={() => setLightboxOpen(false)}
          className="fixed inset-0 z-[70] bg-black/92 backdrop-blur-md flex items-center justify-center p-4"
        >
          <button
            type="button"
            onClick={() => setLightboxOpen(false)}
            className="absolute top-4 right-4 p-2 rounded-full bg-white/10 hover:bg-white/20 text-white"
          >
            <X className="w-5 h-5" />
          </button>
          <img
            src={gallery[safeIdx]}
            alt=""
            onClick={(e) => e.stopPropagation()}
            className="max-w-full max-h-[88vh] rounded-lg border border-white/15 shadow-2xl object-contain"
          />
        </div>
      )}
    </div>
  );
};
