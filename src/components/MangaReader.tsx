import React, { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  Columns2,
  Download,
  Eye,
  Loader2,
  Maximize2,
  Minimize2,
  Palette,
  RotateCcw,
  Rows3,
  SlidersHorizontal,
  Square,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  ColorEngineMode,
  ColorStylePreset,
  MangaChapter,
  MangaSeries,
  ReadingDirection,
  ReadingMode,
} from '../types/manga';
import { STYLE_PRESETS } from '../types/manga';
import { ComparisonSlider } from './ComparisonSlider';
import { exportChapterAsCbz } from '../lib/importer';

interface MangaReaderProps {
  manga: MangaSeries;
  chapter: MangaChapter;
  initialPageIndex: number;
  engineMode: ColorEngineMode;
  defaultReadingMode: ReadingMode;
  defaultDirection: ReadingDirection;
  onExit: () => void;
  onSwitchChapter: (chapterId: string) => void;
  onPageChanged: (chapterId: string, pageIndex: number) => void;
  onPrioritizePage: (mangaId: string, chapterId: string, pageId: string) => void;
  onRetryPage: (mangaId: string, chapterId: string, pageId: string) => void;
  onRecolorChapter: (
    mangaId: string,
    chapterId: string,
    style: ColorStylePreset
  ) => void;
  onOpenPageInStudio: (mangaId: string, chapterId: string, pageId: string) => void;
}

type ColorViewMode = 'colored' | 'compare' | 'original';

const WIDTH_STEPS = [640, 800, 980, 1200];

