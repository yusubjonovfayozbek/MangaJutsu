import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type {
  AppSettings,
  ColorEngineMode,
  ColorStylePreset,
  MangaChapter,
  MangaSeries,
  PointMatch,
} from './types/manga';
import { DEFAULT_APP_SETTINGS, DEFAULT_MANGANINJA_PARAMS } from './types/manga';
import {
  deleteMangaFromDB,
  isSeeded,
  loadAllMangas,
  loadSettings,
  markSeeded,
  saveManga,
  saveSettings,
} from './lib/storage';
import { createSeedMangas } from './data/seedMangas';
import { colorizeMangaPage } from './engine/mangaColorizer';
import { TopBar, type ActiveView } from './components/TopBar';
import { LibraryView } from './components/LibraryView';
import { RussianCatalogView } from './components/RussianCatalogView';
import { QueueView } from './components/QueueView';
import { PointStudioView } from './components/PointStudioView';
import { SettingsView } from './components/SettingsView';
import { ImportModal } from './components/ImportModal';
import { MangaReader } from './components/MangaReader';

interface ReaderTarget {
  mangaId: string;
  chapterId: string;
  pageIndex: number;
}

interface StudioSelection {
  mangaId: string;
  chapterId: string;
  pageId: string;
}

export function App() {
  const [mangas, setMangas] = useState<MangaSeries[]>([]);
  const [settings, setSettings] = useState<AppSettings>(DEFAULT_APP_SETTINGS);
  const [isLoaded, setIsLoaded] = useState(false);

  const [activeView, setActiveView] = useState<ActiveView>('library');
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [readerTarget, setReaderTarget] = useState<ReaderTarget | null>(null);
  const [studioSelection, setStudioSelection] = useState<StudioSelection | null>(null);

  const [isQueueRunning, setIsQueueRunning] = useState(true);
  const [activePageId, setActivePageId] = useState<string | null>(null);

  // Refs to keep background worker loop synchronized with latest state
  const mangasRef = useRef<MangaSeries[]>([]);
  const settingsRef = useRef<AppSettings>(DEFAULT_APP_SETTINGS);
  const priorityPageRef = useRef<{
    mangaId: string;
    chapterId: string;
    pageId: string;
  } | null>(null);
  const workerBusyRef = useRef(false);

  useEffect(() => {
    mangasRef.current = mangas;
  }, [mangas]);

  useEffect(() => {
    settingsRef.current = settings;
  }, [settings]);

  // Initial load from IndexedDB + first-time seed
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const [loadedSettings, loadedMangas, seeded] = await Promise.all([
        loadSettings(),
        loadAllMangas(),
        isSeeded(),
      ]);

      if (cancelled) return;

      let initialMangas = loadedMangas;
      if (!seeded && loadedMangas.length === 0) {
        const seeds = createSeedMangas();
        await Promise.all(seeds.map((m) => saveManga(m)));
        await markSeeded();
        initialMangas = seeds;
      }

      // Reset any stuck 'processing' statuses from an interrupted session back to 'pending'
      const normalized = initialMangas.map((m) => ({
        ...m,
        chapters: m.chapters.map((ch) => ({
          ...ch,
          pages: ch.pages.map((p) =>
            p.status === 'processing' ? { ...p, status: 'pending' as const } : p
          ),
        })),
      }));

      setSettings(loadedSettings);
      setMangas(normalized);
      setIsLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  // Helper to update a single manga in state and persist to IndexedDB
  const updateManga = useCallback(
    (mangaId: string, updater: (prev: MangaSeries) => MangaSeries) => {
      setMangas((prevList) => {
        let updatedTarget: MangaSeries | null = null;
        const nextList = prevList.map((m) => {
          if (m.id !== mangaId) return m;
          updatedTarget = updater(m);
          return updatedTarget;
        });
        if (updatedTarget) {
          saveManga(updatedTarget).catch(() => {});
        }
        return nextList;
      });
    },
    []
  );

  const pendingCount = useMemo(() => {
    let count = 0;
    for (const m of mangas) {
      for (const ch of m.chapters) {
        for (const p of ch.pages) {
          if (p.status === 'pending' || p.status === 'processing') count++;
        }
      }
    }
    return count;
  }, [mangas]);

  // Background MangaNinja Auto-Colorization Queue Worker
  useEffect(() => {
    if (!isLoaded || !isQueueRunning) return;
    if (workerBusyRef.current) return;

    const findNextJob = () => {
      const list = mangasRef.current;

      // 1. Check prioritized page (e.g., page the user is actively reading!)
      const prio = priorityPageRef.current;
      if (prio) {
        const pm = list.find((m) => m.id === prio.mangaId);
        const pch = pm?.chapters.find((c) => c.id === prio.chapterId);
        const pp = pch?.pages.find((p) => p.id === prio.pageId);
        priorityPageRef.current = null;
        if (pm && pch && pp && pp.status === 'pending') {
          return { manga: pm, chapter: pch, page: pp };
        }
      }

      // 2. Otherwise pick the first pending page across all imported manga
      for (const m of list) {
        for (const ch of m.chapters) {
          for (const p of ch.pages) {
            if (p.status === 'pending') {
              return { manga: m, chapter: ch, page: p };
            }
          }
        }
      }
      return null;
    };

    const job = findNextJob();
    if (!job) {
      setActivePageId(null);
      return;
    }

    workerBusyRef.current = true;
    setActivePageId(job.page.id);

    // Mark page as processing
    updateManga(job.manga.id, (m) => ({
      ...m,
      chapters: m.chapters.map((ch) =>
        ch.id !== job.chapter.id
          ? ch
          : {
              ...ch,
              pages: ch.pages.map((p) =>
                p.id === job.page.id
                  ? { ...p, status: 'processing' as const, errorMessage: undefined }
                  : p
              ),
            }
      ),
    }));

    const run = async () => {
      // Yield one animation frame so UI stays silky responsive while processing
      await new Promise((r) => setTimeout(r, 40));

      try {
        const curSettings = settingsRef.current;
        const result = await colorizeMangaPage(job.page.originalUrl, {
          referenceUrl: job.manga.referenceUrl,
          params: {
            ...job.manga.params,
            preserveSpeechBubbles: curSettings.preserveSpeechBubbles,
          },
          points: job.page.points,
          engineMode: curSettings.engineMode,
          cloudAiResolution: curSettings.cloudAiResolution,
          binitdoxServerUrl: curSettings.binitdoxServerUrl,
          fjSuperResolution: curSettings.fjSuperResolution,
          fileName: job.page.name,
        });

        updateManga(job.manga.id, (m) => ({
          ...m,
          updatedAt: Date.now(),
          chapters: m.chapters.map((ch) =>
            ch.id !== job.chapter.id
              ? ch
              : {
                  ...ch,
                  pages: ch.pages.map((p) =>
                    p.id === job.page.id
                      ? {
                          ...p,
                          coloredUrl: result.coloredUrl,
                          width: result.width,
                          height: result.height,
                          processingMs: result.processingMs,
                          coloredBy: result.coloredBy,
                          coloredAt: Date.now(),
                          status: 'done' as const,
                          errorMessage: undefined,
                        }
                      : p
                  ),
                }
          ),
        }));
      } catch (err) {
        const msg =
          err instanceof Error ? err.message : "Sahifani ranglashda xatolik yuz berdi";
        updateManga(job.manga.id, (m) => ({
          ...m,
          chapters: m.chapters.map((ch) =>
            ch.id !== job.chapter.id
              ? ch
              : {
                  ...ch,
                  pages: ch.pages.map((p) =>
                    p.id === job.page.id
                      ? { ...p, status: 'error' as const, errorMessage: msg }
                      : p
                  ),
                }
          ),
        }));
      } finally {
        workerBusyRef.current = false;
        setActivePageId(null);
      }
    };

    run();
  }, [isLoaded, isQueueRunning, mangas, updateManga]);

  // Handlers
  const handleImportNewManga = (newManga: MangaSeries, startColoring: boolean) => {
    setMangas((prev) => [newManga, ...prev]);
    saveManga(newManga).catch(() => {});
    if (startColoring) {
      setIsQueueRunning(true);
    }
    setActiveView('library');
  };

  const handleAppendChapter = (
    mangaId: string,
    chapter: MangaChapter,
    referenceUrl: string | undefined,
    startColoring: boolean
  ) => {
    updateManga(mangaId, (m) => ({
      ...m,
      referenceUrl: referenceUrl || m.referenceUrl,
      updatedAt: Date.now(),
      chapters: [...m.chapters, chapter],
    }));
    if (startColoring) {
      setIsQueueRunning(true);
    }
  };

  const handleImportRemoteChapter = (
    remoteManga: {
      id: string;
      title: string;
      author: string;
      genre: string;
      description: string;
      coverUrl: string;
    },
    chapter: MangaChapter,
    style: ColorStylePreset,
    openImmediately: boolean
  ) => {
    const existing = mangasRef.current.find((m) => m.id === remoteManga.id);
    if (existing) {
      const alreadyHasChapter = existing.chapters.some((c) => c.id === chapter.id);
      if (!alreadyHasChapter) {
        updateManga(existing.id, (m) => ({
          ...m,
          updatedAt: Date.now(),
          chapters: [...m.chapters, chapter].sort((a, b) => a.number - b.number),
        }));
      }
    } else {
      const now = Date.now();
      const created: MangaSeries = {
        id: remoteManga.id,
        title: remoteManga.title,
        author: remoteManga.author,
        genre: remoteManga.genre,
        description: remoteManga.description,
        coverUrl: remoteManga.coverUrl,
        referenceUrl: remoteManga.coverUrl,
        params: {
          ...DEFAULT_MANGANINJA_PARAMS,
          style,
          isLineart: true,
        },
        chapters: [chapter],
        createdAt: now,
        updatedAt: now,
      };
      setMangas((prev) => [created, ...prev]);
      saveManga(created).catch(() => {});
    }

    if (chapter.pages[0]) {
      priorityPageRef.current = {
        mangaId: remoteManga.id,
        chapterId: chapter.id,
        pageId: chapter.pages[0].id,
      };
    }
    setIsQueueRunning(true);

    if (openImmediately) {
      setReaderTarget({
        mangaId: remoteManga.id,
        chapterId: chapter.id,
        pageIndex: 0,
      });
    }
  };

  const handleRecolorManga = (
    mangaId: string,
    style: ColorStylePreset,
    referenceUrl?: string
  ) => {
    updateManga(mangaId, (m) => ({
      ...m,
      referenceUrl: referenceUrl ?? m.referenceUrl,
      updatedAt: Date.now(),
      params: { ...m.params, style },
      chapters: m.chapters.map((ch) => ({
        ...ch,
        pages: ch.pages.map((p) => ({
          ...p,
          status: 'pending' as const,
          errorMessage: undefined,
        })),
      })),
    }));
    setIsQueueRunning(true);
  };

  const handleRecolorChapter = (
    mangaId: string,
    chapterId: string,
    style: ColorStylePreset
  ) => {
    updateManga(mangaId, (m) => ({
      ...m,
      updatedAt: Date.now(),
      params: { ...m.params, style },
      chapters: m.chapters.map((ch) =>
        ch.id !== chapterId
          ? ch
          : {
              ...ch,
              pages: ch.pages.map((p) => ({
                ...p,
                status: 'pending' as const,
                errorMessage: undefined,
              })),
            }
      ),
    }));
    setIsQueueRunning(true);
  };

  const handleUpdateMangaReference = (mangaId: string, referenceUrl: string) => {
    updateManga(mangaId, (m) => ({
      ...m,
      referenceUrl,
      coverUrl: m.coverUrl || referenceUrl,
      params: { ...m.params, style: 'reference' },
      updatedAt: Date.now(),
      chapters: m.chapters.map((ch) => ({
        ...ch,
        pages: ch.pages.map((p) => ({
          ...p,
          status: 'pending' as const,
        })),
      })),
    }));
    setIsQueueRunning(true);
  };

  const handleDeleteManga = (mangaId: string) => {
    setMangas((prev) => prev.filter((m) => m.id !== mangaId));
    deleteMangaFromDB(mangaId).catch(() => {});
  };

  const handlePrioritizePage = (
    mangaId: string,
    chapterId: string,
    pageId: string
  ) => {
    updateManga(mangaId, (m) => ({
      ...m,
      chapters: m.chapters.map((ch) =>
        ch.id !== chapterId
          ? ch
          : {
              ...ch,
              pages: ch.pages.map((p) =>
                p.id === pageId && p.status === 'error'
                  ? { ...p, status: 'pending' as const, errorMessage: undefined }
                  : p
              ),
            }
      ),
    }));
    priorityPageRef.current = { mangaId, chapterId, pageId };
    setIsQueueRunning(true);
  };

  const handleRetryErrors = () => {
    setMangas((prev) => {
      const next = prev.map((m) => ({
        ...m,
        chapters: m.chapters.map((ch) => ({
          ...ch,
          pages: ch.pages.map((p) =>
            p.status === 'error'
              ? { ...p, status: 'pending' as const, errorMessage: undefined }
              : p
          ),
        })),
      }));
      next.forEach((m) => saveManga(m).catch(() => {}));
      return next;
    });
    setIsQueueRunning(true);
  };

  const handleRecolorAllPages = () => {
    setMangas((prev) => {
      const next = prev.map((m) => ({
        ...m,
        chapters: m.chapters.map((ch) => ({
          ...ch,
          pages: ch.pages.map((p) => ({
            ...p,
            status: 'pending' as const,
            errorMessage: undefined,
          })),
        })),
      }));
      next.forEach((m) => saveManga(m).catch(() => {}));
      return next;
    });
    setIsQueueRunning(true);
  };

  const handleSaveStudioPage = (
    mangaId: string,
    chapterId: string,
    pageId: string,
    coloredUrl: string,
    points: PointMatch[],
    referenceUrl?: string,
    coloredBy?: ColorEngineMode
  ) => {
    updateManga(mangaId, (m) => ({
      ...m,
      referenceUrl: referenceUrl || m.referenceUrl,
      updatedAt: Date.now(),
      chapters: m.chapters.map((ch) =>
        ch.id !== chapterId
          ? ch
          : {
              ...ch,
              pages: ch.pages.map((p) =>
                p.id === pageId
                  ? {
                      ...p,
                      coloredUrl,
                      points,
                      coloredBy: coloredBy ?? p.coloredBy,
                      status: 'done' as const,
                      errorMessage: undefined,
                      coloredAt: Date.now(),
                    }
                  : p
              ),
            }
      ),
    }));
  };

  const handleUpdateSettings = (next: AppSettings) => {
    setSettings(next);
    saveSettings(next).catch(() => {});
  };

  const handleRestoreSamples = () => {
    const seeds = createSeedMangas();
    setMangas((prev) => {
      const existingIds = new Set(prev.map((m) => m.id));
      const toAdd = seeds.filter((s) => !existingIds.has(s.id));
      toAdd.forEach((m) => saveManga(m).catch(() => {}));
      return [...prev, ...toAdd];
    });
    setIsQueueRunning(true);
  };

  // Active reader lookup
  const activeReaderManga = readerTarget
    ? mangas.find((m) => m.id === readerTarget.mangaId) ?? null
    : null;
  const activeReaderChapter =
    activeReaderManga && readerTarget
      ? activeReaderManga.chapters.find((c) => c.id === readerTarget.chapterId) ??
        activeReaderManga.chapters[0] ??
        null
      : null;

  if (!isLoaded) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#09090B] text-zinc-400">
        <div className="flex items-center gap-3 text-sm">
          <Loader2 className="h-5 w-5 animate-spin text-rose-600" />
          <span>Manga kutubxonasi yuklanmoqda...</span>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#09090B] text-zinc-100 flex flex-col">
      <TopBar
        activeView={activeView}
        onNavigate={(view) => setActiveView(view)}
        onOpenImport={() => setIsImportOpen(true)}
        pendingCount={pendingCount}
      />

      <main className="flex-1">
        {activeView === 'library' && (
          <LibraryView
            mangas={mangas}
            isQueueRunning={isQueueRunning}
            onOpenReader={(mangaId, chapterId, pageIndex = 0) =>
              setReaderTarget({ mangaId, chapterId, pageIndex })
            }
            onOpenImport={() => setIsImportOpen(true)}
            onOpenCatalog={() => setActiveView('catalog')}
            onStartColorAll={() => setIsQueueRunning(true)}
            onRecolorManga={handleRecolorManga}
            onDeleteManga={handleDeleteManga}
            onOpenPageInStudio={(mangaId, chapterId, pageId) => {
              setStudioSelection({ mangaId, chapterId, pageId });
              setActiveView('studio');
            }}
            onUpdateMangaReference={handleUpdateMangaReference}
          />
        )}

        {activeView === 'catalog' && (
          <RussianCatalogView
            existingMangas={mangas}
            defaultStyle={settings.defaultStyle}
            onImportRemoteChapter={handleImportRemoteChapter}
            onOpenReader={(mangaId, chapterId) =>
              setReaderTarget({ mangaId, chapterId, pageIndex: 0 })
            }
          />
        )}

        {activeView === 'queue' && (
          <QueueView
            mangas={mangas}
            engineMode={settings.engineMode}
            cloudAiResolution={settings.cloudAiResolution}
            isQueueRunning={isQueueRunning}
            activePageId={activePageId}
            onToggleQueue={() => setIsQueueRunning((v) => !v)}
            onStartColorAllPending={() => setIsQueueRunning(true)}
            onRetryErrors={handleRetryErrors}
            onRecolorAllPages={handleRecolorAllPages}
            onPrioritizePage={handlePrioritizePage}
            onOpenReader={(mangaId, chapterId, pageIndex = 0) =>
              setReaderTarget({ mangaId, chapterId, pageIndex })
            }
            onOpenPageInStudio={(mangaId, chapterId, pageId) => {
              setStudioSelection({ mangaId, chapterId, pageId });
              setActiveView('studio');
            }}
          />
        )}

        {activeView === 'studio' && (
          <PointStudioView
            mangas={mangas}
            settings={settings}
            initialSelection={studioSelection}
            onSaveColoredPage={handleSaveStudioPage}
          />
        )}

        {activeView === 'settings' && (
          <SettingsView
            settings={settings}
            onUpdateSettings={handleUpdateSettings}
            onRestoreSamples={handleRestoreSamples}
          />
        )}
      </main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-white/[0.06] mt-12">
        <div className="mx-auto flex max-w-[1400px] flex-wrap items-center justify-between gap-4 px-6 py-6 text-xs text-zinc-500">
          <span>MangaNinja Studio — Mangani avtomatik ranglash va rangli o‘qish</span>
          <div className="flex items-center gap-5">
            <button
              type="button"
              onClick={() => setActiveView('library')}
              className="hover:text-zinc-300 transition-colors cursor-pointer"
            >
              Kutubxona
            </button>
            <button
              type="button"
              onClick={() => setActiveView('queue')}
              className="hover:text-zinc-300 transition-colors cursor-pointer"
            >
              Ranglash navbati
            </button>
            <button
              type="button"
              onClick={() => setIsImportOpen(true)}
              className="hover:text-zinc-300 transition-colors cursor-pointer"
            >
              Manga import
            </button>
          </div>
        </div>
      </footer>

      {/* Import Modal */}
      <ImportModal
        isOpen={isImportOpen}
        existingMangas={mangas}
        defaultStyle={settings.defaultStyle}
        defaultAutoColor={settings.autoColorOnImport}
        onClose={() => setIsImportOpen(false)}
        onImportNewManga={handleImportNewManga}
        onAppendChapter={handleAppendChapter}
      />

      {/* Fullscreen Color Manga Reader */}
      {activeReaderManga && activeReaderChapter && (
        <MangaReader
          manga={activeReaderManga}
          chapter={activeReaderChapter}
          initialPageIndex={readerTarget?.pageIndex ?? 0}
          engineMode={settings.engineMode}
          defaultReadingMode={settings.defaultReadingMode}
          defaultDirection={settings.defaultDirection}
          onExit={() => setReaderTarget(null)}
          onSwitchChapter={(chapterId) =>
            setReaderTarget({
              mangaId: activeReaderManga.id,
              chapterId,
              pageIndex: 0,
            })
          }
          onPageChanged={(chapterId, pageIndex) => {
            updateManga(activeReaderManga.id, (m) => ({
              ...m,
              chapters: m.chapters.map((ch) =>
                ch.id === chapterId ? { ...ch, lastReadPageIndex: pageIndex } : ch
              ),
            }));
          }}
          onPrioritizePage={handlePrioritizePage}
          onRetryPage={handlePrioritizePage}
          onRecolorChapter={handleRecolorChapter}
          onOpenPageInStudio={(mangaId, chapterId, pageId) => {
            setReaderTarget(null);
            setStudioSelection({ mangaId, chapterId, pageId });
            setActiveView('studio');
          }}
        />
      )}
    </div>
  );
}

export default App;
