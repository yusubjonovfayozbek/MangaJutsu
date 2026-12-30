import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  Download,
  Globe,
  ImagePlus,
  Layers,
  Loader2,
  Palette,
  Play,
  Plus,
  Search,
  SlidersHorizontal,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ColorStylePreset,
  MangaChapter,
  MangaSeries,
} from '../types/manga';
import { STYLE_PRESETS } from '../types/manga';
import { ComparisonSlider } from './ComparisonSlider';
import { exportChapterAsCbz, fileToDataUrl } from '../lib/importer';

interface RemoteChapterItem {
  id: string;
  chapter: string;
  volume: string | null;
  title: string;
  pages: number;
  group: string;
}

const LIBRARY_GENRES: Array<{ id: string; label: string }> = [
  { id: '', label: 'Все жанры' },
  { id: 'Юри', label: 'Юри' },
  { id: 'Яой', label: 'Яой' },
  { id: 'Этти', label: 'Этти' },
  { id: 'Романтика', label: 'Романтика' },
  { id: 'Гарем', label: 'Гарем' },
  { id: 'Экшен', label: 'Экшен' },
  { id: 'Психология', label: 'Психология' },
  { id: 'Ужасы', label: 'Ужасы' },
  { id: 'Триллер', label: 'Триллер' },
  { id: 'Детектив', label: 'Детектив' },
  { id: 'Драма', label: 'Драма' },
  { id: 'Комедия', label: 'Комедия' },
  { id: 'Спорт', label: 'Спорт' },
  { id: 'Научная фантастика', label: 'Научная фантастика' },
  { id: 'Повседневность', label: 'Повседневность' },
  { id: 'Исторический', label: 'Исторический' },
  { id: 'Школа', label: 'Школа' },
  { id: 'Фэнтези', label: 'Фэнтези' },
];

interface LibraryViewProps {
  mangas: MangaSeries[];
  isQueueRunning: boolean;
  isAutoImporting?: boolean;
  autoImportProgress?: {
    loaded: number;
    total: number;
    isComplete: boolean;
    isPaused: boolean;
  };
  onToggleAutoImportPause?: () => void;
  onRestartFullImport?: () => void;
  onOpenReader: (mangaId: string, chapterId: string, pageIndex?: number) => void;
  onOpenMangaFirstChapter: (mangaId: string) => Promise<void>;
  onOpenManualChapter?: (mangaId: string, chapterId: string) => Promise<void>;
  onLoadRemoteChapter: (
    mangaId: string,
    remoteChapter: { id: string; chapter: string; title: string },
    openImmediately: boolean
  ) => Promise<void>;
  onOpenImport: () => void;
  onOpenCatalog: () => void;
  onStartColorAll: () => void;
  onRecolorManga: (mangaId: string, style: ColorStylePreset, referenceUrl?: string) => void;
  onDeleteManga: (mangaId: string) => void;
  onOpenPageInStudio: (mangaId: string, chapterId: string, pageId: string) => void;
  onUpdateMangaReference: (mangaId: string, referenceUrl: string) => void;
}

function getMangaStats(manga: MangaSeries) {
  let total = 0;
  let colored = 0;
  let processing = 0;
  for (const ch of manga.chapters) {
    for (const p of ch.pages) {
      total++;
      if (p.status === 'done' && p.coloredUrl) colored++;
      if (p.status === 'processing') processing++;
    }
  }
  return { total, colored, processing };
}