export const MangaReader: React.FC<MangaReaderProps> = ({
  manga,
  chapter,
  initialPageIndex,
  engineMode,
  defaultReadingMode,
  defaultDirection,
  onExit,
  onSwitchChapter,
  onPageChanged,
  onPrioritizePage,
  onRetryPage,
  onRecolorChapter,
  onOpenPageInStudio,
}) => {
  const [readingMode, setReadingMode] = useState<ReadingMode>(defaultReadingMode);
  const [direction, setDirection] = useState<ReadingDirection>(defaultDirection);
  const [colorMode, setColorMode] = useState<ColorViewMode>('colored');
  const [pageIndex, setPageIndex] = useState<number>(
    Math.max(0, Math.min(chapter.pages.length - 1, initialPageIndex))
  );
  const [widthIdx, setWidthIdx] = useState<number>(1);
  const [chromeVisible, setChromeVisible] = useState<boolean>(true);
  const [isFullscreen, setIsFullscreen] = useState<boolean>(false);
  const [exporting, setExporting] = useState<boolean>(false);

  const totalPages = chapter.pages.length;
  const currentPage = chapter.pages[pageIndex];

  useEffect(() => {
    setPageIndex(Math.max(0, Math.min(chapter.pages.length - 1, initialPageIndex)));
  }, [chapter.id, initialPageIndex, chapter.pages.length]);

  useEffect(() => {
    onPageChanged(chapter.id, pageIndex);
    const active = chapter.pages[pageIndex];
    if (active && active.status === 'pending') {
      onPrioritizePage(manga.id, chapter.id, active.id);
    }
  }, [chapter.id, pageIndex]);

  const stepSize = readingMode === 'double' ? 2 : 1;

  const goNext = useCallback(() => {
    setPageIndex((prev) => Math.min(totalPages - 1, prev + stepSize));
  }, [totalPages, stepSize]);

  const goPrev = useCallback(() => {
    setPageIndex((prev) => Math.max(0, prev - stepSize));
  }, [stepSize]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) {
        return;
      }
      if (e.key === 'Escape') {
        onExit();
      } else if (e.key === 'ArrowRight') {
        if (readingMode !== 'vertical') {
          if (direction === 'rtl') goPrev();
          else goNext();
        }
      } else if (e.key === 'ArrowLeft') {
        if (readingMode !== 'vertical') {
          if (direction === 'rtl') goNext();
          else goPrev();
        }
      } else if (e.key.toLowerCase() === 'c') {
        setColorMode((prev) => (prev === 'colored' ? 'original' : 'colored'));
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [direction, goNext, goPrev, onExit, readingMode]);

  const toggleFullscreen = async () => {
    try {
      if (!document.fullscreenElement) {
        await document.documentElement.requestFullscreen();
        setIsFullscreen(true);
      } else {
        await document.exitFullscreen();
        setIsFullscreen(false);
      }
    } catch {
      // Ignore if iframe restricts fullscreen
    }
  };

  const coloredCount = chapter.pages.filter((p) => Boolean(p.coloredUrl)).length;
  const maxWidthPx = WIDTH_STEPS[widthIdx] ?? 800;

  const renderSinglePageNode = (page: MangaChapter['pages'][number]) => {
    const isProcessing = page.status === 'processing' || page.status === 'pending';

    if (colorMode === 'compare' && page.coloredUrl) {
      return (
        <ComparisonSlider
          originalUrl={page.originalUrl}
          coloredUrl={page.coloredUrl}
          alt={`${manga.title} — ${page.index + 1}-sahifa`}
          className="w-full"
        />
      );
    }

    const displaySrc =
      colorMode === 'original' ? page.originalUrl : page.coloredUrl || page.originalUrl;

    return (
      <div className="relative w-full overflow-hidden rounded-md bg-zinc-950">
        <img
          src={displaySrc}
          alt={`${manga.title} — ${page.index + 1}-sahifa`}
          referrerPolicy="no-referrer"
          className="block w-full h-auto select-none"
        />
        {colorMode === 'colored' && !page.coloredUrl && isProcessing && (
          <div className="absolute right-3 top-3 inline-flex items-center gap-2 rounded-lg bg-black/80 px-3 py-1.5 text-xs font-medium text-zinc-100 backdrop-blur-sm">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-500" />
            <span>
              {engineMode === 'cloud-ai'
                ? 'AI ranglanmoqda...'
                : engineMode === 'binitdox'
                ? 'GPU serverda ranglanmoqda...'
                : 'Sahifa ranglanmoqda...'}
            </span>
          </div>
        )}
        {colorMode === 'colored' && !page.coloredUrl && page.status === 'error' && (
          <div className="absolute right-3 top-3 flex items-center gap-2.5 rounded-lg border border-rose-500/40 bg-black/85 px-3 py-2 text-xs text-rose-200 backdrop-blur-sm max-w-sm">
            <AlertCircle className="h-3.5 w-3.5 text-rose-400 shrink-0" />
            <span className="truncate" title={page.errorMessage}>
              {page.errorMessage || 'AI ranglashda xato'}
            </span>
            <button
              type="button"
              onClick={(e) => {
                e.stopPropagation();
                onRetryPage(manga.id, chapter.id, page.id);
              }}
              className="inline-flex items-center gap-1 rounded bg-rose-600 px-2 py-1 text-[11px] font-semibold text-white hover:bg-rose-500 cursor-pointer whitespace-nowrap shrink-0"
            >
              <RotateCcw className="h-3 w-3" />
              <span>Qayta urinish</span>
            </button>
          </div>
        )}
      </div>
    );
  };

  // Double page spread indices
  const secondPage =
    readingMode === 'double' && pageIndex + 1 < totalPages
      ? chapter.pages[pageIndex + 1]
      : null;

  const spreadPages =
    secondPage && direction === 'rtl'
      ? [secondPage, currentPage]
      : secondPage
      ? [currentPage, secondPage]
      : [currentPage];

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-[#050507] text-zinc-100">
      {/* Top Floating Reader Toolbar */}
      <header
        className={`z-30 border-b border-white/[0.08] bg-[#09090B]/95 backdrop-blur-md transition-transform duration-200 ${
          chromeVisible ? 'translate-y-0' : '-translate-y-full'
        }`}
      >
        <div className="mx-auto flex h-14 max-w-[1440px] items-center justify-between gap-4 px-4">
          {/* Left: Back & Title */}
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={onExit}
              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.06] cursor-pointer whitespace-nowrap shrink-0"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span>Kutubxona</span>
            </button>

            <div className="min-w-0">
              <p className="truncate font-display text-sm font-bold text-zinc-50">
                {manga.title}
              </p>
              <p className="truncate text-xs text-zinc-400 tabular-nums">
                {chapter.title} · {coloredCount}/{totalPages} rangli
              </p>
            </div>
          </div>

          {/* Center: Color View Mode & Reading Layout */}
          <div className="hidden lg:flex items-center gap-3">
            {/* Color Mode Segmented Control */}
            <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#121216] p-0.5">
              {(
                [
                  { id: 'colored', label: 'Rangli' },
                  { id: 'compare', label: 'Taqqoslash' },
                  { id: 'original', label: 'Asl qora-oq' },
                ] as const
              ).map((mode) => (
                <button
                  key={mode.id}
                  type="button"
                  onClick={() => setColorMode(mode.id)}
                  className={`rounded-md px-3 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    colorMode === mode.id
                      ? 'bg-rose-600 text-white'
                      : 'text-zinc-400 hover:text-zinc-100'
                  }`}
                >
                  {mode.label}
                </button>
              ))}
            </div>

            {/* Layout Switcher */}
            <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#121216] p-0.5">
              <button
                type="button"
                onClick={() => setReadingMode('vertical')}
                title="Vertikal Webtoon lentasi"
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  readingMode === 'vertical'
                    ? 'bg-zinc-800 text-zinc-50'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Rows3 className="h-3.5 w-3.5" />
                <span>Lenta</span>
              </button>
              <button
                type="button"
                onClick={() => setReadingMode('single')}
                title="Bitta sahifa"
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  readingMode === 'single'
                    ? 'bg-zinc-800 text-zinc-50'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Square className="h-3.5 w-3.5" />
                <span>Sahifa</span>
              </button>
              <button
                type="button"
                onClick={() => setReadingMode('double')}
                title="Juft sahifa (kitob)"
                className={`inline-flex items-center gap-1 rounded-md px-2.5 py-1 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap ${
                  readingMode === 'double'
                    ? 'bg-zinc-800 text-zinc-50'
                    : 'text-zinc-400 hover:text-zinc-100'
                }`}
              >
                <Columns2 className="h-3.5 w-3.5" />
                <span>Juft</span>
              </button>
            </div>
          </div>

          {/* Right: Style, Zoom, Export, Studio, Fullscreen */}
          <div className="flex items-center gap-2 shrink-0">
            {manga.chapters.length > 1 && (
              <select
                value={chapter.id}
                onChange={(e) => onSwitchChapter(e.target.value)}
                className="hidden sm:block rounded-lg border border-white/[0.1] bg-[#121216] px-2.5 py-1.5 text-xs text-zinc-200 focus:border-rose-500 focus:outline-none"
              >
                {manga.chapters.map((ch) => (
                  <option key={ch.id} value={ch.id}>
                    {ch.title}
                  </option>
                ))}
              </select>
            )}

            <div className="hidden xl:flex items-center gap-1.5 rounded-lg border border-white/[0.08] bg-[#121216] px-2 py-1">
              <Palette className="h-3.5 w-3.5 text-zinc-400" />
              <select
                value={manga.params.style}
                onChange={(e) =>
                  onRecolorChapter(
                    manga.id,
                    chapter.id,
                    e.target.value as ColorStylePreset
                  )
                }
                aria-label="Bob rang uslubi"
                className="bg-transparent text-xs text-zinc-200 focus:outline-none cursor-pointer"
              >
                {(Object.keys(STYLE_PRESETS) as ColorStylePreset[]).map((k) => (
                  <option key={k} value={k} className="bg-[#121216]">
                    {STYLE_PRESETS[k].label}
                  </option>
                ))}
              </select>
            </div>

            <button
              type="button"
              onClick={() => setWidthIdx((i) => Math.max(0, i - 1))}
              disabled={widthIdx === 0}
              aria-label="Kichraytirish"
              className="rounded-lg border border-white/[0.08] p-1.5 text-zinc-300 hover:bg-white/[0.06] disabled:opacity-35 cursor-pointer"
            >
              <ZoomOut className="h-4 w-4" />
            </button>
            <button
              type="button"
              onClick={() => setWidthIdx((i) => Math.min(WIDTH_STEPS.length - 1, i + 1))}
              disabled={widthIdx === WIDTH_STEPS.length - 1}
              aria-label="Kattalashtirish"
              className="rounded-lg border border-white/[0.08] p-1.5 text-zinc-300 hover:bg-white/[0.06] disabled:opacity-35 cursor-pointer"
            >
              <ZoomIn className="h-4 w-4" />
            </button>

            {currentPage && (
              <button
                type="button"
                title="Joriy sahifani Nuqtali studiyada aniq ranglash"
                onClick={() =>
                  onOpenPageInStudio(manga.id, chapter.id, currentPage.id)
                }
                className="hidden sm:inline-flex items-center gap-1.5 rounded-lg border border-white/[0.08] px-2.5 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
              >
                <SlidersHorizontal className="h-3.5 w-3.5" />
                <span>Nuqtali tahrir</span>
              </button>
            )}

            <button
              type="button"
              disabled={exporting}
              title="Ranglangan bobni .CBZ sifatida yuklab olish"
              onClick={async () => {
                setExporting(true);
                try {
                  await exportChapterAsCbz(manga.title, chapter.title, chapter.pages);
                } finally {
                  setExporting(false);
                }
              }}
              className="rounded-lg border border-white/[0.08] p-1.5 text-zinc-300 hover:bg-white/[0.06] cursor-pointer"
            >
              <Download className="h-4 w-4" />
            </button>

            <button
              type="button"
              onClick={toggleFullscreen}
              aria-label="To'liq ekran"
              className="rounded-lg border border-white/[0.08] p-1.5 text-zinc-300 hover:bg-white/[0.06] cursor-pointer"
            >
              {isFullscreen ? (
                <Minimize2 className="h-4 w-4" />
              ) : (
                <Maximize2 className="h-4 w-4" />
              )}
            </button>
          </div>
        </div>

        {/* Mobile compact bar */}
        <div className="flex lg:hidden items-center justify-between gap-2 border-t border-white/[0.06] px-4 py-2">
          <div className="inline-flex rounded-md bg-[#121216] p-0.5 text-xs">
            {(['colored', 'compare', 'original'] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setColorMode(m)}
                className={`rounded px-2.5 py-1 ${
                  colorMode === m ? 'bg-rose-600 text-white' : 'text-zinc-400'
                }`}
              >
                {m === 'colored' ? 'Rangli' : m === 'compare' ? 'Solishtir' : 'Asl'}
              </button>
            ))}
          </div>
          <div className="inline-flex rounded-md bg-[#121216] p-0.5 text-xs">
            {(['vertical', 'single'] as const).map((rm) => (
              <button
                key={rm}
                type="button"
                onClick={() => setReadingMode(rm)}
                className={`rounded px-2.5 py-1 ${
                  readingMode === rm ? 'bg-zinc-800 text-zinc-100' : 'text-zinc-400'
                }`}
              >
                {rm === 'vertical' ? 'Lenta' : 'Sahifa'}
              </button>
            ))}
          </div>
        </div>
      </header>

      {/* Main Reader Viewport */}
      <main
        onClick={(e) => {
          if (colorMode === 'compare') return;
          if ((e.target as HTMLElement).closest('button')) return;
          if (readingMode === 'vertical') {
            setChromeVisible((v) => !v);
          }
        }}
        className="flex-1 overflow-y-auto px-3 sm:px-6 py-6"
      >
        {readingMode === 'vertical' ? (
          <div
            className="mx-auto flex flex-col gap-3"
            style={{ maxWidth: `${maxWidthPx}px` }}
          >
            {chapter.pages.map((page) => (
              <div
                key={page.id}
                onMouseEnter={() => setPageIndex(page.index)}
                className="relative"
              >
                {renderSinglePageNode(page)}
                <div className="mt-1.5 flex items-center justify-between px-1 text-[11px] font-mono tabular-nums text-zinc-500">
                  <span>
                    {page.index + 1} / {totalPages}
                  </span>
                  <span>
                    {page.coloredUrl
                      ? page.fromDatabase
                        ? 'Bazadan (tayyor)'
                        : page.coloredBy === 'cloud-ai'
                        ? 'AI rangli'
                        : page.coloredBy === 'binitdox'
                        ? 'GPU rangli'
                        : 'Rangli'
                      : page.status === 'processing'
                      ? engineMode === 'local'
                        ? 'Ranglanmoqda...'
                        : 'AI ranglanmoqda...'
                      : page.status === 'error'
                      ? 'Xato'
                      : 'Navbatda'}
                  </span>
                </div>
              </div>
            ))}
          </div>
        ) : readingMode === 'single' && currentPage ? (
          <div
            className="mx-auto flex min-h-full flex-col items-center justify-center"
            style={{ maxWidth: `${maxWidthPx}px` }}
          >
            {renderSinglePageNode(currentPage)}
          </div>
        ) : (
          <div
            className="mx-auto grid min-h-full grid-cols-1 md:grid-cols-2 items-center gap-3"
            style={{ maxWidth: `${Math.min(1360, maxWidthPx * 1.45)}px` }}
          >
            {spreadPages.map(
              (p) => p && <div key={p.id}>{renderSinglePageNode(p)}</div>
            )}
          </div>
        )}
      </main>

      {/* Bottom Scrubber & Navigation Bar */}
      <footer
        className={`z-30 border-t border-white/[0.08] bg-[#09090B]/95 backdrop-blur-md transition-transform duration-200 ${
          chromeVisible ? 'translate-y-0' : 'translate-y-full'
        }`}
      >
        <div className="mx-auto flex h-14 max-w-[1100px] items-center justify-between gap-4 px-4">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={direction === 'rtl' ? goNext : goPrev}
              disabled={
                readingMode === 'vertical' ||
                (direction === 'rtl' ? pageIndex >= totalPages - 1 : pageIndex <= 0)
              }
              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.06] disabled:opacity-30 cursor-pointer whitespace-nowrap"
            >
              <ChevronLeft className="h-4 w-4" />
              <span>{direction === 'rtl' ? 'Keyingi' : 'Oldingi'}</span>
            </button>
          </div>

          <div className="flex flex-1 items-center gap-3">
            <span className="font-mono text-xs tabular-nums text-zinc-400 whitespace-nowrap">
              {pageIndex + 1} / {totalPages}
            </span>
            <input
              type="range"
              min={0}
              max={Math.max(0, totalPages - 1)}
              value={pageIndex}
              onChange={(e) => setPageIndex(Number(e.target.value))}
              aria-label="Sahifaga o'tish"
              className="h-1.5 flex-1 cursor-pointer accent-rose-600"
            />
            {readingMode !== 'vertical' && (
              <button
                type="button"
                onClick={() => setDirection((d) => (d === 'rtl' ? 'ltr' : 'rtl'))}
                className="hidden sm:inline-flex items-center gap-1 rounded border border-white/[0.08] px-2 py-1 text-[11px] text-zinc-400 hover:text-zinc-200 cursor-pointer whitespace-nowrap"
              >
                {direction === 'rtl' ? "O'ng→Chap (Manga)" : "Chap→O'ng"}
              </button>
            )}
            <button
              type="button"
              onClick={() =>
                setColorMode((m) => (m === 'colored' ? 'original' : 'colored'))
              }
              title="Rangli / Qora-oq almashtirish (C tugmasi)"
              className="inline-flex items-center gap-1 rounded border border-white/[0.08] px-2 py-1 text-[11px] text-zinc-300 hover:text-white cursor-pointer whitespace-nowrap"
            >
              <Eye className="h-3.5 w-3.5" />
              <span>{colorMode === 'original' ? 'Rangli ko‘rish' : 'Asl ko‘rish'}</span>
            </button>
          </div>

          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={direction === 'rtl' ? goPrev : goNext}
              disabled={
                readingMode === 'vertical' ||
                (direction === 'rtl' ? pageIndex <= 0 : pageIndex >= totalPages - 1)
              }
              className="inline-flex items-center gap-1 rounded-lg border border-white/[0.1] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.06] disabled:opacity-30 cursor-pointer whitespace-nowrap"
            >
              <span>{direction === 'rtl' ? 'Oldingi' : 'Keyingi'}</span>
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
};
