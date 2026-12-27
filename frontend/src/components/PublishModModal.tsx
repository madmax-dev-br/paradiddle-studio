import React, { useState } from 'react';
import {
  Check,
  ImagePlus,
  Loader2,
  Package,
  ShieldCheck,
  Upload,
  X,
} from 'lucide-react';
import { User } from '../firebase/config';
import { extractFunctionError } from '../firebase/communityService';
import {
  ALL_MOD_CATEGORIES,
  compressModScreenshotToWebp,
  MAX_MOD_SCREENSHOTS,
  MAX_MOD_UPLOAD_BYTES,
  MOD_CATEGORY_META,
  ModCategory,
  ModPlatform,
  publishCommunityMod,
} from '../firebase/modsService';
import { formatBytesCompact } from '../utils/localMediaStore';
import { ImageCropModal } from './ImageCropModal';

interface PublishModModalProps {
  isOpen: boolean;
  onClose: () => void;
  user: User | null;
  onRequireAuth: () => void;
  onPublished: (modId: string) => void;
}

export const PublishModModal: React.FC<PublishModModalProps> = ({
  isOpen,
  onClose,
  user,
  onRequireAuth,
  onPublished,
}) => {
  const [title, setTitle] = useState('');
  const [modVersion, setModVersion] = useState('1.0.0');
  const [category, setCategory] = useState<ModCategory>('pak_env');
  const [platforms, setPlatforms] = useState<ModPlatform[]>(['quest', 'pcvr']);
  const [installSubfolder, setInstallSubfolder] = useState('');
  const [summary, setSummary] = useState('');
  const [description, setDescription] = useState('');
  const [file, setFile] = useState<File | null>(null);
  const [coverDataUrl, setCoverDataUrl] = useState('');
  const [coverCropFile, setCoverCropFile] = useState<File | null>(null);
  const [screenshots, setScreenshots] = useState<string[]>([]);
  const [compressingShots, setCompressingShots] = useState(false);

  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState<{ pct: number; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [doneId, setDoneId] = useState<string | null>(null);

  if (!isOpen) return null;

  const togglePlatform = (p: ModPlatform) => {
    setPlatforms((prev) => {
      if (prev.includes(p)) {
        if (prev.length <= 1) return prev;
        return prev.filter((item) => item !== p);
      }
      return ['quest', 'pcvr'].filter((x): x is ModPlatform => x === p || prev.includes(x as ModPlatform));
    });
  };

  const handleFileChange = (picked: File | null) => {
    setError(null);
    if (!picked) {
      setFile(null);
      return;
    }
    if (!/\.(pak|zip|json|rlrr|pdf)$/i.test(picked.name)) {
      setError('Formato não suportado. Envie .pak, .zip, .json, .rlrr ou .pdf.');
      return;
    }
    if (picked.size > MAX_MOD_UPLOAD_BYTES) {
      setError(`Arquivo muito grande (${formatBytesCompact(picked.size)}). Limite máximo: 80 MB.`);
      return;
    }
    setFile(picked);
    if (!installSubfolder) {
      const clean = picked.name
        .replace(/\.[^.]+$/, '')
        .replace(/[^A-Za-z0-9_-]+/g, '_')
        .slice(0, 48);
      setInstallSubfolder(clean);
    }
  };

  const resetForm = () => {
    setTitle('');
    setModVersion('1.0.0');
    setCategory('pak_env');
    setPlatforms(['quest', 'pcvr']);
    setInstallSubfolder('');
    setSummary('');
    setDescription('');
    setFile(null);
    setCoverDataUrl('');
    setCoverCropFile(null);
    setScreenshots([]);
    setProgress(null);
    setError(null);
    setDoneId(null);
  };

  const handleAddScreenshots = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    setError(null);
    const remaining = MAX_MOD_SCREENSHOTS - screenshots.length;
    if (remaining <= 0) {
      setError(`Limite máximo de ${MAX_MOD_SCREENSHOTS} prints atingido.`);
      return;
    }
    const picked = Array.from(files).slice(0, remaining);
    setCompressingShots(true);
    try {
      const compressed: string[] = [];
      for (const f of picked) {
        if (!f.type.startsWith('image/')) continue;
        const webp = await compressModScreenshotToWebp(f);
        compressed.push(webp);
      }
      setScreenshots((prev) => [...prev, ...compressed].slice(0, MAX_MOD_SCREENSHOTS));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Falha ao processar print do mod.');
    } finally {
      setCompressingShots(false);
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireAuth();
      return;
    }
    if (!title.trim() || !summary.trim()) {
      setError('Preencha título e resumo do mod.');
      return;
    }
    if (!file) {
      setError('Selecione o arquivo do mod (.pak, .zip, .json, .rlrr ou .pdf).');
      return;
    }

    setBusy(true);
    setError(null);
    setProgress({ pct: 5, label: 'Iniciando publicação...' });

    try {
      const { modId } = await publishCommunityMod({
        title: title.trim(),
        summary: summary.trim(),
        description: description.trim(),
        category,
        platforms,
        modVersion: modVersion.trim() || '1.0.0',
        installSubfolder: installSubfolder.trim() || title.trim(),
        coverDataUrl,
        screenshots,
        file,
        onProgress: (pct, label) => setProgress({ pct, label }),
      });
      setDoneId(modId);
      onPublished(modId);
    } catch (err) {
      setError(extractFunctionError(err, 'Não foi possível publicar o mod.').message);
    } finally {
      setBusy(false);
    }
  };

  const catMeta = MOD_CATEGORY_META[category];

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 backdrop-blur-sm p-4">
      <div className="w-full max-w-2xl bg-[#111114] border border-white/[0.1] rounded-xl shadow-2xl overflow-hidden flex flex-col max-h-[92vh]">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-white/[0.07]">
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-[#ff4d2e]" />
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">Publicar Mod / Pacote VR</h2>
              <p className="text-[11px] text-zinc-500">
                Envie ambientes .pak, kits customizados, baquetas, layouts ou partituras PDF para instalar via Quest Sync.
              </p>
            </div>
          </div>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              if (doneId) resetForm();
              onClose();
            }}
            className="p-1.5 rounded-md text-zinc-400 hover:text-white hover:bg-white/[0.06] disabled:opacity-35"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {doneId ? (
          <div className="p-7 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-emerald-500/15 border border-emerald-500/35 flex items-center justify-center mx-auto">
              <Check className="w-6 h-6 text-emerald-400" />
            </div>
            <div>
              <h3 className="text-base font-semibold text-zinc-100">Mod publicado!</h3>
              <p className="text-xs text-zinc-400 mt-1">
                <b>{title}</b> já está disponível na aba Mods do site e no instalador nativo Rust para Quest 2 / 3 / 3S e PCVR.
              </p>
            </div>
            <button
              type="button"
              onClick={() => {
                resetForm();
                onClose();
              }}
              className="px-4 py-2 rounded-md bg-zinc-100 hover:bg-white text-zinc-950 text-xs font-semibold"
            >
              Fechar
            </button>
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="p-5 overflow-y-auto space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-[148px_1fr] gap-4">
              {/* Cover Upload */}
              <div className="space-y-2">
                <label className="group relative block w-[148px] h-[148px] rounded-lg overflow-hidden border border-white/[0.12] bg-[#09090b] cursor-pointer">
                  <input
                    type="file"
                    accept="image/png,image/jpeg,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      if (f) setCoverCropFile(f);
                      e.target.value = '';
                    }}
                  />
                  {coverDataUrl ? (
                    <img src={coverDataUrl} alt="Capa do mod" className="w-full h-full object-cover" />
                  ) : (
                    <div className="w-full h-full flex flex-col items-center justify-center gap-1.5 text-zinc-500 p-3 text-center">
                      <ImagePlus className="w-5 h-5" />
                      <span className="text-[10px]">Capa do mod (opcional)</span>
                    </div>
                  )}
                  <div className="absolute inset-0 bg-black/60 opacity-0 group-hover:opacity-100 transition flex items-center justify-center text-[11px] text-white font-medium">
                    {coverDataUrl ? 'Trocar capa' : 'Subir imagem'}
                  </div>
                </label>
              </div>

              {/* Metadata Fields */}
              <div className="space-y-2.5">
                <div className="grid grid-cols-1 sm:grid-cols-[1fr_92px] gap-2.5">
                  <div>
                    <label className="flex justify-between text-[10px] uppercase tracking-wider text-zinc-500 mb-1">
                      <span>Nome do Mod *</span>
                      <span className="font-mono">{title.length}/80</span>
                    </label>
                    <input
                      required
                      maxLength={80}
                      value={title}
                      onChange={(e) => setTitle(e.target.value)}
                      placeholder="Ex: Studio Neon Arena"
                      className="w-full px-2.5 py-1.5 rounded-md bg-[#09090b] border border-white/[0.09] text-xs text-zinc-100 focus:border-white/30 focus:outline-none"
                    />
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-zinc-500 mb-1">
                      Versão
                    </label>
                    <input
                      maxLength={24}
                      value={modVersion}
                      onChange={(e) => setModVersion(e.target.value)}
                      placeholder="1.0.0"
                      className="w-full px-2.5 py-1.5 rounded-md bg-[#09090b] border border-white/[0.09] text-xs font-mono text-zinc-100 focus:border-white/30 focus:outline-none"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-zinc-500 mb-1">
                      Categoria *
                    </label>
                    <select
                      value={category}
                      onChange={(e) => setCategory(e.target.value as ModCategory)}
                      className="w-full px-2.5 py-1.5 rounded-md bg-[#09090b] border border-white/[0.09] text-xs text-zinc-100 focus:border-white/30 focus:outline-none"
                    >
                      {ALL_MOD_CATEGORIES.map((c) => (
                        <option key={c} value={c}>
                          {MOD_CATEGORY_META[c].label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-[10px] uppercase tracking-wider text-zinc-500 mb-1">
                      Pasta de destino ({catMeta.targetFolder})
                    </label>
                    <input
                      maxLength={64}
                      value={installSubfolder}
                      onChange={(e) => setInstallSubfolder(e.target.value)}
                      placeholder="Ex: Studio_Neon_Arena"
                      className="w-full px-2.5 py-1.5 rounded-md bg-[#09090b] border border-white/[0.09] text-xs font-mono text-zinc-100 focus:border-white/30 focus:outline-none"
                    />
                  </div>
                </div>

                <div>
                  <label className="block text-[10px] uppercase tracking-wider text-zinc-500 mb-1">
                    Plataformas compatíveis
                  </label>
                  <div className="grid grid-cols-2 gap-2">
                    {(
                      [
                        ['quest', 'Meta Quest 2 / 3 / 3S'],
                        ['pcvr', 'PCVR (Steam / Windows)'],
                      ] as const
                    ).map(([id, label]) => {
                      const active = platforms.includes(id);
                      return (
                        <label
                          key={id}
                          className={`flex items-center gap-2 px-2.5 py-1.5 rounded-md border text-[11px] cursor-pointer select-none transition ${
                            active
                              ? 'bg-zinc-100 text-zinc-950 border-zinc-100 font-semibold'
                              : 'bg-[#09090b] border-white/[0.09] text-zinc-400 hover:text-zinc-200'
                          }`}
                        >
                          <input
                            type="checkbox"
                            checked={active}
                            onChange={() => togglePlatform(id)}
                            className="accent-[#ff4d2e] w-3 h-3"
                          />
                          <span>{label}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              </div>
            </div>

            {/* File Picker */}
            <div className="rounded-lg bg-[#09090b] border border-white/[0.09] p-3.5 flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-2.5 min-w-0">
                <Upload className={`w-4 h-4 shrink-0 ${file ? 'text-emerald-400' : 'text-zinc-500'}`} />
                <div className="min-w-0">
                  <div className="text-xs font-medium text-zinc-200 truncate">
                    {file
                      ? `${file.name} (${formatBytesCompact(file.size)})`
                      : `Selecione o arquivo (${catMeta.acceptHint})`}
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    Instalação automática em <span className="font-mono text-zinc-400">{catMeta.targetFolder}</span> · Máximo 80 MB
                  </div>
                </div>
              </div>
              <label className="px-3 py-1.5 rounded-md bg-zinc-100 hover:bg-white text-zinc-950 text-[11px] font-semibold cursor-pointer shrink-0 transition">
                <input
                  type="file"
                  accept=".pak,.zip,.json,.rlrr,.pdf"
                  className="hidden"
                  onChange={(e) => {
                    handleFileChange(e.target.files?.[0] || null);
                    e.target.value = '';
                  }}
                />
                {file ? 'Trocar arquivo' : 'Escolher arquivo'}
              </label>
            </div>

            {/* Up to 5 Compressed Preview Screenshots */}
            <div className="rounded-lg bg-[#09090b] border border-white/[0.09] p-3.5 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <div className="text-xs font-medium text-zinc-200">
                    Prints / Fotos do Mod ({screenshots.length}/{MAX_MOD_SCREENSHOTS})
                  </div>
                  <div className="text-[10px] text-zinc-500">
                    Opcional — até 5 imagens comprimidas automaticamente em WebP para exibir na página de detalhes.
                  </div>
                </div>
                {screenshots.length < MAX_MOD_SCREENSHOTS && (
                  <label className="px-2.5 py-1.5 rounded-md bg-[#18181c] hover:bg-[#222228] border border-white/[0.1] text-zinc-200 text-[11px] font-medium cursor-pointer shrink-0 transition">
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp"
                      multiple
                      disabled={compressingShots || busy}
                      className="hidden"
                      onChange={(e) => {
                        void handleAddScreenshots(e.target.files);
                        e.target.value = '';
                      }}
                    />
                    {compressingShots ? 'Comprimindo...' : '+ Adicionar prints'}
                  </label>
                )}
              </div>

              {screenshots.length > 0 && (
                <div className="grid grid-cols-3 sm:grid-cols-5 gap-2">
                  {screenshots.map((src, idx) => (
                    <div
                      key={idx}
                      className="relative aspect-video rounded-md overflow-hidden border border-white/15 bg-black group"
                    >
                      <img src={src} alt={`Print ${idx + 1}`} className="w-full h-full object-cover" />
                      <button
                        type="button"
                        onClick={() =>
                          setScreenshots((prev) => prev.filter((_, i) => i !== idx))
                        }
                        className="absolute top-1 right-1 p-0.5 rounded bg-black/80 text-zinc-200 hover:text-rose-400"
                        title="Remover print"
                      >
                        <X className="w-3 h-3" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div>
              <label className="flex justify-between text-[10px] uppercase tracking-wider text-zinc-500 mb-1">
                <span>Resumo curto *</span>
                <span className="font-mono">{summary.length}/160</span>
              </label>
              <input
                required
                maxLength={160}
                value={summary}
                onChange={(e) => setSummary(e.target.value)}
                placeholder="Ex: Palco cyberpunk com iluminação reativa para Meta Quest 3 e PCVR."
                className="w-full px-2.5 py-1.5 rounded-md bg-[#09090b] border border-white/[0.09] text-xs text-zinc-100 focus:border-white/30 focus:outline-none"
              />
            </div>

            <div>
              <label className="flex justify-between text-[10px] uppercase tracking-wider text-zinc-500 mb-1">
                <span>Descrição / Instruções (opcional)</span>
                <span className="font-mono">{description.length}/800</span>
              </label>
              <textarea
                rows={3}
                maxLength={800}
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Detalhe o que o mod adiciona, compatibilidade e como ativar em Loadouts → Mods no Paradiddle VR..."
                className="w-full px-2.5 py-1.5 rounded-md bg-[#09090b] border border-white/[0.09] text-xs text-zinc-100 focus:border-white/30 focus:outline-none resize-none"
              />
            </div>

            {busy && progress && (
              <div className="rounded-lg bg-[#09090b] border border-white/[0.09] p-3 space-y-1.5">
                <div className="flex items-center justify-between text-[11px]">
                  <span className="flex items-center gap-2 text-zinc-200">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#ff4d2e]" />
                    {progress.label}
                  </span>
                  <span className="font-mono text-zinc-400">{progress.pct}%</span>
                </div>
                <div className="w-full h-1.5 rounded-full bg-zinc-800 overflow-hidden">
                  <div
                    className="h-full bg-[#ff4d2e] transition-all duration-200"
                    style={{ width: `${Math.max(5, progress.pct)}%` }}
                  />
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-md bg-rose-500/10 border border-rose-500/30 px-3 py-2 text-xs text-rose-300">
                {error}
              </div>
            )}

            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/[0.06]">
              <span className="inline-flex items-center gap-1.5 text-[10px] text-zinc-400">
                <ShieldCheck className="w-3 h-3 text-emerald-500/80" />
                Moderação automática PT/EN + validação de arquivo + SafeSearch
              </span>
              <div className="flex gap-2">
                <button
                  type="button"
                  disabled={busy}
                  onClick={onClose}
                  className="px-3.5 py-1.5 rounded-md text-xs text-zinc-400 hover:text-zinc-100 disabled:opacity-40"
                >
                  Fechar
                </button>
                <button
                  type="submit"
                  disabled={busy || !file}
                  className="flex items-center gap-1.5 px-4 py-1.5 rounded-md bg-[#ff4d2e] hover:bg-[#ff5e42] text-white text-xs font-semibold transition disabled:opacity-40"
                >
                  {busy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Package className="w-3.5 h-3.5" />}
                  {busy ? 'Enviando...' : 'Publicar mod'}
                </button>
              </div>
            </div>
          </form>
        )}
      </div>

      <ImageCropModal
        file={coverCropFile}
        title="Editar capa do mod"
        shape="square"
        outputSize={400}
        maxBytes={45 * 1024}
        confirmLabel="Salvar"
        onClose={() => setCoverCropFile(null)}
        onConfirm={(dataUrl) => {
          setCoverDataUrl(dataUrl);
          setCoverCropFile(null);
        }}
      />
    </div>
  );
};
