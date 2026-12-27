import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  ExternalLink,
  FileText,
  GraduationCap,
  Layers,
  Loader2,
  MessageSquare,
  Package,
  RefreshCw,
  Search,
  Sparkles,
  Star,
  Upload,
  Wrench,
} from 'lucide-react';
import { User } from '../firebase/config';
import {
  ALL_MOD_CATEGORIES,
  CommunityModMeta,
  listAllModsMerged,
  MOD_CATEGORY_META,
  ModCategory,
  ModPlatform,
} from '../firebase/modsService';
import { formatBytesCompact } from '../utils/localMediaStore';
import { PublishModModal } from './PublishModModal';

interface ModsViewProps {
  user: User | null;
  refreshToken?: number;
  onRequireAuth: (reason?: string) => void;
  onOpenModPage: (mod: CommunityModMeta, openCourseDirectly?: boolean) => void;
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
  refreshToken = 0,
  onRequireAuth,
  onOpenModPage,
}) => {
  const [allMods, setAllMods] = useState<CommunityModMeta[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'all' | ModCategory>('all');
  const [platform, setPlatform] = useState<'all' | ModPlatform>('all');
  const [sortBy, setSortBy] = useState<SortMode>('relevant');
  const [publishOpen, setPublishOpen] = useState(false);
  const [showGuide, setShowGuide] = useState(false);

  const fetchMods = async () => {
    setLoading(true);
    setError(null);
    try {
      const items = await listAllModsMerged();
      setAllMods(items);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erro ao carregar mods da comunidade.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchMods();
  }, [refreshToken]);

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

  return (
    <div className="flex-1 overflow-y-auto bg-[#09090b]">
      <div className="max-w-7xl mx-auto px-5 py-7 space-y-6">
        {/* Editorial Header */}
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/[0.07] pb-5">
          <div className="space-y-1.5">
            <div className="flex items-center gap-2 text-[11px] font-mono uppercase tracking-wider text-zinc-500">
              <span className="w-1.5 h-1.5 rounded-full bg-[#ff4d2e]" />
              <span>Mods, Cursos VR (PT-BR &amp; EN), Multiplayer Customizável &amp; Layouts</span>
            </div>
            <h1 className="text-2xl font-bold tracking-tight text-zinc-100">
              Mods &amp; Pacotes Paradiddle VR
            </h1>
            <p className="text-xs text-zinc-400 max-w-2xl">
              Clique em qualquer mod para ver prints, avaliações, comentários, instalar no Meta Quest 2 / 3 / 3S,
              abrir o Curso Completo de Bateria (PT/EN) ou configurar partidas no Mod Multiplayer Customizável VR.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => setShowGuide((v) => !v)}
              className="flex items-center gap-1.5 px-3 py-2 rounded-lg bg-[#18181c] hover:bg-[#222228] border border-white/[0.1] text-zinc-200 text-xs font-medium transition cursor-pointer"
            >
              <BookOpen className="w-3.5 h-3.5 text-zinc-400" />
              <span>Como criar mods .pak</span>
            </button>
            <button
              type="button"
              onClick={handleOpenPublish}
              className="flex items-center gap-1.5 px-4 py-2 rounded-lg bg-[#ff4d2e] hover:bg-[#ff5e42] text-white text-xs font-semibold transition cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>Publicar Mod</span>
            </button>
          </div>
        </div>

        {/* Collapsible UE 5.4 ParadiddleWorkshop Modding Guide */}
        {showGuide && (
          <div className="rounded-xl bg-[#111114] border border-white/[0.08] p-4 space-y-2.5 text-xs text-zinc-300">
            <div className="flex items-center justify-between">
              <span className="font-semibold text-zinc-100">
                Pastas oficiais de Mods no Meta Quest 2 / 3 / 3S e PCVR
              </span>
              <a
                href="https://github.com/kasapoli/ParadiddleWorkshop"
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1 text-[11px] text-[#ff6448] hover:underline"
              >
                <span>ParadiddleWorkshop SDK (UE 5.4)</span>
                <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <div className="grid grid-cols-1 md:grid-cols-4 gap-2 text-[11px] text-zinc-400">
              <div className="rounded-lg bg-[#09090b] border border-white/[0.06] p-2.5">
                <div className="font-mono text-purple-300">/Paradiddle/Mods/</div>
                <p className="mt-1">Arquivos .pak compilados (ambientes 3D, tambores e baquetas).</p>
              </div>
              <div className="rounded-lg bg-[#09090b] border border-white/[0.06] p-2.5">
                <div className="font-mono text-sky-300">/Paradiddle/DrumLayouts/</div>
                <p className="mt-1">Layouts de posicionamento de kit (.rlrr / .json).</p>
              </div>
              <div className="rounded-lg bg-[#09090b] border border-white/[0.06] p-2.5">
                <div className="font-mono text-emerald-300">/Paradiddle/PDFs/</div>
                <p className="mt-1">Partituras e guias PDF para a estante virtual 3D do jogo.</p>
              </div>
              <div className="rounded-lg bg-[#09090b] border border-white/[0.06] p-2.5">
                <div className="font-mono text-amber-300">/Paradiddle/Songs/</div>
                <p className="mt-1">Aulas jogáveis do Curso VR com narração ElevenLabs sincronizada.</p>
              </div>
            </div>
          </div>
        )}

        {/* Search + Platform + Sort Toolbar */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex-1 min-w-[220px] max-w-md relative">
            <Search className="w-3.5 h-3.5 text-zinc-500 absolute left-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar mods, curso PT/EN, layouts, ambientes ou PDFs..."
              className="w-full pl-9 pr-3 py-2 rounded-lg bg-[#111114] border border-white/[0.08] text-xs text-zinc-100 placeholder:text-zinc-600 focus:outline-none focus:border-white/25"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="inline-flex bg-[#111114] border border-white/[0.08] rounded-lg p-0.5 text-[11px]">
              {(
                [
                  ['all', 'Todas'],
                  ['quest', 'Quest'],
                  ['pcvr', 'PCVR'],
                ] as const
              ).map(([p, lbl]) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPlatform(p)}
                  className={`px-2.5 py-1 rounded-md transition cursor-pointer ${
                    platform === p
                      ? 'bg-zinc-100 text-zinc-950 font-semibold'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {lbl}
                </button>
              ))}
            </div>

            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as SortMode)}
              className="px-2.5 py-1.5 rounded-lg bg-[#111114] border border-white/[0.08] text-xs text-zinc-200 focus:outline-none"
            >
              <option value="relevant">Mais relevantes</option>
              <option value="recent">Mais recentes</option>
              <option value="rating">Melhor avaliados</option>
              <option value="downloads">Mais baixados</option>
            </select>

            <button
              type="button"
              onClick={() => void fetchMods()}
              className="p-2 rounded-lg bg-[#111114] hover:bg-[#18181c] border border-white/[0.08] text-zinc-400 hover:text-zinc-100 transition"
              title="Atualizar lista de mods"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Category Pills */}
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCategory('all')}
            className={`px-3 py-1.5 rounded-md text-xs transition cursor-pointer ${
              category === 'all'
                ? 'bg-zinc-100 text-zinc-950 font-semibold'
                : 'bg-[#111114] border border-white/[0.08] text-zinc-400 hover:text-zinc-100'
            }`}
          >
            Todos ({allMods.length})
          </button>
          {ALL_MOD_CATEGORIES.map((c) => (
            <button
              key={c}
              type="button"
              onClick={() => setCategory(c)}
              className={`px-3 py-1.5 rounded-md text-xs transition cursor-pointer ${
                category === c
                  ? 'bg-zinc-100 text-zinc-950 font-semibold'
                  : 'bg-[#111114] border border-white/[0.08] text-zinc-400 hover:text-zinc-100'
              }`}
            >
              {MOD_CATEGORY_META[c].label}
            </button>
          ))}
        </div>

        {/* Error / Loading / Empty */}
        {error && (
          <div className="rounded-lg bg-rose-500/10 border border-rose-500/30 p-3 text-xs text-rose-200">
            {error}
          </div>
        )}

        {loading && allMods.length === 0 ? (
          <div className="py-16 flex items-center justify-center gap-2 text-xs text-zinc-500">
            <Loader2 className="w-4 h-4 animate-spin" />
            <span>Carregando catálogo de mods...</span>
          </div>
        ) : filtered.length === 0 ? (
          <div className="rounded-xl bg-[#111114] border border-white/[0.08] py-14 text-center space-y-2">
            <Package className="w-8 h-8 text-zinc-600 mx-auto" />
            <div className="text-sm font-medium text-zinc-200">Nenhum mod encontrado</div>
            <p className="text-xs text-zinc-500">
              Ajuste os filtros ou seja o primeiro a publicar um mod nesta categoria!
            </p>
          </div>
        ) : (
          /* Clean Editorial Mod Cards Grid (click card -> ModPageView with gallery, stars & comments) */
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {filtered.map((mod) => {
              const cat = MOD_CATEGORY_META[mod.category];
              return (
                <div
                  key={mod.id}
                  onClick={() => onOpenModPage(mod)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onOpenModPage(mod);
                    }
                  }}
                  className="group rounded-xl bg-[#111114] border border-white/[0.08] hover:border-white/30 transition overflow-hidden flex flex-col cursor-pointer text-left"
                >
                  {/* 16:9 Mod Cover Preview */}
                  <div className="relative aspect-video bg-[#09090b] border-b border-white/[0.06] overflow-hidden flex items-center justify-center">
                    {mod.coverDataUrl ? (
                      <img
                        src={mod.coverDataUrl}
                        alt={mod.title}
                        className="w-full h-full object-cover"
                      />
                    ) : (
                      <CategoryIcon category={mod.category} className="w-10 h-10 text-zinc-600" />
                    )}

                    {/* Top-left Category Badge */}
                    <span
                      className={`absolute top-2.5 left-2.5 px-2 py-0.5 rounded bg-black/80 border text-[10px] font-medium backdrop-blur-xs ${
                        mod.modKind === 'multiplayer'
                          ? 'bg-rose-500/20 text-rose-200 border-rose-500/40'
                          : cat.badgeClass
                      }`}
                    >
                      {mod.modKind === 'multiplayer' ? 'Multiplayer VR (.pak)' : cat.shortLabel}
                    </span>

                    {/* Top-right Official / Language Badges */}
                    <div className="absolute top-2.5 right-2.5 flex items-center gap-1">
                      {mod.courseLang && (
                        <span className="px-2 py-0.5 rounded bg-black/80 border border-white/15 text-[10px] font-mono text-zinc-100">
                          {mod.courseLang === 'en' ? 'EN' : 'PT-BR'}
                        </span>
                      )}
                      {mod.isOfficial && (
                        <span className="px-2 py-0.5 rounded bg-black/80 border border-[#ff4d2e]/50 text-[10px] font-mono font-semibold text-[#ff7860]">
                          OFICIAL
                        </span>
                      )}
                    </div>

                    {/* Screenshot count badge */}
                    {mod.screenshots && mod.screenshots.length > 1 && (
                      <span className="absolute bottom-2 right-2 px-2 py-0.5 rounded bg-black/75 border border-white/15 text-[10px] font-mono text-zinc-300">
                        {mod.screenshots.length} prints
                      </span>
                    )}
                  </div>

                  {/* Card Body */}
                  <div className="p-4 flex-1 flex flex-col justify-between gap-3">
                    <div className="space-y-1.5">
                      <h3 className="text-sm font-semibold text-zinc-100 line-clamp-1">
                        {mod.title}
                      </h3>
                      <p className="text-xs text-zinc-400 line-clamp-2 leading-relaxed">
                        {mod.summary}
                      </p>
                    </div>

                    <div className="space-y-2.5">
                      <div className="flex items-center justify-between text-[10px] font-mono text-zinc-500">
                        <span className="text-zinc-400 truncate max-w-[160px]">
                          {mod.authorName}
                        </span>
                        <span>
                          v{mod.modVersion}
                          {mod.fileSizeBytes > 0 ? ` · ${formatBytesCompact(mod.fileSizeBytes)}` : ''}
                        </span>
                      </div>

                      {/* Bottom Metrics Bar: Stars · Comments · Downloads */}
                      <div className="pt-2.5 border-t border-white/[0.06] flex items-center justify-between text-[11px] font-mono text-zinc-400">
                        <span className="inline-flex items-center gap-1">
                          <Star
                            className={`w-3.5 h-3.5 ${
                              mod.ratingCount > 0
                                ? 'text-amber-400 fill-amber-400'
                                : 'text-zinc-600'
                            }`}
                          />
                          <span className="text-zinc-200">
                            {mod.ratingCount > 0 ? mod.ratingAvg.toFixed(1) : '—'}
                          </span>
                          {mod.ratingCount > 0 && (
                            <span className="text-zinc-500">({mod.ratingCount})</span>
                          )}
                        </span>

                        <div className="flex items-center gap-3">
                          <span className="inline-flex items-center gap-1">
                            <MessageSquare className="w-3.5 h-3.5 text-zinc-500" />
                            <span>{mod.commentCount}</span>
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Download className="w-3.5 h-3.5 text-zinc-500" />
                            <span>{mod.downloads}</span>
                          </span>
                        </div>
                      </div>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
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
