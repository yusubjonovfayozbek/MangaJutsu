import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Download,
  Globe,
  ImagePlus,
  Layers,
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

interface LibraryViewProps {
  mangas: MangaSeries[];
  isQueueRunning: boolean;
  onOpenReader: (mangaId: string, chapterId: string, pageIndex?: number) => void;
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
  onOpenReader,
  onOpenImport,
  onOpenCatalog,
  onStartColorAll,
  onRecolorManga,
  onDeleteManga,
  onOpenPageInStudio,
  onUpdateMangaReference,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [filterStatus, setFilterStatus] = useState<'all' | 'colored' | 'pending'>('all');
  const [selectedMangaId, setSelectedMangaId] = useState<string | null>(null);
  const [exportingChapterId, setExportingChapterId] = useState<string | null>(null);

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
        return stats.colored < stats.total;
      }
      return true;
    });
  }, [mangas, searchQuery, filterStatus]);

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
    const first = mangas[0];
    if (first && first.chapters[0]?.pages[0]) {
      return {
        manga: first,
        chapter: first.chapters[0],
        page: first.chapters[0].pages[0],
      };
    }
    return null;
  }, [mangas]);

  const selectedManga = useMemo(
    () => mangas.find((m) => m.id === selectedMangaId) ?? null,
    [mangas, selectedMangaId]
  );

  const handleExportChapter = async (manga: MangaSeries, chapter: MangaChapter) => {
    setExportingChapterId(chapter.id);
    try {
      await exportChapterAsCbz(manga.title, chapter.title, chapter.pages);
    } finally {
      setExportingChapterId(null);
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
              <span>Fayl yuklash</span>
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
            </h2>
            <p className="mt-1 text-sm text-zinc-400">
              Istalgan mangani tanlang — barcha ranglangan boblar o‘qishga tayyor
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {/* Search */}
            <div className="relative">
              <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Manga qidirish..."
                className="w-52 rounded-lg border border-white/[0.1] bg-[#121216] py-2 pl-9 pr-3 text-sm text-zinc-100 placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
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

        {filteredMangas.length === 0 ? (
          <div className="rounded-2xl border border-white/[0.08] bg-[#121216] py-16 text-center">
            <p className="text-base font-medium text-zinc-200">
              Mos keladigan manga topilmadi
            </p>
            <p className="mt-1 text-sm text-zinc-400">
              Yangi manga import qiling yoki qidiruv filtrini o‘zgartiring.
            </p>
            <button
              type="button"
              onClick={onOpenImport}
              className="mt-5 inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2 text-sm font-semibold text-white hover:bg-rose-500 cursor-pointer"
            >
              <Upload className="h-4 w-4" />
              <span>Manga import qilish</span>
            </button>
          </div>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-7">
            {filteredMangas.map((manga) => {
              const stats = getMangaStats(manga);
              const pct = stats.total > 0 ? Math.round((stats.colored / stats.total) * 100) : 0;
              const firstChapter = manga.chapters[0];
              const statusLabel =
                stats.total > 0 && stats.colored === stats.total
                  ? 'Ranglangan'
                  : stats.processing > 0
                  ? 'Ranglanmoqda'
                  : stats.colored > 0
                  ? `${pct}% rangli`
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
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />
                    <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/85 via-black/35 to-transparent p-4">
                      <p className="text-xs text-zinc-300">
                        {manga.genre} · {statusLabel}
                      </p>
                      <h3 className="mt-0.5 font-display text-lg font-bold text-white leading-snug">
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
                      <div className="flex items-center gap-2 text-xs text-zinc-400 tabular-nums">
                        <span>{manga.author}</span>
                        <span aria-hidden="true">·</span>
                        <span>{manga.chapters.length} bob</span>
                        <span aria-hidden="true">·</span>
                        <span>
                          {stats.colored}/{stats.total} sahifa rangli
                        </span>
                      </div>
                      <p className="line-clamp-2 text-sm text-zinc-400 leading-relaxed">
                        {manga.description}
                      </p>
                    </div>

                    <div className="flex items-center gap-2 pt-1">
                      {firstChapter && (
                        <button
                          type="button"
                          onClick={() =>
                            onOpenReader(
                              manga.id,
                              firstChapter.id,
                              firstChapter.lastReadPageIndex || 0
                            )
                          }
                          className="flex-1 inline-flex items-center justify-center gap-2 rounded-lg bg-rose-600 px-3.5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-500 cursor-pointer whitespace-nowrap"
                        >
                          <BookOpen className="h-4 w-4" />
                          <span>Rangli o‘qish</span>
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
                          onClick={() => {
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
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
