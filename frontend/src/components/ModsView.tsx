import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Layers,
  Loader2,
  Package,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Trash2,
  Upload,
  Usb,
  Wrench,
} from 'lucide-react';
import { User } from '../firebase/config';
import {
  ALL_MOD_CATEGORIES,
  CommunityModMeta,
  deleteCommunityMod,
  listCommunityMods,
  MOD_CATEGORY_META,
  ModCategory,
  ModPlatform,
  OFFICIAL_STUDIO_MODS,
  rateCommunityMod,
  triggerModBrowserDownload,
} from '../firebase/modsService';
import { formatBytesCompact } from '../utils/localMediaStore';
import { PublishModModal } from './PublishModModal';

interface ModsViewProps {
  user: User | null;
  onRequireAuth: (reason?: string) => void;
  onInstallModInQuestApp: (mod: CommunityModMeta) => void;
  onOpenAcademy?: () => void;
}

type SortMode = 'relevant' | 'recent' | 'rating' | 'downloads';

function CategoryIcon({ category, className }: { category: ModCategory; className?: string }) {
  switch (category) {
    case 'pak_env':
      return <Layers className={className} />;
    case 'pak_drum':
      return <Package className={className} />;
    case 'pak_sticks':
      return <Sparkles className={className} />;
    case 'drum_layout':
      return <Wrench className={className} />;
    case 'pdf_pack':
      return <FileText className={className} />;
    case 'course_pack':
      return <GraduationCap className={className} />;
  }
}

