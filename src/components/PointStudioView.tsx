import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ImagePlus,
  Loader2,
  Play,
  RotateCcw,
  Trash2,
  Undo2,
} from 'lucide-react';
import type {
  AppSettings,
  ColorEngineMode,
  ColorStylePreset,
  MangaNinjaParams,
  MangaSeries,
  PointMatch,
} from '../types/manga';
import { DEFAULT_MANGANINJA_PARAMS, STYLE_PRESETS } from '../types/manga';
import { colorizeMangaPage, sampleColorAtPoint } from '../engine/mangaColorizer';
import { fileToDataUrl } from '../lib/importer';
import { ComparisonSlider } from './ComparisonSlider';

interface PointStudioViewProps {
  mangas: MangaSeries[];
  settings: AppSettings;
  initialSelection: {
    mangaId: string;
    chapterId: string;
    pageId: string;
  } | null;
  onSaveColoredPage: (
    mangaId: string,
    chapterId: string,
    pageId: string,
    coloredUrl: string,
    points: PointMatch[],
    referenceUrl?: string,
    coloredBy?: ColorEngineMode
  ) => void;
}

export const PointStudioView: React.FC<PointStudioViewProps> = ({
  mangas,
  settings,
  initialSelection,
  onSaveColoredPage,
}) => {
  const [selectedMangaId, setSelectedMangaId] = useState<string>(
    initialSelection?.mangaId || mangas[0]?.id || ''
  );
  const selectedManga = useMemo(
    () => mangas.find((m) => m.id === selectedMangaId) ?? mangas[0],
    [mangas, selectedMangaId]
  );

  const [selectedChapterId, setSelectedChapterId] = useState<string>(
    initialSelection?.chapterId || selectedManga?.chapters[0]?.id || ''
  );
  const selectedChapter = useMemo(
    () =>
      selectedManga?.chapters.find((c) => c.id === selectedChapterId) ??
      selectedManga?.chapters[0],
    [selectedManga, selectedChapterId]
  );

  const [selectedPageId, setSelectedPageId] = useState<string>(
    initialSelection?.pageId || selectedChapter?.pages[0]?.id || ''
  );
  const selectedPage = useMemo(
    () =>
      selectedChapter?.pages.find((p) => p.id === selectedPageId) ??
      selectedChapter?.pages[0],
    [selectedChapter, selectedPageId]
  );

  const [referenceUrl, setReferenceUrl] = useState<string>(
    selectedManga?.referenceUrl || selectedManga?.coverUrl || ''
  );
  const [params, setParams] = useState<MangaNinjaParams>(
    selectedManga?.params || DEFAULT_MANGANINJA_PARAMS
  );
  const [points, setPoints] = useState<PointMatch[]>(selectedPage?.points || []);
  const [pendingRefPoint, setPendingRefPoint] = useState<{
    x: number;
    y: number;
    hex: string;
  } | null>(null);

  const [previewUrl, setPreviewUrl] = useState<string | null>(
    selectedPage?.coloredUrl || null
  );
  const [studioEngine, setStudioEngine] = useState<ColorEngineMode>(
    settings.engineMode
  );
  const [lastColoredBy, setLastColoredBy] = useState<ColorEngineMode | undefined>(
    selectedPage?.coloredBy
  );
  const [isRunning, setIsRunning] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (initialSelection) {
      setSelectedMangaId(initialSelection.mangaId);
      setSelectedChapterId(initialSelection.chapterId);
      setSelectedPageId(initialSelection.pageId);
    }
  }, [initialSelection]);

  useEffect(() => {
    if (selectedManga) {
      setReferenceUrl(selectedManga.referenceUrl || selectedManga.coverUrl);
      setParams(selectedManga.params);
    }
  }, [selectedManga?.id]);

  useEffect(() => {
    if (selectedPage) {
      setPoints(selectedPage.points || []);
      setPreviewUrl(selectedPage.coloredUrl || null);
      setPendingRefPoint(null);
      setSavedNotice(false);
      setError(null);
    }
  }, [selectedPage?.id]);

  const handleRefClick = async (e: React.MouseEvent<HTMLDivElement>) => {
    if (!referenceUrl) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const sampled = await sampleColorAtPoint(referenceUrl, x, y);
    setPendingRefPoint({ x, y, hex: sampled.hex });
  };

  const handleTargetClick = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!pendingRefPoint) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = Math.max(0, Math.min(1, (e.clientX - rect.left) / rect.width));
    const y = Math.max(0, Math.min(1, (e.clientY - rect.top) / rect.height));
    const newMatch: PointMatch = {
      id: `pt-${Date.now()}`,
      refX: pendingRefPoint.x,
      refY: pendingRefPoint.y,
      targetX: x,
      targetY: y,
      sampledHex: pendingRefPoint.hex,
    };
    setPoints((prev) => [...prev, newMatch]);
    setPendingRefPoint(null);
    setSavedNotice(false);
  };

  const handleRunColorize = async () => {
    if (!selectedPage) return;
    setIsRunning(true);
    setError(null);
    setSavedNotice(false);
    try {
      const res = await colorizeMangaPage(selectedPage.originalUrl, {
        referenceUrl: referenceUrl || undefined,
        params,
        points,
        engineMode: studioEngine,
        cloudAiResolution: settings.cloudAiResolution,
        binitdoxServerUrl: settings.binitdoxServerUrl,
        fjSuperResolution: settings.fjSuperResolution,
        fileName: selectedPage.name,
      });
      setPreviewUrl(res.coloredUrl);
      setLastColoredBy(res.coloredBy);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Ranglash vaqtida xatolik yuz berdi."
      );
    } finally {
      setIsRunning(false);
    }
  };

  const handleSaveResult = () => {
    if (!selectedManga || !selectedChapter || !selectedPage || !previewUrl) return;
    onSaveColoredPage(
      selectedManga.id,
      selectedChapter.id,
      selectedPage.id,
      previewUrl,
      points,
      referenceUrl || undefined,
      lastColoredBy
    );
    setSavedNotice(true);
  };

  if (!selectedManga || !selectedChapter || !selectedPage) {
    return (
      <div className="mx-auto max-w-[1400px] px-6 py-16 text-center text-zinc-400">
        Nuqtali studiyadan foydalanish uchun avval manga import qiling.
      </div>
    );
  }

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-8 space-y-8">
      {/* Header & Page Picker */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-zinc-50">
            MangaNinja nuqtali studiyasi
          </h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            Avval chapdagi referens rasmidan rang nuqtasini bosing, so‘ng o‘ngdagi manga sahifasida o‘sha rang tushadigan joyni belgilang.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            value={selectedManga.id}
            onChange={(e) => {
              const m = mangas.find((item) => item.id === e.target.value);
              if (!m) return;
              setSelectedMangaId(m.id);
              const ch = m.chapters[0];
              if (ch) {
                setSelectedChapterId(ch.id);
                setSelectedPageId(ch.pages[0]?.id || '');
              }
            }}
            className="rounded-lg border border-white/[0.1] bg-[#121216] px-3 py-2 text-xs font-medium text-zinc-100 focus:border-rose-500 focus:outline-none"
          >
            {mangas.map((m) => (
              <option key={m.id} value={m.id}>
                {m.title}
              </option>
            ))}
          </select>

          <select
            value={selectedChapter.id}
            onChange={(e) => {
              const ch = selectedManga.chapters.find((c) => c.id === e.target.value);
              if (!ch) return;
              setSelectedChapterId(ch.id);
              setSelectedPageId(ch.pages[0]?.id || '');
            }}
            className="rounded-lg border border-white/[0.1] bg-[#121216] px-3 py-2 text-xs font-medium text-zinc-100 focus:border-rose-500 focus:outline-none"
          >
            {selectedManga.chapters.map((ch) => (
              <option key={ch.id} value={ch.id}>
                {ch.title}
              </option>
            ))}
          </select>

          <select
            value={selectedPage.id}
            onChange={(e) => setSelectedPageId(e.target.value)}
            className="rounded-lg border border-white/[0.1] bg-[#121216] px-3 py-2 text-xs font-mono tabular-nums text-zinc-100 focus:border-rose-500 focus:outline-none"
          >
            {selectedChapter.pages.map((p) => (
              <option key={p.id} value={p.id}>
                Sahifa #{p.index + 1}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Interactive Dual Canvas: Reference + Target Manga Page */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Reference Image Canvas */}
        <div className="lg:col-span-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                1. Referens rasmi
              </h2>
              <p className="text-xs text-zinc-400">
                {pendingRefPoint
                  ? "Endi o'ngdagi sahifadan mos joyni bosing"
                  : 'Rang olish uchun nuqta bosing'}
              </p>
            </div>
            <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] px-2.5 py-1.5 text-xs text-zinc-300 hover:bg-white/[0.06] cursor-pointer">
              <ImagePlus className="h-3.5 w-3.5" />
              <span>Yuklash</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={async (e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const url = await fileToDataUrl(file);
                  setReferenceUrl(url);
                }}
              />
            </label>
          </div>

          <div
            onClick={handleRefClick}
            className={`relative overflow-hidden rounded-xl border bg-zinc-950 cursor-crosshair select-none ${
              !pendingRefPoint ? 'border-rose-500/60' : 'border-white/[0.1]'
            }`}
          >
            {referenceUrl ? (
              <img
                src={referenceUrl}
                alt="Referens"
                referrerPolicy="no-referrer"
                draggable={false}
                className="block w-full h-auto"
              />
            ) : (
              <div className="flex aspect-[3/4] items-center justify-center text-xs text-zinc-500">
                Referens rasmini yuklang
              </div>
            )}

            {points.map((pt, i) => (
              <div
                key={pt.id}
                style={{
                  left: `${pt.refX * 100}%`,
                  top: `${pt.refY * 100}%`,
                  backgroundColor: pt.sampledHex || '#E11D48',
                }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-[11px] font-mono font-bold text-white shadow-md"
              >
                {i + 1}
              </div>
            ))}

            {pendingRefPoint && (
              <div
                style={{
                  left: `${pendingRefPoint.x * 100}%`,
                  top: `${pendingRefPoint.y * 100}%`,
                  backgroundColor: pendingRefPoint.hex,
                }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex h-7 w-7 items-center justify-center rounded-full border-2 border-white text-[11px] font-mono font-bold text-white shadow-lg ring-4 ring-rose-500/40"
              >
                {points.length + 1}
              </div>
            )}
          </div>
        </div>

        {/* Target Manga Page Canvas */}
        <div className="lg:col-span-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-4 space-y-3">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-sm font-semibold text-zinc-100">
                2. Qora-oq manga sahifasi
              </h2>
              <p className="text-xs text-zinc-400">
                {pendingRefPoint
                  ? 'Tanlangan rang tushadigan qismni bosing'
                  : 'Avval chapdagi referensdan rang tanlang'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={points.length === 0 && !pendingRefPoint}
                onClick={() => {
                  if (pendingRefPoint) {
                    setPendingRefPoint(null);
                  } else {
                    setPoints((prev) => prev.slice(0, -1));
                  }
                }}
                title="Oxirgi nuqtani bekor qilish"
                className="rounded-lg border border-white/[0.1] p-1.5 text-zinc-300 hover:bg-white/[0.06] disabled:opacity-35 cursor-pointer"
              >
                <Undo2 className="h-3.5 w-3.5" />
              </button>
              <button
                type="button"
                disabled={points.length === 0}
                onClick={() => {
                  setPoints([]);
                  setPendingRefPoint(null);
                }}
                title="Barcha nuqtalarni tozalash"
                className="rounded-lg border border-white/[0.1] p-1.5 text-zinc-300 hover:text-rose-400 disabled:opacity-35 cursor-pointer"
              >
                <Trash2 className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          <div
            onClick={handleTargetClick}
            className={`relative overflow-hidden rounded-xl border bg-zinc-950 select-none ${
              pendingRefPoint
                ? 'border-rose-500 cursor-crosshair'
                : 'border-white/[0.1] cursor-default'
            }`}
          >
            <img
              src={selectedPage.originalUrl}
              alt={selectedPage.name}
              referrerPolicy="no-referrer"
              draggable={false}
              className="block w-full h-auto"
            />
            {points.map((pt, i) => (
              <div
                key={pt.id}
                style={{
                  left: `${pt.targetX * 100}%`,
                  top: `${pt.targetY * 100}%`,
                  backgroundColor: pt.sampledHex || '#E11D48',
                }}
                className="pointer-events-none absolute -translate-x-1/2 -translate-y-1/2 flex h-6 w-6 items-center justify-center rounded-full border-2 border-white text-[11px] font-mono font-bold text-white shadow-md"
              >
                {i + 1}
              </div>
            ))}
          </div>
        </div>

        {/* MangaNinja Parameters & Action Panel */}
        <div className="lg:col-span-4 rounded-2xl border border-white/[0.08] bg-[#121216] p-5 space-y-5">
          <div>
            <h2 className="text-sm font-semibold text-zinc-100">
              3. Ranglash dvigateli va sozlamalar
            </h2>
            <p className="mt-0.5 text-xs text-zinc-400">
              Bog‘langan nuqtalar: <span className="font-mono tabular-nums text-zinc-200">{points.length}</span> ta
            </p>
          </div>

          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-300">
              Ranglash dvigateli
            </label>
            <select
              value={studioEngine}
              onChange={(e) => setStudioEngine(e.target.value as ColorEngineMode)}
              className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            >
              <option value="cloud-ai">
                Sharky172 AI — Avtomatik neyron tarmoq ({settings.cloudAiResolution}px)
              </option>
              <option value="binitdox">
                BinitDOX / FJ GPU — Tashqi PyTorch serveri
              </option>
              <option value="local">
                Ichki rejim — Nuqtali va referens palitrasi
              </option>
            </select>
          </div>

          {/* Style selector */}
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-zinc-300">
              Palitra rejimi
            </label>
            <select
              value={params.style}
              onChange={(e) =>
                setParams((p) => ({
                  ...p,
                  style: e.target.value as ColorStylePreset,
                }))
              }
              className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] px-3 py-2 text-sm text-zinc-100 focus:border-rose-500 focus:outline-none"
            >
              {(Object.keys(STYLE_PRESETS) as ColorStylePreset[]).map((k) => (
                <option key={k} value={k}>
                  {STYLE_PRESETS[k].label}
                </option>
              ))}
            </select>
          </div>

          {/* Guidance sliders matching MangaNinja's exact parameters */}
          <div className="space-y-4">
            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-zinc-300">Referens kuchi (guidance_scale_ref)</span>
                <span className="font-mono tabular-nums text-zinc-200">
                  {params.guidanceScaleRef}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={15}
                value={params.guidanceScaleRef}
                onChange={(e) =>
                  setParams((p) => ({
                    ...p,
                    guidanceScaleRef: Number(e.target.value),
                  }))
                }
                className="w-full accent-rose-600 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-zinc-300">Nuqta kuchi (guidance_scale_point)</span>
                <span className="font-mono tabular-nums text-zinc-200">
                  {params.guidanceScalePoint}
                </span>
              </div>
              <input
                type="range"
                min={1}
                max={20}
                value={params.guidanceScalePoint}
                onChange={(e) =>
                  setParams((p) => ({
                    ...p,
                    guidanceScalePoint: Number(e.target.value),
                  }))
                }
                className="w-full accent-rose-600 cursor-pointer"
              />
            </div>

            <div>
              <div className="flex justify-between text-xs mb-1">
                <span className="text-zinc-300">Silliqlash qadamlari (denoise_steps)</span>
                <span className="font-mono tabular-nums text-zinc-200">
                  {params.denoiseSteps}
                </span>
              </div>
              <input
                type="range"
                min={10}
                max={50}
                step={2}
                value={params.denoiseSteps}
                onChange={(e) =>
                  setParams((p) => ({
                    ...p,
                    denoiseSteps: Number(e.target.value),
                  }))
                }
                className="w-full accent-rose-600 cursor-pointer"
              />
            </div>
          </div>

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={params.isLineart}
                onChange={(e) =>
                  setParams((p) => ({ ...p, isLineart: e.target.checked }))
                }
                className="h-3.5 w-3.5 accent-rose-600"
              />
              <span>Chizma rejimi (is_lineart)</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-zinc-300 cursor-pointer">
              <input
                type="checkbox"
                checked={params.preserveSpeechBubbles}
                onChange={(e) =>
                  setParams((p) => ({
                    ...p,
                    preserveSpeechBubbles: e.target.checked,
                  }))
                }
                className="h-3.5 w-3.5 accent-rose-600"
              />
              <span>Suhbat pufakchalarini oq saqlash</span>
            </label>
          </div>

          {/* Matched Points List */}
          {points.length > 0 && (
            <div className="border-t border-white/[0.08] pt-3 space-y-1.5 max-h-36 overflow-y-auto">
              {points.map((pt, idx) => (
                <div
                  key={pt.id}
                  className="flex items-center justify-between text-xs text-zinc-300"
                >
                  <div className="flex items-center gap-2">
                    <span
                      style={{ backgroundColor: pt.sampledHex || '#E11D48' }}
                      className="h-3.5 w-3.5 rounded-sm border border-white/25"
                    />
                    <span className="font-mono tabular-nums">
                      #{idx + 1} · {pt.sampledHex}
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      setPoints((prev) => prev.filter((item) => item.id !== pt.id))
                    }
                    className="text-zinc-500 hover:text-rose-400 cursor-pointer"
                  >
                    Olib tashlash
                  </button>
                </div>
              ))}
            </div>
          )}

          {error && (
            <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
              {error}
            </div>
          )}

          <div className="flex flex-col gap-2.5 pt-2">
            <button
              type="button"
              onClick={handleRunColorize}
              disabled={isRunning}
              className="w-full inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-4 py-3 text-sm font-semibold text-white transition-colors hover:bg-rose-500 disabled:opacity-50 cursor-pointer"
            >
              {isRunning ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>Ranglanmoqda...</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  <span>Ranglashni bajarish</span>
                </>
              )}
            </button>

            {previewUrl && (
              <button
                type="button"
                onClick={handleSaveResult}
                className="w-full inline-flex items-center justify-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.04] px-4 py-2.5 text-sm font-medium text-zinc-100 hover:bg-white/[0.08] cursor-pointer"
              >
                {savedNotice ? (
                  <>
                    <Check className="h-4 w-4 text-emerald-400" />
                    <span>Kutubxonaga saqlandi</span>
                  </>
                ) : (
                  <>
                    <RotateCcw className="h-4 w-4" />
                    <span>Natijani sahifaga saqlash</span>
                  </>
                )}
              </button>
            )}
          </div>
        </div>
      </div>

      {/* Live Before/After Result Comparison */}
      {previewUrl && (
        <section className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display text-lg font-bold text-zinc-50">
              Ranglangan natija (solishtirish)
            </h2>
            <span className="text-xs text-zinc-400">
              Chiziqni chapga yoki o‘ngga suring
            </span>
          </div>
          <div className="mx-auto max-w-2xl">
            <ComparisonSlider
              originalUrl={selectedPage.originalUrl}
              coloredUrl={previewUrl}
              alt={selectedPage.name}
            />
          </div>
        </section>
      )}
    </div>
  );
};
