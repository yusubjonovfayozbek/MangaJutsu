import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Loader2 } from 'lucide-react';
import type { User } from 'firebase/auth';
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
  saveMangasBatch,
  saveSettings,
} from './lib/storage';
import { loadMangasFromSupabase, syncMangaToSupabase } from './lib/supabase';
import {
  signInWithGoogle,
  signOutGoogle,
  subscribeAuth,
  testConnection,
} from './lib/firebase';
import {
  fetchColoredPageFromDb,
  fetchColoredPagesForChapter,
  fetchManualMangasFromDb,
  fetchSharedChapterPages,
  sanitizeFirestoreId,
  saveColoredPageToDb,
  saveUploadedMangaToDb,
} from './lib/coloredCache';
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
  const [isAutoImporting, setIsAutoImporting] = useState(false);
  const [autoImportProgress, setAutoImportProgress] = useState<{
    loaded: number;
    total: number;
    isComplete: boolean;
    isPaused: boolean;
  }>({ loaded: 0, total: 0, isComplete: false, isPaused: false });
  const [importTrigger, setImportTrigger] = useState(0);
  const autoImportPausedRef = useRef(false);
  const [authUser, setAuthUser] = useState<User | null>(null);
  const forcedRecolorIdsRef = useRef<Set<string>>(new Set());

  // Initialize Firebase connection probe and Auth listener
  useEffect(() => {
    testConnection().catch(() => {});
    const unsub = subscribeAuth((user) => {
      setAuthUser(user);
    });
    return unsub;
  }, []);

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

  // Initial load from IndexedDB + Supabase + first-time seed
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const loadedSettings = await loadSettings();
      const [loadedMangas, supabaseMangas, manualDbMangas, seeded] = await Promise.all([
        loadAllMangas(),
        loadMangasFromSupabase(loadedSettings.supabaseUrl, loadedSettings.supabaseKey),
        fetchManualMangasFromDb(),
        isSeeded(),
      ]);

      if (cancelled) return;

      // Merge local IndexedDB + Supabase + Firestore manual uploaded mangas
      const mangaMap = new Map<string, MangaSeries>();
      for (const m of loadedMangas) {
        mangaMap.set(m.id, m);
      }
      for (const mm of manualDbMangas) {
        const local = mangaMap.get(mm.id);
        if (!local) {
          mangaMap.set(mm.id, mm);
        } else {
          const chMap = new Map(local.chapters.map((c) => [c.id, c]));
          for (const ch of mm.chapters) {
            if (!chMap.has(ch.id)) {
              local.chapters.push(ch);
            }
          }
          local.chapters.sort((a, b) => a.number - b.number);
          mangaMap.set(mm.id, local);
        }
      }
      for (const sm of supabaseMangas) {
        const local = mangaMap.get(sm.id);
        if (!local) {
          mangaMap.set(sm.id, sm);
        } else {
          // Merge chapters and pages
          const chMap = new Map(local.chapters.map((c) => [c.id, c]));
          for (const sch of sm.chapters) {
            const localCh = chMap.get(sch.id);
            if (!localCh) {
              local.chapters.push(sch);
            } else {
              const pMap = new Map(localCh.pages.map((p) => [p.id, p]));
              for (const sp of sch.pages) {
                const localP = pMap.get(sp.id);
                if (!localP || (!localP.coloredUrl && sp.coloredUrl)) {
                  pMap.set(sp.id, sp);
                }
              }
              localCh.pages = Array.from(pMap.values()).sort((a, b) => a.index - b.index);
            }
          }
          mangaMap.set(sm.id, local);
        }
      }

      let initialMangas = Array.from(mangaMap.values());
      if (!seeded && initialMangas.length === 0) {
        const seeds = createSeedMangas();
        await Promise.all(seeds.map((m) => saveManga(m)));
        await markSeeded();
        initialMangas = seeds;
      }

      // Normalize legacy seed manga genres to clean Russian as well
      const LEGACY_SEED_GENRES: Record<string, string> = {
        'sample-crimson-tokyo': 'Сёнэн · Экшен',
        'sample-sky-navigator': 'Приключения · Научная фантастика',
        'sample-manganinja-classic': 'Экшен · Сверхъестественное',
      };

      // Reset any stuck 'processing' statuses from an interrupted session back to 'pending'
      const normalized = initialMangas.map((m) => ({
        ...m,
        genre: LEGACY_SEED_GENRES[m.id] || m.genre,
        remoteMangaDexId:
          m.remoteMangaDexId || (m.id.startsWith('ru-') ? m.id.slice(3) : undefined),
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

  // Automatically import ALL Russian-translated mangas across ALL genres (~5,906 titles)
  useEffect(() => {
    if (!isLoaded) return;
    let cancelled = false;

    const SYNC_KEY = 'manganinja_all_ru_sync_v2';
    const mergeRemoteBatch = (
      remoteItems: Array<{
        id: string;
        title: string;
        author: string;
        genre: string;
        description: string;
        coverUrl: string;
      }>,
      orderBase: number
    ) => {
      if (remoteItems.length === 0) return;
      const now = Date.now();
      setMangas((prev) => {
        const existingMap = new Map(prev.map((m) => [m.id, m]));
        const toPersist: MangaSeries[] = [];
        const added: MangaSeries[] = [];

        for (let i = 0; i < remoteItems.length; i++) {
          const item = remoteItems[i];
          const localId = `ru-${item.id}`;
          const existing = existingMap.get(localId);

          if (existing) {
            if (!existing.remoteMangaDexId || (existing.chapters.length === 0 && existing.genre !== item.genre)) {
              const upgraded: MangaSeries = {
                ...existing,
                genre: item.genre || existing.genre,
                remoteMangaDexId: item.id,
              };
              existingMap.set(localId, upgraded);
              toPersist.push(upgraded);
            }
          } else {
            const ts = now - (orderBase + i) * 10;
            const created: MangaSeries = {
              id: localId,
              remoteMangaDexId: item.id,
              title: item.title,
              author: item.author,
              genre: item.genre,
              description: item.description,
              coverUrl: item.coverUrl,
              referenceUrl: item.coverUrl,
              params: {
                ...DEFAULT_MANGANINJA_PARAMS,
                style: settingsRef.current.defaultStyle,
                isLineart: true,
              },
              chapters: [],
              createdAt: ts,
              updatedAt: ts,
            };
            added.push(created);
            toPersist.push(created);
          }
        }

        if (toPersist.length > 0) {
          saveMangasBatch(toPersist).catch(() => {});
        }

        const updatedExisting = prev.map((m) => existingMap.get(m.id) || m);
        return added.length > 0 ? [...updatedExisting, ...added] : updatedExisting;
      });
    };

    (async () => {
      let savedSync: { offset?: number; total?: number; complete?: boolean } = {};
      try {
        savedSync = JSON.parse(localStorage.getItem(SYNC_KEY) || '{}') as {
          offset?: number;
          total?: number;
          complete?: boolean;
        };
      } catch {
        savedSync = {};
      }

      // Skip full re-scan if already synced ALL titles and local library is populated
      const localRuCount = mangasRef.current.filter((m) => m.id.startsWith('ru-')).length;
      if (savedSync.complete && savedSync.total && localRuCount >= savedSync.total * 0.9 && importTrigger === 0) {
        setAutoImportProgress({
          loaded: localRuCount,
          total: savedSync.total,
          isComplete: true,
          isPaused: false,
        });
        return;
      }

      setIsAutoImporting(true);

      try {
        // Phase 1: quick diverse mix so all 18 Russian genres show immediately
        if ((savedSync.offset ?? 0) === 0) {
          const res = await fetch('/api/ru-manga/auto-library');
          if (res.ok && !cancelled) {
            const json = (await res.json()) as {
              items?: Array<{
                id: string;
                title: string;
                author: string;
                genre: string;
                description: string;
                coverUrl: string;
              }>;
            };
            if (json.items && json.items.length > 0) {
              mergeRemoteBatch(json.items, 0);
            }
          }
        }

        // Phase 2: stream ALL Russian mangas 100 at a time from /api/ru-manga/all
        const pageSize = 100;
        let offset = importTrigger > 0 && savedSync.complete ? 0 : (savedSync.offset ?? 0);
        let total = savedSync.total ?? 0;

        while (!cancelled && offset < 10000) {
          if (autoImportPausedRef.current) {
            setAutoImportProgress({
              loaded: offset,
              total,
              isComplete: false,
              isPaused: true,
            });
            setIsAutoImporting(false);
            return;
          }

          const res = await fetch(`/api/ru-manga/all?offset=${offset}&limit=${pageSize}`);
          if (!res.ok) {
            // Brief backoff on rate limit (429) or transient error, then retry once
            if (res.status === 429) {
              await new Promise((r) => setTimeout(r, 2500));
              continue;
            }
            break;
          }

          const json = (await res.json()) as {
            total?: number;
            hasMore?: boolean;
            items?: Array<{
              id: string;
              title: string;
              author: string;
              genre: string;
              description: string;
              coverUrl: string;
            }>;
          };
          if (cancelled) break;

          const items = json.items ?? [];
          total = json.total ?? total;

          if (items.length > 0) {
            mergeRemoteBatch(items, 100 + offset);
            offset += items.length;
          }

          const isComplete = !json.hasMore || items.length === 0 || offset >= total;
          try {
            localStorage.setItem(
              SYNC_KEY,
              JSON.stringify({ offset, total, complete: isComplete })
            );
          } catch {
            // ignore storage quota errors
          }

          setAutoImportProgress({
            loaded: Math.min(offset, total || offset),
            total: total || offset,
            isComplete,
            isPaused: false,
          });

          if (isComplete) break;

          // Polite pause between batches to avoid rate limits
          await new Promise((r) => setTimeout(r, 350));
        }
      } catch {
        // Keep existing library intact if offline
      } finally {
        if (!cancelled) {
          setIsAutoImporting(false);
        }
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [isLoaded, importTrigger]);

  const handleToggleAutoImportPause = useCallback(() => {
    if (autoImportPausedRef.current) {
      autoImportPausedRef.current = false;
      setAutoImportProgress((p) => ({ ...p, isPaused: false }));
      setImportTrigger((v) => v + 1);
    } else {
      autoImportPausedRef.current = true;
      setAutoImportProgress((p) => ({ ...p, isPaused: true }));
    }
  }, []);

  const handleRestartFullImport = useCallback(() => {
    autoImportPausedRef.current = false;
    try {
      localStorage.removeItem('manganinja_all_ru_sync_v2');
    } catch {
      // ignore
    }
    setAutoImportProgress({ loaded: 0, total: 0, isComplete: false, isPaused: false });
    setImportTrigger((v) => v + 1);
  }, []);

  // Helper to update a single manga in state and persist to IndexedDB + Supabase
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
          syncMangaToSupabase(
            updatedTarget,
            settingsRef.current.supabaseUrl,
            settingsRef.current.supabaseKey
          ).catch(() => {});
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
        const isForcedRecolor = forcedRecolorIdsRef.current.has(job.page.id);
        if (isForcedRecolor) {
          forcedRecolorIdsRef.current.delete(job.page.id);
        }

        // STRICT DB-FIRST CHECK: Never run AI if the colored page already exists in Firestore DB or locally!
        if (!isForcedRecolor) {
          if (job.page.coloredUrl) {
            updateManga(job.manga.id, (m) => ({
              ...m,
              chapters: m.chapters.map((ch) =>
                ch.id !== job.chapter.id
                  ? ch
                  : {
                      ...ch,
                      pages: ch.pages.map((p) =>
                        p.id === job.page.id
                          ? { ...p, status: 'done' as const, errorMessage: undefined }
                          : p
                      ),
                    }
              ),
            }));
            return;
          }

          const cached = await fetchColoredPageFromDb(job.page.id);
          if (cached && cached.coloredUrl) {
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
                              coloredUrl: cached.coloredUrl,
                              width: cached.width,
                              height: cached.height,
                              processingMs: cached.processingMs,
                              coloredBy: cached.coloredBy,
                              fromDatabase: true,
                              coloredAt: Date.now(),
                              status: 'done' as const,
                              errorMessage: undefined,
                            }
                          : p
                      ),
                    }
              ),
            }));
            return;
          }
        }

        // Not in DB yet -> colorize with AI once and immediately save to shared database!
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

        let finalColoredUrl = result.coloredUrl;
        // Persist to Firestore / Firebase Storage so future visitors fetch it straight from DB
        const dbSave = await saveColoredPageToDb({
          manga: job.manga,
          chapterId: job.chapter.id,
          pageId: job.page.id,
          pageIndex: job.page.index,
          originalUrl: job.page.originalUrl,
          coloredDataUrl: result.coloredUrl,
          coloredBy: result.coloredBy,
          width: result.width,
          height: result.height,
          processingMs: result.processingMs,
        }).catch(() => ({ saved: false, storedUrl: result.coloredUrl }));

        if (dbSave.saved && dbSave.storedUrl) {
          finalColoredUrl = dbSave.storedUrl;
        }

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
                          coloredUrl: finalColoredUrl,
                          width: result.width,
                          height: result.height,
                          processingMs: result.processingMs,
                          coloredBy: result.coloredBy,
                          fromDatabase: false,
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
  const handleImportNewManga = async (newManga: MangaSeries, startColoring: boolean) => {
    setMangas((prev) => [newManga, ...prev]);
    await saveManga(newManga).catch(() => {});
    if (newManga.chapters[0]) {
      await saveUploadedMangaToDb(newManga, newManga.chapters[0]).catch(() => {});
    }
    if (startColoring) {
      setIsQueueRunning(true);
    }
    setActiveView('library');
  };

  const handleAppendChapter = async (
    mangaId: string,
    chapter: MangaChapter,
    referenceUrl: string | undefined,
    startColoring: boolean
  ) => {
    const existing = mangasRef.current.find((m) => m.id === mangaId);
    const updatedManga: MangaSeries | null = existing
      ? {
          ...existing,
          referenceUrl: referenceUrl || existing.referenceUrl,
          updatedAt: Date.now(),
          chapters: [...existing.chapters, chapter].sort((a, b) => a.number - b.number),
        }
      : null;

    updateManga(mangaId, (m) => ({
      ...m,
      referenceUrl: referenceUrl || m.referenceUrl,
      updatedAt: Date.now(),
      chapters: [...m.chapters, chapter].sort((a, b) => a.number - b.number),
    }));

    if (updatedManga) {
      await saveUploadedMangaToDb(updatedManga, chapter).catch(() => {});
    }
    if (startColoring) {
      setIsQueueRunning(true);
    }
  };

  const handleOpenManualChapter = useCallback(
    async (mangaId: string, chapterId: string) => {
      const manga = mangasRef.current.find((m) => m.id === mangaId);
      const chapter = manga?.chapters.find((c) => c.id === chapterId);
      if (!manga || !chapter) return;

      if (chapter.pages.length === 0) {
        const pages = await fetchSharedChapterPages(chapterId);
        if (pages.length === 0) {
          throw new Error("Ushbu bob sahifalari bazadan topilmadi.");
        }
        updateManga(mangaId, (m) => ({
          ...m,
          chapters: m.chapters.map((c) => (c.id === chapterId ? { ...c, pages } : c)),
        }));
      }

      setReaderTarget({
        mangaId,
        chapterId,
        pageIndex: chapter.lastReadPageIndex || 0,
      });
    },
    [updateManga]
  );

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
        remoteMangaDexId: remoteManga.id.startsWith('ru-')
          ? remoteManga.id.slice(3)
          : undefined,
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

    // Hydrate any pre-colored pages from shared Firestore DB immediately before queuing AI
    (async () => {
      const cachedMap = await fetchColoredPagesForChapter(chapter.id);
      const hydratedChapter: MangaChapter =
        cachedMap.size > 0
          ? {
              ...chapter,
              pages: chapter.pages.map((p) => {
                const hit = cachedMap.get(sanitizeFirestoreId(p.id));
                if (!hit) return p;
                return {
                  ...p,
                  coloredUrl: hit.coloredUrl,
                  coloredBy: hit.coloredBy,
                  width: hit.width,
                  height: hit.height,
                  processingMs: hit.processingMs,
                  fromDatabase: true,
                  status: 'done' as const,
                  errorMessage: undefined,
                };
              }),
            }
          : chapter;

      updateManga(remoteManga.id, (m) => ({
        ...m,
        chapters: m.chapters.map((c) => (c.id === hydratedChapter.id ? hydratedChapter : c)),
      }));
    })().catch(() => {});

    const firstPending = chapter.pages.find((p) => !p.coloredUrl);
    if (firstPending) {
      priorityPageRef.current = {
        mangaId: remoteManga.id,
        chapterId: chapter.id,
        pageId: firstPending.id,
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

  // Load a specific chapter on demand for an auto-imported manga in Library — checks DB cache FIRST so AI is skipped!
  const handleLoadRemoteChapter = useCallback(
    async (
      mangaId: string,
      remoteChapter: { id: string; chapter: string; title: string; lang?: string },
      openImmediately: boolean
    ) => {
      const manga = mangasRef.current.find((m) => m.id === mangaId);
      if (!manga) return;

      const localChapterId = `ruch-${remoteChapter.id}`;
      const existingCh = manga.chapters.find((c) => c.id === localChapterId);
      if (existingCh && existingCh.pages.length > 0) {
        if (openImmediately) {
          setReaderTarget({
            mangaId,
            chapterId: existingCh.id,
            pageIndex: existingCh.lastReadPageIndex || 0,
          });
        }
        return;
      }

      const [res, cachedMap] = await Promise.all([
        fetch(`/api/ru-manga/chapter/${remoteChapter.id}/pages`),
        fetchColoredPagesForChapter(localChapterId),
      ]);
      const json = (await res.json()) as {
        pages?: Array<{ index: number; name: string; url: string }>;
        error?: string;
      };
      if (!res.ok || !json.pages || json.pages.length === 0) {
        throw new Error(json.error || "Ushbu bob sahifalari topilmadi");
      }

      const newChapter: MangaChapter = {
        id: localChapterId,
        number: parseFloat(remoteChapter.chapter) || 1,
        title: remoteChapter.title,
        lang: remoteChapter.lang,
        createdAt: Date.now(),
        lastReadPageIndex: 0,
        pages: json.pages.map((p, idx) => {
          const pageId = `${localChapterId}-p-${idx}`;
          const hit = cachedMap.get(sanitizeFirestoreId(pageId));
          if (hit) {
            return {
              id: pageId,
              index: idx,
              name: p.name,
              originalUrl: p.url,
              coloredUrl: hit.coloredUrl,
              coloredBy: hit.coloredBy,
              width: hit.width,
              height: hit.height,
              processingMs: hit.processingMs,
              fromDatabase: true,
              status: 'done' as const,
            };
          }
          return {
            id: pageId,
            index: idx,
            name: p.name,
            originalUrl: p.url,
            status: 'pending' as const,
          };
        }),
      };

      updateManga(mangaId, (m) => {
        if (m.chapters.some((c) => c.id === localChapterId)) return m;
        return {
          ...m,
          updatedAt: Date.now(),
          chapters: [...m.chapters, newChapter].sort((a, b) => a.number - b.number),
        };
      });

      const firstPending = newChapter.pages.find((p) => p.status === 'pending');
      if (firstPending) {
        priorityPageRef.current = {
          mangaId,
          chapterId: localChapterId,
          pageId: firstPending.id,
        };
        setIsQueueRunning(true);
      }

      if (openImmediately) {
        setReaderTarget({
          mangaId,
          chapterId: localChapterId,
          pageIndex: 0,
        });
      }
    },
    [updateManga]
  );

  // Open any manga in the Color Reader — auto-fetches Chapter 1 on click if it's an auto-imported title
  const handleOpenMangaFirstChapter = useCallback(
    async (mangaId: string) => {
      const manga = mangasRef.current.find((m) => m.id === mangaId);
      if (!manga) return;

      const firstLocal = manga.chapters[0];
      if (firstLocal) {
        if (firstLocal.pages.length > 0) {
          setReaderTarget({
            mangaId: manga.id,
            chapterId: firstLocal.id,
            pageIndex: firstLocal.lastReadPageIndex || 0,
          });
          return;
        }
        if (!manga.remoteMangaDexId && !manga.id.startsWith('ru-')) {
          await handleOpenManualChapter(manga.id, firstLocal.id);
          return;
        }
      }

      const remoteId =
        manga.remoteMangaDexId || (manga.id.startsWith('ru-') ? manga.id.slice(3) : '');
      if (!remoteId) return;

      const chRes = await fetch(`/api/ru-manga/${remoteId}/chapters`);
      const chJson = (await chRes.json()) as {
        chapters?: Array<{ id: string; chapter: string; title: string }>;
        error?: string;
      };
      if (!chRes.ok || !chJson.chapters || chJson.chapters.length === 0) {
        throw new Error(chJson.error || "Ushbu manga uchun ochiq ruscha bob topilmadi");
      }

      const firstRemote = chJson.chapters[0];
      await handleLoadRemoteChapter(manga.id, firstRemote, true);
    },
    [handleLoadRemoteChapter, handleOpenManualChapter]
  );

  const handleRecolorManga = (
    mangaId: string,
    style: ColorStylePreset,
    referenceUrl?: string
  ) => {
    const target = mangasRef.current.find((m) => m.id === mangaId);
    if (target) {
      for (const ch of target.chapters) {
        for (const p of ch.pages) {
          forcedRecolorIdsRef.current.add(p.id);
        }
      }
    }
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
    const target = mangasRef.current.find((m) => m.id === mangaId);
    const chTarget = target?.chapters.find((c) => c.id === chapterId);
    if (chTarget) {
      for (const p of chTarget.pages) {
        forcedRecolorIdsRef.current.add(p.id);
      }
    }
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
                      fromDatabase: false,
                      status: 'done' as const,
                      errorMessage: undefined,
                      coloredAt: Date.now(),
                    }
                  : p
              ),
            }
      ),
    }));

    const targetManga = mangasRef.current.find((m) => m.id === mangaId);
    const targetCh = targetManga?.chapters.find((c) => c.id === chapterId);
    const targetPage = targetCh?.pages.find((p) => p.id === pageId);
    if (targetManga && targetPage) {
      saveColoredPageToDb({
        manga: targetManga,
        chapterId,
        pageId,
        pageIndex: targetPage.index,
        originalUrl: targetPage.originalUrl,
        coloredDataUrl: coloredUrl,
        coloredBy: coloredBy ?? targetPage.coloredBy ?? 'local',
        width: targetPage.width ?? 768,
        height: targetPage.height ?? 1080,
        processingMs: targetPage.processingMs ?? 0,
      }).catch(() => {});
    }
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
        userDisplayName={authUser?.displayName || authUser?.email || null}
        onSignIn={() => {
          signInWithGoogle().catch(() => {});
        }}
        onSignOut={() => {
          signOutGoogle().catch(() => {});
        }}
      />

      <main className="flex-1">
        {activeView === 'library' && (
          <LibraryView
            mangas={mangas}
            isQueueRunning={isQueueRunning}
            isAutoImporting={isAutoImporting}
            autoImportProgress={autoImportProgress}
            onToggleAutoImportPause={handleToggleAutoImportPause}
            onRestartFullImport={handleRestartFullImport}
            onOpenReader={(mangaId, chapterId, pageIndex = 0) =>
              setReaderTarget({ mangaId, chapterId, pageIndex })
            }
            onOpenMangaFirstChapter={handleOpenMangaFirstChapter}
            onOpenManualChapter={handleOpenManualChapter}
            onLoadRemoteChapter={handleLoadRemoteChapter}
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
              Manga qo‘shish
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
        isSignedIn={Boolean(authUser?.emailVerified)}
        onSignIn={() => {
          signInWithGoogle().catch(() => {});
        }}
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
