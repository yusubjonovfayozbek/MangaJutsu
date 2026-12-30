import React, { useMemo } from 'react';
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  Loader2,
  Pause,
  Play,
  RotateCcw,
  SlidersHorizontal,
} from 'lucide-react';
import type {
  CloudAiResolution,
  ColorEngineMode,
  MangaSeries,
} from '../types/manga';

interface QueueViewProps {
  mangas: MangaSeries[];
  engineMode: ColorEngineMode;
  cloudAiResolution: CloudAiResolution;
  isQueueRunning: boolean;
  activePageId: string | null;
  onToggleQueue: () => void;
  onStartColorAllPending: () => void;
  onRetryErrors: () => void;
  onRecolorAllPages: () => void;
  onPrioritizePage: (mangaId: string, chapterId: string, pageId: string) => void;
  onOpenReader: (mangaId: string, chapterId: string, pageIndex?: number) => void;
  onOpenPageInStudio: (mangaId: string, chapterId: string, pageId: string) => void;
}

export const QueueView: React.FC<QueueViewProps> = ({
  mangas,
  engineMode,
  cloudAiResolution,
  isQueueRunning,
  activePageId,
  onToggleQueue,
  onStartColorAllPending,
  onRetryErrors,
  onRecolorAllPages,
  onPrioritizePage,
  onOpenReader,
  onOpenPageInStudio,
}) => {
  const summary = useMemo(() => {
    let total = 0;
    let done = 0;
    let pending = 0;
    let processing = 0;
    let errors = 0;
    let lastError = '';
    for (const m of mangas) {
      for (const ch of m.chapters) {
        for (const p of ch.pages) {
          total++;
          if (p.status === 'done' && p.coloredUrl) done++;
          else if (p.status === 'processing') processing++;
          else if (p.status === 'error') {
            errors++;
            if (p.errorMessage) lastError = p.errorMessage;
          } else pending++;
        }
      }
    }
    return { total, done, pending, processing, errors, lastError };
  }, [mangas]);

  const progressPct =
    summary.total > 0 ? Math.round((summary.done / summary.total) * 100) : 0;

  const activeEngineLabel =
    engineMode === 'cloud-ai'
      ? `Sharky172 AI (${cloudAiResolution}px)`
      : engineMode === 'binitdox'
      ? 'BinitDOX / FJ GPU'
      : 'Tezkor ichki rejim';

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-8 space-y-8">
      {/* Header & Controls */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-white/[0.08] pb-6">
        <div>
          <h1 className="font-display text-3xl font-bold tracking-tight text-zinc-50">
            Avtomatik ranglash navbati
          </h1>
          <p className="mt-1.5 text-sm text-zinc-400">
            Faol dvigatel: <span className="text-zinc-200 font-medium">{activeEngineLabel}</span> · Sahifalar ketma-ket ranglanadi va saqlanadi
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          {summary.pending > 0 || summary.processing > 0 ? (
            <button
              type="button"
              onClick={onToggleQueue}
              className="inline-flex items-center gap-2 rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-500 cursor-pointer whitespace-nowrap"
            >
              {isQueueRunning ? (
                <>
                  <Pause className="h-4 w-4" />
                  <span>Navbatni to‘xtatib turish</span>
                </>
              ) : (
                <>
                  <Play className="h-4 w-4" />
                  <span>Ranglashni davom ettirish</span>
                </>
              )}
            </button>
          ) : (
            <button
              type="button"
              onClick={onRecolorAllPages}
              className="inline-flex items-center gap-2 rounded-lg border border-white/[0.12] px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              <span>
                {engineMode === 'cloud-ai'
                  ? 'Hammasini AI bilan qayta ranglash'
                  : 'Hammasini qayta ranglash'}
              </span>
            </button>
          )}

          {summary.pending > 0 && !isQueueRunning && (
            <button
              type="button"
              onClick={onStartColorAllPending}
              className="inline-flex items-center gap-2 rounded-lg border border-white/[0.12] px-4 py-2.5 text-sm font-medium text-zinc-200 hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
            >
              <Play className="h-4 w-4 text-rose-500" />
              <span>Barcha navbatni ishga tushirish</span>
            </button>
          )}

          {summary.errors > 0 && (
            <button
              type="button"
              onClick={onRetryErrors}
              className="inline-flex items-center gap-2 rounded-lg border border-rose-500/40 px-4 py-2.5 text-sm font-medium text-rose-300 hover:bg-rose-500/10 cursor-pointer whitespace-nowrap"
            >
              <RotateCcw className="h-4 w-4" />
              <span>Xatolarni qayta urinish ({summary.errors})</span>
            </button>
          )}
        </div>
      </div>

      {/* Overall Progress Panel */}
      <div className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-4 text-sm text-zinc-300 tabular-nums">
            <span>
              Jami: <strong className="font-mono text-zinc-50">{summary.total}</strong>
            </span>
            <span className="text-zinc-600">·</span>
            <span>
              Ranglangan:{' '}
              <strong className="font-mono text-emerald-400">{summary.done}</strong>
            </span>
            <span className="text-zinc-600">·</span>
            <span>
              Navbatda:{' '}
              <strong className="font-mono text-amber-400">
                {summary.pending + summary.processing}
              </strong>
            </span>
          </div>
          <span className="font-mono text-xl font-semibold tabular-nums text-zinc-50">
            {progressPct}%
          </span>
        </div>

        <div className="h-2.5 w-full overflow-hidden rounded-full bg-zinc-900">
          <div
            className="h-full rounded-full bg-rose-600 transition-all duration-300"
            style={{ width: `${progressPct}%` }}
          />
        </div>

        {summary.errors > 0 && summary.lastError && (
          <div className="flex items-start gap-2.5 rounded-xl border border-rose-500/30 bg-rose-500/10 px-4 py-3 text-xs text-rose-200">
            <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
            <span>
              Oxirgi xatolik: {summary.lastError} — qayta urinish uchun sahifani yoki yuqoridagi tugmani bosing.
            </span>
          </div>
        )}
      </div>

      {/* Per-Manga Chapters & Live Page Grids */}
      <div className="space-y-6">
        {mangas.map((manga) => (
          <section
            key={manga.id}
            className="rounded-2xl border border-white/[0.08] bg-[#121216] p-6 space-y-5"
          >
            <div className="flex flex-wrap items-center justify-between gap-4">
              <div className="flex items-center gap-4">
                <img
                  src={manga.coverUrl}
                  alt={manga.title}
                  referrerPolicy="no-referrer"
                  className="h-14 w-11 rounded-lg object-cover border border-white/[0.1]"
                />
                <div>
                  <h2 className="font-display text-lg font-bold text-zinc-50">
                    {manga.title}
                  </h2>
                  <p className="text-xs text-zinc-400">
                    {manga.author} · {manga.chapters.length} bob
                  </p>
                </div>
              </div>

              {manga.chapters[0] && (
                <button
                  type="button"
                  onClick={() => onOpenReader(manga.id, manga.chapters[0].id, 0)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] px-3.5 py-2 text-xs font-semibold text-zinc-100 hover:bg-white/[0.06] cursor-pointer whitespace-nowrap"
                >
                  <BookOpen className="h-3.5 w-3.5 text-rose-500" />
                  <span>Rangli o‘qish</span>
                </button>
              )}
            </div>

            {manga.chapters.map((chapter) => {
              const chDone = chapter.pages.filter((p) => p.status === 'done' && p.coloredUrl).length;
              return (
                <div key={chapter.id} className="space-y-3 border-t border-white/[0.06] pt-4">
                  <div className="flex items-center justify-between text-xs text-zinc-400 tabular-nums">
                    <span className="font-medium text-zinc-200">{chapter.title}</span>
                    <span>
                      {chDone} / {chapter.pages.length} sahifa tayyor
                    </span>
                  </div>

                  <div className="grid grid-cols-2 sm:grid-cols-4 md:grid-cols-6 lg:grid-cols-8 gap-3">
                    {chapter.pages.map((page) => {
                      const isActive = activePageId === page.id || page.status === 'processing';
                      return (
                        <div
                          key={page.id}
                          title={
                            page.status === 'error'
                              ? page.errorMessage || "Qayta urinish uchun bosing"
                              : undefined
                          }
                          className={`group relative aspect-[3/4] overflow-hidden rounded-xl border transition-colors bg-zinc-950 ${
                            isActive
                              ? 'border-rose-500'
                              : page.status === 'error'
                              ? 'border-rose-500/50'
                              : 'border-white/[0.08] hover:border-white/[0.2]'
                          }`}
                        >
                          <img
                            src={page.coloredUrl || page.originalUrl}
                            alt={page.name}
                            referrerPolicy="no-referrer"
                            onClick={() => {
                              if (page.status === 'error') {
                                onPrioritizePage(manga.id, chapter.id, page.id);
                              } else if (page.coloredUrl) {
                                onOpenReader(manga.id, chapter.id, page.index);
                              } else {
                                onPrioritizePage(manga.id, chapter.id, page.id);
                              }
                            }}
                            className="h-full w-full object-cover cursor-pointer"
                          />

                          {isActive && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/55 backdrop-blur-[1px]">
                              <Loader2 className="h-5 w-5 animate-spin text-rose-500" />
                              <span className="mt-1.5 text-[11px] font-medium text-white">
                                {engineMode === 'local' ? 'Ranglanmoqda' : 'AI ranglanmoqda'}
                              </span>
                            </div>
                          )}

                          <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-center justify-between bg-gradient-to-t from-black/90 via-black/50 to-transparent px-2 py-1.5 text-[11px] font-mono tabular-nums">
                            <span className="text-zinc-200">#{page.index + 1}</span>
                            {page.status === 'done' && page.coloredUrl ? (
                              <span className="inline-flex items-center gap-1 text-emerald-400">
                                <CheckCircle2 className="h-3 w-3" />
                                {page.fromDatabase
                                  ? 'Baza'
                                  : page.coloredBy === 'cloud-ai'
                                  ? 'AI'
                                  : page.coloredBy === 'binitdox'
                                  ? 'GPU'
                                  : page.processingMs
                                  ? `${(page.processingMs / 1000).toFixed(1)}s`
                                  : 'Tayyor'}
                              </span>
                            ) : page.status === 'error' ? (
                              <span className="text-rose-400">Xato · Qayta</span>
                            ) : (
                              <span className="text-zinc-400">Kutilmoqda</span>
                            )}
                          </div>

                          <button
                            type="button"
                            title="Nuqtali studiyada ochish"
                            onClick={() =>
                              onOpenPageInStudio(manga.id, chapter.id, page.id)
                            }
                            className="absolute right-1.5 top-1.5 rounded bg-black/75 p-1.5 text-zinc-200 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-rose-600 cursor-pointer"
                          >
                            <SlidersHorizontal className="h-3 w-3" />
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>
        ))}
      </div>
    </div>
  );
};