export const ModsView: React.FC<ModsViewProps> = ({
  user,
  onRequireAuth,
  onInstallModInQuestApp,
  onOpenAcademy,
}) => {
  const [communityMods, setCommunityMods] = useState<CommunityModMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | ModCategory>('all');
  const [platform, setPlatform] = useState<'all' | ModPlatform>('all');
  const [sortBy, setSortBy] = useState<SortMode>('relevant');
  const [publishOpen, setPublishOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [showGuide, setShowGuide] = useState(false);

  const fetchMods = async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await listCommunityMods();
      setCommunityMods(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar mods da comunidade.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchMods();
  }, []);

  const allMods = useMemo(() => [...OFFICIAL_STUDIO_MODS, ...communityMods], [communityMods]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = allMods.filter((m) => {
      if (category !== 'all' && m.category !== category) return false;
      if (platform !== 'all' && !m.platforms.includes(platform)) return false;
      if (!q) return true;
      return (
        m.title.toLowerCase().includes(q) ||
        m.summary.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.authorName.toLowerCase().includes(q)
      );
    });

    const sorted = [...list];
    if (sortBy === 'recent') {
      sorted.sort((a, b) => b.createdAtMs - a.createdAtMs);
    } else if (sortBy === 'rating') {
      sorted.sort((a, b) => b.ratingAvg - a.ratingAvg || b.ratingCount - a.ratingCount);
    } else if (sortBy === 'downloads') {
      sorted.sort((a, b) => b.downloads - a.downloads);
    } else {
      sorted.sort((a, b) => {
        if (Boolean(a.isOfficial) !== Boolean(b.isOfficial)) return a.isOfficial ? -1 : 1;
        return b.downloads + b.ratingAvg * 10 - (a.downloads + a.ratingAvg * 10);
      });
    }
    return sorted;
  }, [allMods, search, category, platform, sortBy]);

  const handleOpenPublish = () => {
    if (!user) {
      onRequireAuth('Entre com Google ou e-mail para publicar um mod ou pacote na comunidade.');
      return;
    }
    setPublishOpen(true);
  };

  const handleRate = async (mod: CommunityModMeta, stars: number) => {
    if (mod.isOfficial) return;
    if (!user) {
      onRequireAuth('Entre na sua conta para avaliar mods.');
      return;
    }
    try {
      const res = await rateCommunityMod(mod.id, stars);
      setCommunityMods((prev) =>
        prev.map((item) =>
          item.id === mod.id
            ? { ...item, ratingAvg: res.ratingAvg, ratingCount: res.ratingCount }
            : item,
        ),
      );
    } catch {
      // non-fatal
    }
  };

  const handleDelete = async (modId: string) => {
    setDeletingId(modId);
    try {
      await deleteCommunityMod(modId);
      setCommunityMods((prev) => prev.filter((m) => m.id !== modId));
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#09090b]">
      <div className="max-w-7xl mx-auto px-5 py-7 space-y-6">
        {/* Editorial Header */}
        <section className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b border-white/[0.08]">
          <div className="space-y-1.5 max-w-2xl">
            <div className="inline-flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-zinc-500">
              <span className="w-1.5 h-1.5 rounded-full bg-[#ff4d2e]" />
              Mods &amp; Pacotes VR · Instalação em 1 clique via App Rust
            </div>
            <h1 className="text-2xl sm:text-3xl font-bold tracking-tight text-zinc-100">
              Mods para Paradiddle VR
            </h1>
            <p className="text-xs sm:text-sm text-zinc-400 leading-relaxed">
              Ambientes 3D (<code className="text-zinc-300">.pak</code>), baterias customizadas, layouts ergonômicos,
              partituras para a estante virtual (<code className="text-zinc-300">PDFs/</code>) e pacotes de curso —
              prontos para <b>Meta Quest 2 / 3 / 3S</b> e <b>PCVR</b>.
            </p>
          </div>

          <div className="flex flex-col sm:items-end gap-2.5 shrink-0">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setShowGuide((v) => !v)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#111114] hover:bg-[#18181c] border border-white/[0.09] text-zinc-300 text-xs font-medium transition cursor-pointer"
              >
                <BookOpen className="w-3.5 h-3.5" />
                <span>Como funciona</span>
              </button>
              <button
                type="button"
                onClick={handleOpenPublish}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-[#ff4d2e] hover:bg-[#ff5e42] text-white text-xs font-semibold transition cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Publicar mod</span>
              </button>
            </div>
            <div className="flex items-center gap-3 text-[11px] font-mono text-zinc-500">
              <span>
                <b className="text-zinc-200">{allMods.length}</b> itens disponíveis
              </span>
              <span>·</span>
              <span>
                <b className="text-zinc-200">Quest 2 / 3 / 3S</b> &amp; PCVR
              </span>
            </div>
          </div>
        </section>

        {/* Collapsible Technical Guide for Paradiddle Workshop & Folders */}
        {showGuide && (
          <section className="rounded-xl bg-[#111114] border border-white/[0.09] p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h2 className="text-xs font-semibold uppercase tracking-wider text-zinc-200">
                Pastas oficiais de Mods no Paradiddle VR (Instalador Automático)
              </h2>
              <a
                href="https://github.com/kasapoli/ParadiddleWorkshop"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-[#ff6f55] hover:underline"
              >
                SDK Oficial ParadiddleWorkshop (UE 5.4)
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
              {[
                {
                  title: 'Mods .pak (Ambientes / Baterias)',
                  path: '/sdcard/Paradiddle/Mods/<Mod>/',
                  desc: 'Ative dentro do jogo em Loadouts → Mods.',
                },
                {
                  title: 'Layouts de Kit (.rlrr / .json)',
                  path: '/sdcard/Paradiddle/DrumLayouts/',
                  desc: 'Carregue direto no menu Drum Set dentro do VR.',
                },
                {
                  title: 'Partituras em PDF (Estante 3D)',
                  path: '/sdcard/Paradiddle/PDFs/',
                  desc: 'Abra na estante de partitura 3D ao lado da bateria.',
                },
                {
                  title: 'Pacotes de Aulas / Curso VR',
                  path: '/sdcard/Paradiddle/Songs/ + PDFs/',
                  desc: 'Instala aulas com voz ElevenLabs + apostila em 1 clique.',
                },
              ].map((item) => (
                <div
                  key={item.title}
                  className="rounded-lg bg-[#09090b] border border-white/[0.07] p-3 space-y-1.5"
                >
                  <div className="font-semibold text-zinc-200 text-[11.5px]">{item.title}</div>
                  <div className="font-mono text-[10px] text-emerald-300/90 break-all">{item.path}</div>
                  <p className="text-[11px] text-zinc-500 leading-snug">{item.desc}</p>
                </div>
              ))}
            </div>
          </section>
        )}

        {/* Filter & Search Toolbar */}
        <section className="space-y-3">
          <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Buscar mod, ambiente 3D, layout de bateria ou criador..."
                className="w-full pl-9 pr-3 py-2 rounded-md bg-[#111114] border border-white/[0.09] text-xs text-zinc-100 placeholder:text-zinc-600 focus:border-white/25 focus:outline-none"
              />
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="inline-flex items-center bg-[#111114] border border-white/[0.08] rounded-md p-0.5">
                {(
                  [
                    ['all', 'Todas'],
                    ['quest', 'Quest 2 / 3'],
                    ['pcvr', 'PCVR'],
                  ] as const
                ).map(([id, label]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => setPlatform(id)}
                    className={`px-2.5 py-1 rounded text-[11px] font-medium transition ${
                      platform === id
                        ? 'bg-zinc-100 text-zinc-950 font-semibold'
                        : 'text-zinc-400 hover:text-zinc-100'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as SortMode)}
                className="bg-[#111114] border border-white/[0.09] rounded-md px-2.5 py-1.5 text-[11px] text-zinc-200 focus:outline-none"
              >
                <option value="relevant">Mais relevantes</option>
                <option value="recent">Mais recentes</option>
                <option value="rating">Melhor avaliados</option>
                <option value="downloads">Mais baixados</option>
              </select>

              <button
                type="button"
                onClick={() => void fetchMods()}
                className="p-1.5 rounded-md bg-[#111114] border border-white/[0.08] text-zinc-400 hover:text-white"
                title="Atualizar lista de mods"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {/* Category Filter Pills */}
          <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
            <button
              type="button"
              onClick={() => setCategory('all')}
              className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap transition ${
                category === 'all'
                  ? 'bg-zinc-100 text-zinc-950 font-semibold'
                  : 'bg-[#111114] border border-white/[0.07] text-zinc-400 hover:text-zinc-100'
              }`}
            >
              Todos
            </button>
            {ALL_MOD_CATEGORIES.map((c) => (
              <button
                key={c}
                type="button"
                onClick={() => setCategory(c)}
                className={`px-2.5 py-1.5 rounded-md text-[11px] font-medium whitespace-nowrap transition ${
                  category === c
                    ? 'bg-zinc-100 text-zinc-950 font-semibold'
                    : 'bg-[#111114] border border-white/[0.07] text-zinc-400 hover:text-zinc-100'
                }`}
              >
                {MOD_CATEGORY_META[c].label}
              </button>
            ))}
          </div>
        </section>

        {error && (
          <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 px-4 py-3 text-xs text-rose-300">
            {error}
          </div>
        )}

        {/* Mods Grid */}
        {loading && communityMods.length === 0 && filtered.length === 0 ? (
          <div className="py-16 flex flex-col items-center justify-center text-zinc-500 gap-2">
            <Loader2 className="w-5 h-5 animate-spin" />
            <span className="text-xs">Carregando catálogo de mods...</span>
          </div>
        ) : filtered.length > 0 ? (
          <section className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((mod) => {
              const meta = MOD_CATEGORY_META[mod.category];
              const isOwner = Boolean(user && mod.authorUid === user.uid && !mod.isOfficial);

              return (
                <article
                  key={mod.id}
                  className="bg-[#111114] border border-white/[0.08] hover:border-white/25 rounded-xl overflow-hidden flex flex-col transition-colors"
                >
                  {/* Visual Banner Header */}
                  <div className="relative h-40 bg-[#0d0d10] border-b border-white/[0.06] overflow-hidden flex items-center justify-center">
                    {mod.coverDataUrl ? (
                      <img src={mod.coverDataUrl} alt={mod.title} className="w-full h-full object-cover" />
                    ) : (
                      <div className="flex flex-col items-center gap-2 text-zinc-600">
                        <div className="w-12 h-12 rounded-xl bg-[#18181c] border border-white/[0.09] flex items-center justify-center text-zinc-300">
                          <CategoryIcon category={mod.category} className="w-6 h-6" />
                        </div>
                        <span className="font-mono text-[10px] text-zinc-500">{meta.targetFolder}</span>
                      </div>
                    )}

                    {/* Top badges */}
                    <div className="absolute top-2.5 left-2.5 right-2.5 flex items-center justify-between gap-1.5">
                      <span
                        className={`inline-flex items-center gap-1 px-2 py-0.5 rounded border text-[10px] font-medium backdrop-blur-sm ${meta.badgeClass}`}
                      >
                        {meta.shortLabel}
                      </span>

                      <div className="flex items-center gap-1">
                        {mod.isOfficial && (
                          <span className="px-1.5 py-0.5 rounded bg-[#ff4d2e]/90 text-white text-[9.5px] font-mono font-semibold">
                            OFICIAL
                          </span>
                        )}
                        <span className="px-2 py-0.5 rounded bg-black/75 border border-white/10 text-[10px] font-mono text-zinc-200">
                          {mod.platforms.map((p) => (p === 'quest' ? 'Quest' : 'PCVR')).join(' · ')}
                        </span>
                      </div>
                    </div>
                  </div>

                  {/* Body */}
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <h3 className="text-sm font-semibold text-zinc-100 leading-snug">{mod.title}</h3>
                        <span className="font-mono text-[10px] text-zinc-500 shrink-0">
                          v{mod.modVersion}
                        </span>
                      </div>
                      <p className="text-xs text-zinc-400 leading-relaxed line-clamp-2">{mod.summary}</p>

                      <div className="flex flex-wrap items-center gap-2 text-[10.5px] font-mono text-zinc-500 pt-0.5">
                        <span className="px-1.5 py-0.5 rounded bg-[#09090b] border border-white/[0.07] text-zinc-300">
                          {meta.targetFolder}
                        </span>
                        {mod.fileSizeBytes > 0 && <span>{formatBytesCompact(mod.fileSizeBytes)}</span>}
                        <span>·</span>
                        <span className="truncate text-zinc-400">{mod.authorName}</span>
                      </div>
                    </div>

                    <div className="space-y-2.5 pt-2 border-t border-white/[0.06]">
                      {/* Rating + Downloads */}
                      <div className="flex items-center justify-between text-[11px] font-mono">
                        <div className="flex items-center gap-1">
                          {[1, 2, 3, 4, 5].map((s) => (
                            <button
                              key={s}
                              type="button"
                              disabled={mod.isOfficial}
                              onClick={() => void handleRate(mod, s)}
                              className={mod.isOfficial ? 'cursor-default' : 'cursor-pointer hover:scale-110 transition'}
                              title={mod.isOfficial ? 'Pacote oficial' : `Avaliar com ${s} estrelas`}
                            >
                              <Star
                                className={`w-3 h-3 ${
                                  s <= Math.round(mod.ratingAvg)
                                    ? 'text-amber-400 fill-amber-400'
                                    : 'text-zinc-700'
                                }`}
                              />
                            </button>
                          ))}
                          <span className="text-zinc-300 ml-1">
                            {mod.ratingCount > 0 ? mod.ratingAvg.toFixed(1) : '—'}
                          </span>
                        </div>

                        <div className="flex items-center gap-2 text-zinc-400">
                          {!mod.isOfficial && (
                            <span className="inline-flex items-center gap-1">
                              <Download className="w-3 h-3" />
                              {mod.downloads}
                            </span>
                          )}
                          {isOwner && (
                            <button
                              type="button"
                              disabled={deletingId === mod.id}
                              onClick={() => void handleDelete(mod.id)}
                              className="p-1 rounded text-zinc-500 hover:text-rose-400 hover:bg-rose-500/10 transition"
                              title="Excluir seu mod"
                            >
                              {deletingId === mod.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <Trash2 className="w-3 h-3" />
                              )}
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Action Buttons */}
                      <div className="flex items-center gap-1.5">
                        {mod.id === 'official_course_vr_bundle' && onOpenAcademy ? (
                          <button
                            type="button"
                            onClick={onOpenAcademy}
                            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-[#18181c] hover:bg-[#222228] border border-white/[0.08] text-zinc-200 text-[11px] font-medium transition cursor-pointer"
                          >
                            <GraduationCap className="w-3.5 h-3.5" />
                            Abrir Curso
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => triggerModBrowserDownload(mod)}
                            className="flex-1 flex items-center justify-center gap-1.5 py-1.5 rounded-md bg-[#18181c] hover:bg-[#222228] border border-white/[0.08] text-zinc-200 text-[11px] font-medium transition cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            Baixar
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => onInstallModInQuestApp(mod)}
                          className="flex-1 flex items-center justify-center gap-1.5 py-1.5 px-2.5 rounded-md bg-[#ff4d2e] hover:bg-[#ff5e42] text-white text-[11px] font-semibold transition cursor-pointer"
                          title="Enviar direto para o Meta Quest 2 / 3 / 3S via App Rust"
                        >
                          <Usb className="w-3.5 h-3.5" />
                          Instalar no Quest
                        </button>
                      </div>
                    </div>
                  </div>
                </article>
              );
            })}
          </section>
        ) : (
          <section className="rounded-xl bg-[#111114] border border-white/[0.08] p-10 text-center space-y-2">
            <Package className="w-7 h-7 text-zinc-600 mx-auto" />
            <h3 className="text-sm font-semibold text-zinc-200">Nenhum mod encontrado com esse filtro</h3>
            <p className="text-xs text-zinc-500">Limpe a busca ou publique o primeiro mod nesta categoria!</p>
          </section>
        )}
      </div>

      <PublishModModal
        isOpen={publishOpen}
        onClose={() => setPublishOpen(false)}
        user={user}
        onRequireAuth={() => {
          setPublishOpen(false);
          onRequireAuth('Entre na sua conta para publicar mods.');
        }}
        onPublished={() => {
          void fetchMods();
        }}
      />
    </div>
  );
};