export const LibraryView: React.FC<LibraryViewProps> = ({
  mangas,
  isQueueRunning,
  isAutoImporting = false,
  autoImportProgress,
  onToggleAutoImportPause,
  onRestartFullImport,
  onOpenReader,
  onOpenMangaFirstChapter,
  onOpenManualChapter,
  onLoadRemoteChapter,
  onOpenImport,
  onOpenCatalog,
  onStartColorAll,
  onRecolorManga,
  onDeleteManga,
  onOpenPageInStudio,
  onUpdateMangaReference,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedGenre, setSelectedGenre] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'colored' | 'pending'>('all');
  const [visibleCount, setVisibleCount] = useState(48);
  const [selectedMangaId, setSelectedMangaId] = useState<string | null>(null);
  const [exportingChapterId, setExportingChapterId] = useState<string | null>(null);
  const [openingMangaId, setOpeningMangaId] = useState<string | null>(null);
  const [openError, setOpenError] = useState<string | null>(null);

  // Reset pagination when filters or search change so results stay snappy
  useEffect(() => {
    setVisibleCount(48);
  }, [searchQuery, selectedGenre, filterStatus]);

  // Remote chapters state for auto-imported mangas opened in Boblar modal
  const [remoteChapters, setRemoteChapters] = useState<RemoteChapterItem[]>([]);
  const [remoteChaptersLang, setRemoteChaptersLang] = useState<string>('ru');
  const [remoteChapterFilter, setRemoteChapterFilter] = useState<string>('');
  const [remoteChaptersLoading, setRemoteChaptersLoading] = useState(false);
  const [remoteChaptersError, setRemoteChaptersError] = useState<string | null>(null);
  const [loadingRemoteChapterId, setLoadingRemoteChapterId] = useState<string | null>(null);

  const globalStats = useMemo(() => {
    let totalPages = 0;
    let coloredPages = 0;
    let pendingPages = 0;
    for (const m of mangas) {
      const s = getMangaStats(m);
      totalPages += s.total;
      coloredPages += s.colored;
      pendingPages += s.total - s.colored;
    }
    return {
      totalMangas: mangas.length,
      totalPages,
      coloredPages,
      pendingPages,
    };
  }, [mangas]);

  const filteredMangas = useMemo(() => {
    return mangas.filter((m) => {
      if (selectedGenre) {
        const gLower = m.genre.toLowerCase();
        if (!gLower.includes(selectedGenre.toLowerCase())) {
          return false;
        }
      }
      const q = searchQuery.trim().toLowerCase();
      if (
        q &&
        !m.title.toLowerCase().includes(q) &&
        !m.author.toLowerCase().includes(q) &&
        !m.genre.toLowerCase().includes(q)
      ) {
        return false;
      }
      const stats = getMangaStats(m);
      if (filterStatus === 'colored') {
        return stats.total > 0 && stats.colored === stats.total;
      }
      if (filterStatus === 'pending') {
        return stats.total > 0 && stats.colored < stats.total;
      }
      return true;
    });
  }, [mangas, searchQuery, selectedGenre, filterStatus]);

  // Featured manga & first colored page for hero comparison spotlight
  const featured = useMemo(() => {
    for (const m of mangas) {
      for (const ch of m.chapters) {
        const coloredPage = ch.pages.find((p) => p.coloredUrl);
        if (coloredPage) {
          return { manga: m, chapter: ch, page: coloredPage };
        }
      }
    }
    for (const m of mangas) {
      if (m.chapters[0]?.pages[0]) {
        return {
          manga: m,
          chapter: m.chapters[0],
          page: m.chapters[0].pages[0],
        };
      }
    }
    return null;
  }, [mangas]);

  const selectedManga = useMemo(
    () => mangas.find((m) => m.id === selectedMangaId) ?? null,
    [mangas, selectedMangaId]
  );

  // Fetch Russian online chapters when inspecting an auto-imported manga in modal
  useEffect(() => {
    const remoteId =
      selectedManga?.remoteMangaDexId ||
      (selectedManga?.id.startsWith('ru-') ? selectedManga.id.slice(3) : '');

    if (!selectedManga || !remoteId) {
      setRemoteChapters([]);
      setRemoteChaptersError(null);
      setRemoteChaptersLoading(false);
      return;
    }

    let cancelled = false;
    setRemoteChaptersLoading(true);
    setRemoteChaptersError(null);
    setRemoteChapters([]);
    setRemoteChapterFilter('');
    setRemoteChaptersLang('ru');

    fetch(`/api/ru-manga/${remoteId}/chapters`)
      .then(async (res) => {
        const json = (await res.json()) as {
          chapters?: RemoteChapterItem[];
          language?: string;
          error?: string;
        };
        if (!res.ok) {
          throw new Error(json.error || "Ruscha boblarni yuklab bo'lmadi");
        }
        if (!cancelled) {
          setRemoteChapters(json.chapters ?? []);
          setRemoteChaptersLang(json.language || 'ru');
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRemoteChaptersError(
            err instanceof Error ? err.message : "Boblarni yuklashda xatolik"
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setRemoteChaptersLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedManga?.id, selectedManga?.remoteMangaDexId]);

  const handleExportChapter = async (manga: MangaSeries, chapter: MangaChapter) => {
    setExportingChapterId(chapter.id);
    try {
      await exportChapterAsCbz(manga.title, chapter.title, chapter.pages);
    } finally {
      setExportingChapterId(null);
    }
  };

  const handleQuickOpenManga = async (manga: MangaSeries) => {
    const firstChapter = manga.chapters[0];
    if (firstChapter && firstChapter.pages.length > 0) {
      onOpenReader(manga.id, firstChapter.id, firstChapter.lastReadPageIndex || 0);
      return;
    }
    setOpeningMangaId(manga.id);
    setOpenError(null);
    try {
      await onOpenMangaFirstChapter(manga.id);
    } catch (err) {
      setOpenError(
        err instanceof Error ? err.message : "Bobni yuklab bo'lmadi"
      );
    } finally {
      setOpeningMangaId(null);
    }
  };

  const handleOpenRemoteChapterFromModal = async (
    mangaId: string,
    ch: RemoteChapterItem,
    openImmediately: boolean
  ) => {
    setLoadingRemoteChapterId(ch.id);
    setRemoteChaptersError(null);
    try {
      await onLoadRemoteChapter(mangaId, ch, openImmediately);
      if (openImmediately) {
        setSelectedMangaId(null);
      }
    } catch (err) {
      setRemoteChaptersError(
        err instanceof Error ? err.message : "Bob sahifalarini yuklashda xatolik"
      );
    } finally {
      setLoadingRemoteChapterId(null);
    }
  };

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-8 space-y-12">
      {/* Split-Screen Editorial Hero */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
        <div className="lg:col-span-7 flex flex-col justify-between rounded-2xl border border-white/[0.08] bg-[#121216] p-8 lg:p-10">
          <div className="space-y-5">
            <p className="text-sm font-medium text-zinc-400">
              MangaNinja · Avtomatik ranglash va rangli o‘quvchi
            </p>
            <h1 className="font-display text-4xl sm:text-5xl font-bold tracking-tight text-zinc-50 leading-[1.08] max-w-xl">
              Qora-oq mangani import qiling, rangli holatda o‘qing.
            </h1>
            <p className="max-w-xl text-base leading-relaxed text-zinc-400">
              Manga sahifalarini yoki .CBZ arxivini yuklang — tizim har bir sahifani
              referens palitrasi va siyoh chiziqlarini saqlagan holda avtomatik
              ranglab boradi. Siz esa istalgan mangani tanlab bemalol rangli o‘qiysiz.
            </p>
          </div>

          <div className="mt-8 flex flex-wrap items-center gap-3">
            {featured ? (
              <button
                type="button"
                onClick={() =>
                  onOpenReader(featured.manga.id, featured.chapter.id, 0)
                }
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-rose-500 cursor-pointer whitespace-nowrap shrink-0"
              >
                <BookOpen className="h-4 w-4" />
                <span>Rangli o‘qishni boshlash</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={onOpenImport}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-5 py-3 text-sm font-semibold text-white transition-colors hover:bg-rose-500 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Upload className="h-4 w-4" />
                <span>Birinchi mangani import qilish</span>
              </button>
            )}

            <button
              type="button"
              onClick={onOpenCatalog}
              className="inline-flex items-center gap-2 rounded-lg border border-white/[0.12] bg-white/[0.03] px-5 py-3 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/[0.08] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Globe className="h-4 w-4 text-rose-500" />
              <span>Ruscha katalog</span>
            </button>

            <button
              type="button"
              onClick={onOpenImport}
              className="inline-flex items-center gap-2 rounded-lg border border-white/[0.12] px-4 py-3 text-sm font-medium text-zinc-300 transition-colors hover:bg-white/[0.06] cursor-pointer whitespace-nowrap shrink-0"
            >
              <Plus className="h-4 w-4" />
              <span>Manga qo‘shish</span>
            </button>

            {globalStats.pendingPages > 0 && (
              <button
                type="button"
                onClick={onStartColorAll}
                className="inline-flex items-center gap-2 rounded-lg border border-white/[0.12] px-4 py-3 text-sm font-medium text-zinc-300 transition-colors hover:border-rose-500/60 hover:text-zinc-50 cursor-pointer whitespace-nowrap shrink-0"
              >
                <Play className="h-4 w-4 text-rose-500" />
                <span>
                  {isQueueRunning
                    ? `Ranglanmoqda (${globalStats.pendingPages} qoldi)`
                    : `Hammasini ranglash (${globalStats.pendingPages})`}
                </span>
              </button>
            )}
          </div>
        </div>

        {/* Right Hero Column: Live Before/After Spotlight */}
        <div className="lg:col-span-5 flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216]">
          {featured && featured.page.coloredUrl ? (
            <div className="relative flex-1 min-h-[340px] flex items-center justify-center bg-[#09090B] p-3">
              <ComparisonSlider
                originalUrl={featured.page.originalUrl}
                coloredUrl={featured.page.coloredUrl}
                alt={featured.manga.title}
                className="max-h-[420px] w-full"
              />
            </div>
          ) : featured ? (
            <div className="relative flex-1 min-h-[340px] overflow-hidden bg-zinc-950">
              <img
                src={featured.manga.coverUrl}
                alt={featured.manga.title}
                referrerPolicy="no-referrer"
                className="h-full w-full object-cover"
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/45 to-transparent p-5">
                <p className="text-xs text-zinc-300">{featured.manga.genre}</p>
                <p className="mt-1 font-display text-lg font-bold text-white">
                  {featured.manga.title}
                </p>
              </div>
            </div>
          ) : (
            <div className="flex flex-1 min-h-[340px] items-center justify-center p-8 text-center text-sm text-zinc-500">
              Kutubxonangiz bo‘sh. Manga sahifalarini yuklab boshlang.
            </div>
          )}

          {featured && (
            <div className="flex items-center justify-between border-t border-white/[0.08] px-5 py-3 text-xs text-zinc-400">
              <span className="truncate pr-3">
                {featured.manga.title} · {featured.chapter.title}
              </span>
              <span className="font-mono tabular-nums text-zinc-300 whitespace-nowrap shrink-0">
                {featured.page.coloredUrl ? 'Slayderni surib solishtiring' : 'Ranglash kutilmoqda'}
              </span>
            </div>
          )}
        </div>
      </section>

      {/* Full-Width 4-Column Metrics Strip */}
      <section className="grid grid-cols-2 lg:grid-cols-4 gap-4 border-y border-white/[0.08] py-6">
        <div>
          <p className="text-xs text-zinc-400">Kutubxonadagi mangalar</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-zinc-50">
            {globalStats.totalMangas}
          </p>
        </div>
        <div>
          <p className="text-xs text-zinc-400">Ranglangan sahifalar</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-zinc-50">
            {globalStats.coloredPages}
            <span className="text-sm font-normal text-zinc-500">
              {' '}
              / {globalStats.totalPages}
            </span>
          </p>
        </div>
        <div>
          <p className="text-xs text-zinc-400">Navbatdagi sahifalar</p>
          <p className="mt-1 font-mono text-2xl font-semibold tabular-nums text-zinc-50">
            {globalStats.pendingPages}
          </p>
        </div>
        <div>
          <p className="text-xs text-zinc-400">Ranglash holati</p>
          <p className="mt-1 text-base font-semibold text-zinc-100">
            {globalStats.pendingPages === 0 && globalStats.totalPages > 0
              ? 'Barchasi rangli'
              : isQueueRunning
              ? 'Avtomatik ranglanmoqda'
              : 'Tayyor'}
          </p>
        </div>
      </section>

      {/* Manga Library Section */}
      <section className="space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div>
            <h2 className="font-display text-2xl font-bold tracking-tight text-zinc-50">
              Manga kutubxonasi
              <span className="ml-2 font-mono text-sm font-normal text-zinc-400 tabular-nums">
                ({filteredMangas.length.toLocaleString('ru-RU')})
              </span>
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              {autoImportProgress && autoImportProgress.total > 0 && !autoImportProgress.isComplete
                ? `Barcha mangalar import qilinmoqda: ${autoImportProgress.loaded.toLocaleString('ru-RU')} / ${autoImportProgress.total.toLocaleString('ru-RU')}`
                : isAutoImporting
                ? 'Barcha janrdagi mangalar avtomatik yuklanmoqda...'
                : 'Barcha janrlar import qilingan — istalgan mangani bosib rangli o‘qing'}
            </p>
            {autoImportProgress && autoImportProgress.total > 0 && (
              <div className="mt-2.5 flex items-center gap-3 max-w-md">
                <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-zinc-800">
                  <div
                    className={`h-full transition-all duration-300 ${
                      autoImportProgress.isComplete ? 'bg-emerald-500' : 'bg-rose-500'
                    }`}
                    style={{
                      width: `${Math.min(
                        100,
                        Math.round(
                          (autoImportProgress.loaded / Math.max(1, autoImportProgress.total)) * 100
                        )
                      )}%`,
                    }}
                  />
                </div>
                {!autoImportProgress.isComplete && onToggleAutoImportPause && (
                  <button
                    type="button"
                    onClick={onToggleAutoImportPause}
                    className="text-xs font-medium text-rose-400 hover:text-rose-300 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    {autoImportProgress.isPaused ? 'Davom ettirish' : 'To‘xtatish'}
                  </button>
                )}
                {autoImportProgress.isComplete && onRestartFullImport && (
                  <button
                    type="button"
                    onClick={onRestartFullImport}
                    className="text-xs font-medium text-zinc-400 hover:text-zinc-200 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    Yangilash
                  </button>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Manga yoki janr qidirish..."
                className="w-56 rounded-lg border border-white/[0.1] bg-[#121216] py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
              />
            </div>

            {/* Interactive filter segmented buttons */}
            <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#121216] p-1">
              {(
                [
                  { id: 'all', label: 'Barchasi' },
                  { id: 'colored', label: 'Ranglangan' },
                  { id: 'pending', label: 'Jarayonda' },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setFilterStatus(tab.id)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    filterStatus === tab.id
                      ? 'bg-zinc-800 text-zinc-50'
                      : 'text-zinc-400 hover:text-zinc-200'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* Russian Genre Filter Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {LIBRARY_GENRES.map((genre) => {
            const active = selectedGenre === genre.id;
            return (
              <button
                key={genre.id || 'all-genres'}
                type="button"
                onClick={() => setSelectedGenre(genre.id)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  active
                    ? 'bg-rose-600 text-white'
                    : 'border border-white/[0.08] bg-[#121216] text-zinc-300 hover:border-white/[0.2] hover:text-zinc-50'
                }`}
              >
                {genre.label}
              </button>
            );
          })}
        </div>

        {openError && (
          <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 px-4 py-3 text-xs text-rose-200 flex items-center justify-between gap-3">
            <span>{openError}</span>
            <button
              type="button"
              onClick={() => setOpenError(null)}
              className="text-rose-100 underline cursor-pointer"
            >
              Yopish
            </button>
          </div>
        )}

        {filteredMangas.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#121216] py-16 text-center">
            <p className="text-base font-medium text-zinc-200">
              {selectedGenre
                ? `«${selectedGenre}» janrida hozircha manga topilmadi`
                : 'Mos keladigan manga topilmadi'}
            </p>
            <p className="mt-1 text-sm text-zinc-400">
              Boshqa janrni tanlang yoki Ruscha katalogdan ko‘proq mangalarni ko‘ring.
            </p>
            <div className="mt-5 flex items-center justify-center gap-3">
              {selectedGenre && (
                <button
                  type="button"
                  onClick={() => setSelectedGenre('')}
                  className="inline-flex items-center gap-2 rounded-lg border border-white/[0.12] px-4 py-2 text-sm font-medium text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
                >
                  Все жанры
                </button>
              )}
              <button
                type="button"
                onClick={onOpenCatalog}
                className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500 cursor-pointer"
              >
                <Globe className="h-4 w-4" />
                <span>Ruscha katalog</span>
              </button>
            </div>
          </div>
        ) : (
          <>
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {filteredMangas.slice(0, visibleCount).map((manga) => {
              const stats = getMangaStats(manga);
              const pct = stats.total > 0 ? Math.round((stats.colored / stats.total) * 100) : 0;
              const firstChapter = manga.chapters[0];
              const hasRemote = Boolean(
                manga.remoteMangaDexId || manga.id.startsWith('ru-')
              );
              const isOpening = openingMangaId === manga.id;
              const statusLabel =
                stats.total > 0 && stats.colored === stats.total
                  ? 'Ranglangan'
                  : stats.processing > 0
                  ? 'Ranglanmoqda'
                  : stats.colored > 0
                  ? `${pct}% rangli`
                  : hasRemote
                  ? 'O‘qishga tayyor'
                  : 'Qora-oq';

              return (
                <article
                  key={manga.id}
                  className="group flex flex-col overflow-hidden rounded-2xl border border-white/[0.08] bg-[#121216] transition-colors hover:border-white/[0.18]"
                >
                  {/* Cover */}
                  <div
                    onClick={() => setSelectedMangaId(manga.id)}
                    className="relative aspect-[4/3] overflow-hidden bg-zinc-950 cursor-pointer"
                  >
                    <img
                      src={manga.coverUrl}
                      alt={manga.title}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-4">
                      <p className="text-xs text-zinc-300 truncate">
                        {manga.genre} · {statusLabel}
                      </p>
                      <h3 className="mt-0.5 font-display text-lg font-bold text-white leading-snug line-clamp-1">
                        {manga.title}
                      </h3>
                    </div>
                  </div>

                  {/* Subtle progress bar */}
                  <div className="h-1 w-full bg-zinc-900">
                    <div
                      className="h-full bg-rose-600 transition-all duration-300"
                      style={{ width: `${pct}%` }}
                    />
                  </div>

                  {/* Metadata & Actions */}
                  <div className="flex flex-1 flex-col justify-between p-5 space-y-4">
                    <div className="space-y-2">
                      <div className="flex items-center gap-2 text-xs text-zinc-400 tabular-nums truncate">
                        <span className="truncate">{manga.author}</span>
                        <span aria-hidden="true">·</span>
                        {manga.chapters.length > 0 ? (
                          <>
                            <span className="whitespace-nowrap">{manga.chapters.length} bob</span>
                            <span aria-hidden="true">·</span>
                            <span className="whitespace-nowrap">
                              {stats.colored}/{stats.total} sahifa rangli
                            </span>
                          </>
                        ) : (
                          <span className="whitespace-nowrap">Onlayn ruscha boblar</span>
                        )}
                      </div>
                      <p className="line-clamp-2 text-sm text-zinc-400 leading-relaxed">
                        {manga.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      {(firstChapter || hasRemote) && (
                        <button
                          type="button"
                          disabled={isOpening}
                          onClick={() => handleQuickOpenManga(manga)}
                          className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-3.5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-500 disabled:opacity-60 cursor-pointer whitespace-nowrap"
                        >
                          {isOpening ? (
                            <Loader2 className="h-4 w-4 animate-spin" />
                          ) : (
                            <BookOpen className="h-4 w-4" />
                          )}
                          <span>{isOpening ? 'Bob yuklanmoqda...' : 'Rangli o‘qish'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => setSelectedMangaId(manga.id)}
                        className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-white/[0.1] px-3 py-2.5 text-sm font-medium text-zinc-200 transition-colors hover:bg-white/[0.06] cursor-pointer whitespace-nowrap shrink-0"
                      >
                        <Layers className="h-4 w-4" />
                        <span>Boblar</span>
                      </button>
                    </div>
                  </div>
                </article>
              );
            })}
          </div>

          {filteredMangas.length > visibleCount && (
            <div className="flex flex-col items-center gap-2 pt-4">
              <p className="text-xs text-zinc-400 tabular-nums">
                Ko‘rsatilmoqda: {Math.min(visibleCount, filteredMangas.length).toLocaleString('ru-RU')} / {filteredMangas.length.toLocaleString('ru-RU')} ta manga
              </p>
              <button
                type="button"
                onClick={() => setVisibleCount((c) => c + 48)}
                className="inline-flex items-center gap-2 rounded-xl border border-white/[0.14] bg-[#121216] px-6 py-2.5 text-sm font-medium text-zinc-100 transition-colors hover:border-rose-500/60 hover:bg-rose-500/10 cursor-pointer whitespace-nowrap"
              >
                <span>Yana ko‘rsatish (+48)</span>
              </button>
            </div>
          )}
          </>
        )}
      </section>

      {/* Manga Chapter & Colorization Detail Modal */}
      {selectedManga && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
          onClick={() => setSelectedMangaId(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-4xl flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#121216] shadow-2xl"
          >
            {/* Modal Header */}
            <div className="flex flex-col sm:flex-row gap-5 border-b border-white/[0.08] p-6">
              <div className="h-36 w-28 shrink-0 overflow-hidden rounded-xl border border-white/[0.1] bg-zinc-900">
                <img
                  src={selectedManga.coverUrl}
                  alt={selectedManga.title}
                  referrerPolicy="no-referrer"
                  className="h-full w-full object-cover"
                />
              </div>
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-start justify-between gap-4">
                  <div>
                    <p className="text-xs text-zinc-400">
                      {selectedManga.author} · {selectedManga.genre}
                    </p>
                    <h2 className="mt-1 font-display text-2xl font-bold text-zinc-50">
                      {selectedManga.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedMangaId(null)}
                    className="rounded-lg border border-white/[0.1] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:bg-white/[0.06] cursor-pointer"
                  >
                    Yopish
                  </button>
                </div>
                <p className="text-sm text-zinc-400 leading-relaxed">
                  {selectedManga.description}
                </p>

                {/* Quick Style & Reference controls */}
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <div className="flex items-center gap-2">
                    <Palette className="h-4 w-4 text-zinc-400" />
                    <select
                      value={selectedManga.params.style}
                      onChange={(e) =>
                        onRecolorManga(
                          selectedManga.id,
                          e.target.value as ColorStylePreset
                        )
                      }
                      aria-label="Ranglash uslubini o'zgartirish"
                      className="rounded-lg border border-white/[0.1] bg-[#09090B] px-3 py-1.5 text-xs font-medium text-zinc-200 focus:border-rose-500 focus:outline-none"
                    >
                      {(Object.keys(STYLE_PRESETS) as ColorStylePreset[]).map((k) => (
                        <option key={k} value={k}>
                          Uslub: {STYLE_PRESETS[k].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  <label className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] bg-[#09090B] px-3 py-1.5 text-xs font-medium text-zinc-300 hover:border-white/[0.2] cursor-pointer">
                    <ImagePlus className="h-3.5 w-3.5" />
                    <span>Referens almashtirish</span>
                    <input
                      type="file"
                      accept="image/*"
                      className="hidden"
                      onChange={async (e) => {
                        const file = e.target.files?.[0];
                        if (!file) return;
                        const url = await fileToDataUrl(file);
                        onUpdateMangaReference(selectedManga.id, url);
                      }}
                    />
                  </label>

                  <button
                    type="button"
                    onClick={() =>
                      onRecolorManga(selectedManga.id, selectedManga.params.style)
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.06] cursor-pointer"
                  >
                    <Play className="h-3.5 w-3.5 text-rose-500" />
                    <span>Hammasini qayta ranglash</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => {
                      onDeleteManga(selectedManga.id);
                      setSelectedMangaId(null);
                    }}
                    className="ml-auto inline-flex items-center gap-1.5 rounded-lg px-2.5 py-1.5 text-xs font-medium text-zinc-400 hover:text-rose-400 cursor-pointer"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                    <span>O‘chirish</span>
                  </button>
                </div>
              </div>
            </div>

            {/* Chapter List & Thumbnails */}
            <div className="flex-1 overflow-y-auto p-6 space-y-6">
              {selectedManga.chapters.map((chapter) => {
                const doneCount = chapter.pages.filter((p) => p.coloredUrl).length;
                return (
                  <div
                    key={chapter.id}
                    className="space-y-3 border-b border-white/[0.06] pb-6 last:border-none"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-3">
                      <div>
                        <h3 className="font-display text-lg font-semibold text-zinc-100">
                          {chapter.title}
                        </h3>
                        <p className="text-xs text-zinc-400 tabular-nums">
                          {doneCount} / {chapter.pages.length} sahifa ranglangan
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => handleExportChapter(selectedManga, chapter)}
                          disabled={exportingChapterId === chapter.id}
                          className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 py-2 text-xs font-medium text-zinc-300 hover:bg-white/[0.06] cursor-pointer"
                        >
                          <Download className="h-3.5 w-3.5" />
                          <span>
                            {exportingChapterId === chapter.id
                              ? 'Tayyorlanmoqda...'
                              : 'Rangli .CBZ'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            if (chapter.pages.length === 0 && onOpenManualChapter) {
                              await onOpenManualChapter(selectedManga.id, chapter.id).catch((err) => {
                                setOpenError(err instanceof Error ? err.message : "Bobni yuklab bo'lmadi");
                              });
                              setSelectedMangaId(null);
                              return;
                            }
                            setSelectedMangaId(null);
                            onOpenReader(
                              selectedManga.id,
                              chapter.id,
                              chapter.lastReadPageIndex || 0
                            );
                          }}
                          className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-500 cursor-pointer"
                        >
                          <BookOpen className="h-3.5 w-3.5" />
                          <span>Rangli o‘qish</span>
                        </button>
                      </div>
                    </div>

                    {/* Page Thumbnails */}
                    <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-6 gap-3">
                      {chapter.pages.map((page) => (
                        <div
                          key={page.id}
                          className="group relative aspect-[3/4] overflow-hidden rounded-lg border border-white/[0.08] bg-zinc-950"
                        >
                          <img
                            src={page.coloredUrl || page.originalUrl}
                            alt={page.name}
                            referrerPolicy="no-referrer"
                            onClick={() => {
                              setSelectedMangaId(null);
                              onOpenReader(selectedManga.id, chapter.id, page.index);
                            }}
                            className="h-full w-full object-cover cursor-pointer transition-transform duration-200 group-hover:scale-105"
                          />
                          <div className="pointer-events-none absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 to-transparent px-2 py-1.5 flex items-center justify-between text-[11px] font-mono tabular-nums text-zinc-200">
                            <span>#{page.index + 1}</span>
                            <span>
                              {page.status === 'done'
                                ? 'Rangli'
                                : page.status === 'processing'
                                ? '...'
                                : 'B&W'}
                            </span>
                          </div>
                          <button
                            type="button"
                            title="Nuqtali studiyada tahrirlash"
                            onClick={() => {
                              setSelectedMangaId(null);
                              onOpenPageInStudio(
                                selectedManga.id,
                                chapter.id,
                                page.id
                              );
                            }}
                            className="absolute right-1.5 top-1.5 rounded bg-black/75 p-1.5 text-zinc-200 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-rose-600 cursor-pointer"
                          >
                            <SlidersHorizontal className="h-3 w-3" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                );
              })}

              {/* Online chapters list for auto-imported mangas */}
              {(selectedManga.remoteMangaDexId || selectedManga.id.startsWith('ru-')) && (
                <div className="space-y-3 pt-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <h3 className="font-display text-base font-semibold text-zinc-200">
                        Onlayn boblar
                      </h3>
                      {remoteChapters.length > 0 && (
                        <span className="rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 text-[10px] font-mono uppercase text-zinc-300">
                          {remoteChaptersLang}
                        </span>
                      )}
                    </div>
                    {remoteChapters.length > 0 && (
                      <span className="text-xs font-mono tabular-nums text-zinc-400">
                        {remoteChapters.length} ta bob
                      </span>
                    )}
                  </div>

                  {remoteChapters.length > 10 && (
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                      <input
                        type="text"
                        value={remoteChapterFilter}
                        onChange={(e) => setRemoteChapterFilter(e.target.value)}
                        placeholder="Bob raqami yoki nomi bo‘yicha qidirish..."
                        className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] pl-9 pr-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
                      />
                    </div>
                  )}

                  {remoteChaptersError && (
                    <div className="rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                      {remoteChaptersError}
                    </div>
                  )}

                  {remoteChaptersLoading ? (
                    <div className="flex items-center justify-center gap-2 py-8 text-sm text-zinc-400">
                      <Loader2 className="h-4 w-4 animate-spin text-rose-500" />
                      <span>Barcha boblar yuklanmoqda...</span>
                    </div>
                  ) : remoteChapters.length === 0 ? (
                    <p className="py-6 text-center text-sm text-zinc-500">
                      Ushbu manga uchun ochiq boblar topilmadi.
                    </p>
                  ) : (
                    <div className="space-y-2">
                      {remoteChapters
                        .filter((ch) => {
                          const q = remoteChapterFilter.trim().toLowerCase();
                          if (!q) return true;
                          return (
                            ch.title.toLowerCase().includes(q) ||
                            ch.chapter.toLowerCase().includes(q)
                          );
                        })
                        .map((ch) => {
                        const localCh = selectedManga.chapters.find(
                          (c) => c.id === `ruch-${ch.id}`
                        );
                        const isBusy = loadingRemoteChapterId === ch.id;
                        return (
                          <div
                            key={ch.id}
                            className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[0.06] bg-[#09090B]/70 px-4 py-3 hover:border-white/[0.14]"
                          >
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-zinc-100">
                                {ch.title}
                              </p>
                              <p className="text-xs text-zinc-400 tabular-nums">
                                {ch.pages} sahifa · {ch.group}
                              </p>
                            </div>
                            <div className="flex items-center gap-2 shrink-0">
                              {localCh ? (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setSelectedMangaId(null);
                                    onOpenReader(
                                      selectedManga.id,
                                      localCh.id,
                                      localCh.lastReadPageIndex || 0
                                    );
                                  }}
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-600/30 cursor-pointer whitespace-nowrap"
                                >
                                  <Check className="h-3.5 w-3.5" />
                                  <span>Rangli o‘qish</span>
                                </button>
                              ) : (
                                <button
                                  type="button"
                                  disabled={isBusy}
                                  onClick={() =>
                                    handleOpenRemoteChapterFromModal(
                                      selectedManga.id,
                                      ch,
                                      true
                                    )
                                  }
                                  className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                                >
                                  {isBusy ? (
                                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                                  ) : (
                                    <BookOpen className="h-3.5 w-3.5" />
                                  )}
                                  <span>{isBusy ? 'Yuklanmoqda...' : 'Ranglab o‘qish'}</span>
                                </button>
                              )}
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
