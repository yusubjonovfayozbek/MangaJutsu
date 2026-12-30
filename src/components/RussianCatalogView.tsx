import React, { useCallback, useEffect, useState } from 'react';
import {
  BookOpen,
  Check,
  Download,
  Layers,
  Loader2,
  Palette,
  Search,
  X,
} from 'lucide-react';
import type {
  ColorStylePreset,
  MangaChapter,
  MangaSeries,
} from '../types/manga';
import { STYLE_PRESETS } from '../types/manga';

interface RemoteRuManga {
  id: string;
  title: string;
  originalTitle: string;
  description: string;
  author: string;
  year: number | null;
  status: string;
  originalLanguage: string;
  demographic?: string | null;
  genre: string;
  coverUrl: string;
}

interface RemoteRuChapter {
  id: string;
  chapter: string;
  volume: string | null;
  title: string;
  pages: number;
  publishAt: string;
  group: string;
}

interface RussianCatalogViewProps {
  existingMangas: MangaSeries[];
  defaultStyle: ColorStylePreset;
  onImportRemoteChapter: (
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
  ) => void;
  onOpenReader: (mangaId: string, chapterId: string) => void;
}

const QUICK_GENRE_FILTERS: Array<{ id: string; label: string }> = [
  { id: '', label: 'Все жанры' },
  { id: 'a3c67850-4684-404e-9b7f-c69850ee5da6', label: 'Юри' },
  { id: '5920b825-4181-4a17-beeb-9918b0ff7a30', label: 'Яой' },
  { id: 'ecchi', label: 'Этти' },
  { id: '423e2eae-a7a2-4a8b-ac03-a8351462d71d', label: 'Романтика' },
  { id: 'aafb99c1-7f60-43fa-b75f-fc9502ce29c7', label: 'Гарем' },
  { id: '391b0423-d847-456f-aff0-8b0cfc03066b', label: 'Экшен' },
  { id: '3b60b75c-a2d7-4860-ab56-05f391bb889c', label: 'Психология' },
  { id: 'cdad7e68-1419-41dd-bdce-27753074a640', label: 'Ужасы' },
  { id: '07251805-a27e-4d59-b488-f0bfbec15168', label: 'Триллер' },
  { id: 'ee968100-4191-4968-93d3-f82d72be7e46', label: 'Детектив' },
  { id: 'b9af3a63-f058-46de-a9a0-e0c13906197a', label: 'Драма' },
  { id: '4d32cc48-9f00-4cca-9b5a-a839f0764984', label: 'Комедия' },
  { id: '69964a64-2f90-4d33-beeb-f3ed2875eb4c', label: 'Спорт' },
  { id: '256c8bd9-4904-4360-bf4f-508a76d67183', label: 'Научная фантастика' },
  { id: 'e5301a23-ebd9-49dd-a0cb-2add944c7fe9', label: 'Повседневность' },
  { id: 'cdc58593-87dd-415e-bbc0-2ec27bf404cc', label: 'Фэнтези' },
];

const GENRE_FILTERS: Array<{ id: string; label: string }> = [
  ...QUICK_GENRE_FILTERS,
  { id: '65761a2a-415e-47f3-bef2-a9dababba7a6', label: 'Обратный гарем' },
  { id: 'ace04997-f6bd-436e-b261-779182193d3d', label: 'Исекай' },
  { id: 'acc803a4-c95a-4c22-86fc-eb6b582d82a2', label: 'Уся' },
  { id: '33771934-028e-4cb3-8744-691e866a923e', label: 'Исторический' },
  { id: '5ca48985-9a9d-4bd8-be29-80dc0303db72', label: 'Криминал' },
  { id: '799c202e-7daa-44eb-9cf7-8a3c0441531e', label: 'Боевые искусства' },
  { id: 'caaa44eb-cd40-4177-b930-79d3ef2afe87', label: 'Школа' },
  { id: '87cc87cd-a395-47af-b27a-93258283bbc6', label: 'Приключения' },
  { id: 'f8f62932-27da-4fe4-8ee1-6779a8c5edba', label: 'Трагедия' },
  { id: '50880a9d-5440-4732-9afb-8f457127e836', label: 'Меха' },
  { id: 'b1e97889-25b4-4258-b28b-cd7f4d28ea9b', label: 'Философия' },
  { id: 'c8cbe35b-1b2b-4a3f-9c37-db84c4514856', label: 'Медицина' },
  { id: '7064a261-a137-4d3a-8848-2d385de3a99c', label: 'Супергерои' },
  { id: '81c836c9-914a-4eca-981a-560dad663e73', label: 'Махо-сёдзё' },
  { id: 'eabc5b4c-6aff-42f3-b657-3e90cbd00b75', label: 'Сверхъестественное' },
  { id: 'a1f53773-c69a-4ce5-8cab-fffcd90b1565', label: 'Магия' },
  { id: 'd7d1730f-6eb0-4ba6-9437-602cac38664c', label: 'Вампиры' },
  { id: '39730448-9a5f-48a2-85b0-a70db87b1233', label: 'Демоны' },
  { id: '81183756-1453-4c81-aa9e-f6e1b63be016', label: 'Самураи' },
  { id: '489dd859-9b61-4c37-af75-5b18e88daafc', label: 'Ниндзя' },
  { id: '5fff9cde-849c-4d78-aab0-0d52b2ee1d25', label: 'Выживание' },
  { id: '9467335a-1b83-4497-9231-765337a00b96', label: 'Постапокалипсис' },
  { id: '292e862b-2d17-4062-90a2-0356caa4ae27', label: 'Путешествия во времени' },
  { id: '0bc90acb-ccc1-44ca-a34a-b9f3a73259d0', label: 'Реинкарнация' },
  { id: 'ac72833b-c4e9-4878-b9db-6c8a4a99444a', label: 'Военное' },
  { id: '85daba54-a71c-4554-8a28-9901a8b0afad', label: 'Мафия' },
  { id: 'df33b754-73a3-4c54-80e6-1a74a8058539', label: 'Полиция' },
  { id: '631ef465-9aba-4afb-b0fc-ea10efe274a8', label: 'Зомби' },
  { id: '36fd93ea-e8b8-445e-b836-358f02b3d33d', label: 'Монстры' },
  { id: 'dd1f77c5-dea9-4e2b-97ae-224af09caf99', label: 'Девушки-монстры' },
  { id: 'd14322ac-4d6f-4e9b-afd9-629d5f4d8a41', label: 'Злодейка' },
  { id: '3bb26d85-09d5-4d2e-880c-c34b974339e9', label: 'Призраки' },
  { id: 'e64f6742-c834-471d-8d72-dd51fc02b835', label: 'Инопланетяне' },
  { id: '9438db5a-7e2a-4ac0-b39e-e0d95a34b8a8', label: 'Видеоигры' },
  { id: '8c86611e-fab7-4986-9dec-d1a2f44acdd5', label: 'Виртуальная реальность' },
  { id: 'ea2bc92d-1c26-4930-9b7c-d5c0dc1b6869', label: 'Кулинария' },
  { id: 'f42fbf9e-188a-447b-9fdc-f19dc1e4d685', label: 'Музыка' },
  { id: '92d6d951-ca5e-429c-ac78-451071cbf064', label: 'Офис' },
  { id: 'da2d50ca-3018-4cc0-ac7a-6b7d472a29ea', label: 'Хулиганы' },
  { id: '2bd2e8d0-f146-434a-9b51-fc9ff2c5fe6a', label: 'Смена пола' },
  { id: '9ab53f92-3eed-4e9b-903a-917c86035ee3', label: 'Кроссдрессинг' },
  { id: 'fad12b5e-68ba-460e-b933-9ae8318f5b65', label: 'Гяру' },
  { id: '3de8c75d-8ee3-48ff-98ee-e20a65c86451', label: 'Животные' },
];

async function fetchImageAsDataUrl(url: string): Promise<string> {
  try {
    const res = await fetch(url);
    if (!res.ok) return url;
    const blob = await res.blob();
    return await new Promise<string>((resolve) => {
      const reader = new FileReader();
      reader.onload = () => resolve(String(reader.result));
      reader.onerror = () => resolve(url);
      reader.readAsDataURL(blob);
    });
  } catch {
    return url;
  }
}

export const RussianCatalogView: React.FC<RussianCatalogViewProps> = ({
  existingMangas,
  defaultStyle,
  onImportRemoteChapter,
  onOpenReader,
}) => {
  const [query, setQuery] = useState('');
  const [submittedQuery, setSubmittedQuery] = useState('');
  const [sort, setSort] = useState<'diverse' | 'followedCount' | 'latest' | 'rating'>(
    'diverse'
  );
  const [selectedGenre, setSelectedGenre] = useState('');
  const [demographic, setDemographic] = useState('');
  const [bwOnly, setBwOnly] = useState(false);
  const [excludeFantasy, setExcludeFantasy] = useState(false);
  const [offset, setOffset] = useState(0);
  const [total, setTotal] = useState(0);
  const [items, setItems] = useState<RemoteRuManga[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Batch multi-genre import state
  const [batchImporting, setBatchImporting] = useState(false);
  const [batchStatus, setBatchStatus] = useState('');

  // Selected manga modal state
  const [selectedManga, setSelectedManga] = useState<RemoteRuManga | null>(null);
  const [chapters, setChapters] = useState<RemoteRuChapter[]>([]);
  const [chaptersLang, setChaptersLang] = useState<string>('ru');
  const [chapterFilter, setChapterFilter] = useState<string>('');
  const [chaptersLoading, setChaptersLoading] = useState(false);
  const [chaptersError, setChaptersError] = useState<string | null>(null);
  const [selectedStyle, setSelectedStyle] = useState<ColorStylePreset>(defaultStyle);
  const [importingChapterId, setImportingChapterId] = useState<string | null>(null);
  const [importingAll, setImportingAll] = useState(false);
  const [importProgressText, setImportProgressText] = useState('');

  const loadCatalog = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({
        limit: '18',
        offset: String(offset),
        sort,
        bwOnly: String(bwOnly),
        excludeFantasy: String(excludeFantasy),
      });
      if (selectedGenre) {
        params.set('tag', selectedGenre);
      }
      if (demographic) {
        params.set('demographic', demographic);
      }
      if (submittedQuery.trim()) {
        params.set('q', submittedQuery.trim());
      }
      const res = await fetch(`/api/ru-manga/catalog?${params.toString()}`);
      const json = (await res.json()) as {
        items?: RemoteRuManga[];
        total?: number;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Ruscha manga katalogini yuklab bo'lmadi");
      }
      setItems(json.items ?? []);
      setTotal(json.total ?? 0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Katalog bilan ulanishda xato"
      );
    } finally {
      setLoading(false);
    }
  }, [offset, sort, bwOnly, excludeFantasy, selectedGenre, demographic, submittedQuery]);

  useEffect(() => {
    loadCatalog();
  }, [loadCatalog]);

  const openMangaChapters = async (manga: RemoteRuManga) => {
    setSelectedManga(manga);
    setChapters([]);
    setChaptersLang('ru');
    setChapterFilter('');
    setChaptersError(null);
    setChaptersLoading(true);
    try {
      const res = await fetch(`/api/ru-manga/${manga.id}/chapters`);
      const json = (await res.json()) as {
        chapters?: RemoteRuChapter[];
        language?: string;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || "Boblarni yuklab bo'lmadi");
      }
      setChapters(json.chapters ?? []);
      setChaptersLang(json.language || 'ru');
    } catch (err) {
      setChaptersError(
        err instanceof Error ? err.message : "Boblarni yuklashda xatolik"
      );
    } finally {
      setChaptersLoading(false);
    }
  };

  const isChapterAlreadyImported = (mangaId: string, chapterId: string) => {
    const localManga = existingMangas.find((m) => m.id === `ru-${mangaId}`);
    return localManga?.chapters.some((c) => c.id === `ruch-${chapterId}`) ?? false;
  };

  const handleImportChapter = async (
    manga: RemoteRuManga,
    ch: RemoteRuChapter,
    openImmediately: boolean
  ) => {
    const localMangaId = `ru-${manga.id}`;
    const localChapterId = `ruch-${ch.id}`;

    if (isChapterAlreadyImported(manga.id, ch.id)) {
      if (openImmediately) {
        setSelectedManga(null);
        onOpenReader(localMangaId, localChapterId);
      }
      return;
    }

    setImportingChapterId(ch.id);
    setChaptersError(null);
    try {
      const res = await fetch(`/api/ru-manga/chapter/${ch.id}/pages`);
      const json = (await res.json()) as {
        pages?: Array<{ index: number; name: string; url: string }>;
        error?: string;
      };
      if (!res.ok || !json.pages || json.pages.length === 0) {
        throw new Error(json.error || "Ushbu bob sahifalari topilmadi");
      }

      const persistentCover = manga.coverUrl
        ? await fetchImageAsDataUrl(manga.coverUrl)
        : json.pages[0].url;

      const newChapter: MangaChapter = {
        id: localChapterId,
        number: parseFloat(ch.chapter) || 1,
        title: ch.title,
        lang: chaptersLang,
        createdAt: Date.now(),
        lastReadPageIndex: 0,
        pages: json.pages.map((p, idx) => ({
          id: `${localChapterId}-p-${idx}`,
          index: idx,
          name: p.name,
          originalUrl: p.url,
          status: 'pending' as const,
        })),
      };

      onImportRemoteChapter(
        {
          id: localMangaId,
          title: manga.title,
          author: manga.author,
          genre: manga.genre,
          description: manga.description,
          coverUrl: persistentCover,
        },
        newChapter,
        selectedStyle,
        openImmediately
      );

      if (openImmediately) {
        setSelectedManga(null);
      }
    } catch (err) {
      setChaptersError(
        err instanceof Error ? err.message : "Bobni yuklashda xatolik"
      );
    } finally {
      setImportingChapterId(null);
    }
  };

  const handleImportFirstChaptersBatch = async (
    manga: RemoteRuManga,
    count: number
  ) => {
    const toImport = chapters
      .filter((ch) => !isChapterAlreadyImported(manga.id, ch.id))
      .slice(0, count);
    if (toImport.length === 0) return;

    setImportingAll(true);
    setChaptersError(null);
    try {
      for (let i = 0; i < toImport.length; i++) {
        const ch = toImport[i];
        setImportProgressText(`${i + 1} / ${toImport.length} bob yuklanmoqda...`);
        await handleImportChapter(manga, ch, false);
      }
    } finally {
      setImportingAll(false);
      setImportProgressText('');
    }
  };

  // One-click import of 6 diverse mangas from the current view into Library + AI Queue
  const handleBatchImportCurrentView = async () => {
    const candidates = items
      .filter((item) => !existingMangas.some((m) => m.id === `ru-${item.id}`))
      .slice(0, 6);
    if (candidates.length === 0) {
      setBatchStatus('Ushbu sahifadagi barcha mangalar allaqachon kutubxonada');
      setTimeout(() => setBatchStatus(''), 3000);
      return;
    }

    setBatchImporting(true);
    let importedCount = 0;
    try {
      for (let i = 0; i < candidates.length; i++) {
        const manga = candidates[i];
        setBatchStatus(`${i + 1} / ${candidates.length}: ${manga.title}`);
        try {
          const chRes = await fetch(`/api/ru-manga/${manga.id}/chapters`);
          if (!chRes.ok) continue;
          const chJson = (await chRes.json()) as { chapters?: RemoteRuChapter[] };
          const firstChapter = chJson.chapters?.[0];
          if (!firstChapter) continue;

          const pRes = await fetch(`/api/ru-manga/chapter/${firstChapter.id}/pages`);
          if (!pRes.ok) continue;
          const pJson = (await pRes.json()) as {
            pages?: Array<{ index: number; name: string; url: string }>;
          };
          if (!pJson.pages || pJson.pages.length === 0) continue;

          const persistentCover = manga.coverUrl
            ? await fetchImageAsDataUrl(manga.coverUrl)
            : pJson.pages[0].url;

          const localChapterId = `ruch-${firstChapter.id}`;
          const newChapter: MangaChapter = {
            id: localChapterId,
            number: parseFloat(firstChapter.chapter) || 1,
            title: firstChapter.title,
            createdAt: Date.now(),
            lastReadPageIndex: 0,
            pages: pJson.pages.map((p, idx) => ({
              id: `${localChapterId}-p-${idx}`,
              index: idx,
              name: p.name,
              originalUrl: p.url,
              status: 'pending' as const,
            })),
          };

          onImportRemoteChapter(
            {
              id: `ru-${manga.id}`,
              title: manga.title,
              author: manga.author,
              genre: manga.genre,
              description: manga.description,
              coverUrl: persistentCover,
            },
            newChapter,
            selectedStyle,
            false
          );
          importedCount++;
        } catch {
          // Skip chapter errors and continue importing remaining mangas
        }
      }
      setBatchStatus(
        importedCount > 0
          ? `${importedCount} ta turli janrdagi manga kutubxonaga qo‘shildi`
          : 'Yuklab olish uchun ochiq bob topilmadi'
      );
      setTimeout(() => setBatchStatus(''), 4000);
    } finally {
      setBatchImporting(false);
    }
  };

  const activeGenreLabel =
    GENRE_FILTERS.find((g) => g.id === selectedGenre)?.label || 'Все жанры';

  return (
    <div className="mx-auto max-w-[1400px] px-6 py-8 space-y-6">
      {/* Header & Search */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5 border-b border-white/[0.08] pb-6">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-zinc-400">
            MangaDex RU · Все жанры · Bepul ruscha katalog
          </p>
          <h1 className="font-display text-3xl font-bold tracking-tight text-zinc-50">
            Ruscha manga katalogi
          </h1>
          <p className="text-sm text-zinc-400 max-w-2xl">
            Юри, Яой, Этти, Романтика, Гарем, Экшен, Психология, Ужасы, Детектив, Спорт, Драма va boshqa barcha janrdagi mangalarni tanlab avtomatik rangli o‘qing.
          </p>
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setOffset(0);
            setSubmittedQuery(query);
          }}
          className="flex items-center gap-2"
        >
          <div className="relative">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-500" />
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Masalan: Берсерк, Монстр, Токийский гуль..."
              className="w-64 sm:w-72 rounded-lg border border-white/[0.12] bg-[#121216] py-2.5 pl-9 pr-3 text-sm text-zinc-100 placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
            />
          </div>
          <button
            type="submit"
            className="rounded-lg bg-rose-600 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-rose-500 cursor-pointer whitespace-nowrap shrink-0"
          >
            Qidirish
          </button>
        </form>
      </div>

      {/* Quick Genre Strip */}
      <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
        {QUICK_GENRE_FILTERS.map((genre) => {
          const active = selectedGenre === genre.id;
          return (
            <button
              key={genre.id || 'all'}
              type="button"
              onClick={() => {
                setOffset(0);
                setSelectedGenre(genre.id);
                if (genre.id && sort === 'diverse') {
                  setSort('followedCount');
                } else if (!genre.id && !submittedQuery.trim()) {
                  setSort('diverse');
                }
              }}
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

      {/* Sort, Full Genre Selector, Demographics & Multi-Genre Quick Import Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-3">
          <div className="inline-flex rounded-lg border border-white/[0.08] bg-[#121216] p-1">
            {(
              [
                { id: 'diverse', label: 'Janrlar miksi' },
                { id: 'followedCount', label: 'Ommabop' },
                { id: 'latest', label: 'Yangi boblar' },
                { id: 'rating', label: 'Reyting' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.id}
                type="button"
                onClick={() => {
                  setOffset(0);
                  if (tab.id === 'diverse') {
                    setSelectedGenre('');
                  }
                  setSort(tab.id);
                }}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                  sort === tab.id
                    ? 'bg-zinc-800 text-zinc-50'
                    : 'text-zinc-400 hover:text-zinc-200'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            value={selectedGenre}
            onChange={(e) => {
              const val = e.target.value;
              setOffset(0);
              setSelectedGenre(val);
              if (val && sort === 'diverse') {
                setSort('followedCount');
              } else if (!val && !submittedQuery.trim()) {
                setSort('diverse');
              }
            }}
            aria-label="Barcha janrlar"
            className="rounded-lg border border-white/[0.1] bg-[#121216] px-3 py-2 text-xs text-zinc-200 focus:border-rose-500 focus:outline-none cursor-pointer"
          >
            {GENRE_FILTERS.map((g) => (
              <option key={g.id || 'all-opt'} value={g.id}>
                {g.id ? `Жанр: ${g.label}` : `Все жанры (${GENRE_FILTERS.length - 1})`}
              </option>
            ))}
          </select>

          <select
            value={demographic}
            onChange={(e) => {
              setOffset(0);
              setDemographic(e.target.value);
            }}
            aria-label="Категория"
            className="rounded-lg border border-white/[0.1] bg-[#121216] px-3 py-2 text-xs text-zinc-200 focus:border-rose-500 focus:outline-none cursor-pointer"
          >
            <option value="">Все категории</option>
            <option value="seinen">Сэйнэн (18+)</option>
            <option value="shounen">Сёнэн</option>
            <option value="shoujo">Сёдзё</option>
            <option value="josei">Дзёсэй (18+)</option>
          </select>

          <label className="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={excludeFantasy}
              onChange={(e) => {
                setOffset(0);
                setExcludeFantasy(e.target.checked);
              }}
              className="h-3.5 w-3.5 accent-rose-600"
            />
            <span>Без фэнтези</span>
          </label>

          <label className="flex items-center gap-1.5 text-xs text-zinc-300 cursor-pointer whitespace-nowrap">
            <input
              type="checkbox"
              checked={bwOnly}
              onChange={(e) => {
                setOffset(0);
                setBwOnly(e.target.checked);
              }}
              className="h-3.5 w-3.5 accent-rose-600"
            />
            <span>Faqat yapon qora-oq</span>
          </label>
        </div>

        <div className="flex items-center gap-3">
          {batchStatus && (
            <span className="text-xs text-emerald-400 max-w-xs truncate">
              {batchStatus}
            </span>
          )}
          <button
            type="button"
            disabled={loading || batchImporting || items.length === 0}
            onClick={handleBatchImportCurrentView}
            className="inline-flex items-center gap-1.5 rounded-lg border border-rose-500/40 bg-rose-600/15 px-3.5 py-2 text-xs font-semibold text-rose-200 hover:bg-rose-600/25 disabled:opacity-45 cursor-pointer whitespace-nowrap shrink-0"
          >
            {batchImporting ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-400" />
            ) : (
              <Layers className="h-3.5 w-3.5 text-rose-400" />
            )}
            <span>
              {selectedGenre
                ? `«${activeGenreLabel}»dan 6 ta import`
                : 'Barcha janrlardan 6 ta import'}
            </span>
          </button>
        </div>
      </div>

      {/* Error */}
      {error && (
        <div className="rounded-xl border border-rose-500/40 bg-rose-500/10 p-5 text-sm text-rose-200 flex items-center justify-between gap-4">
          <span>{error}</span>
          <button
            type="button"
            onClick={loadCatalog}
            className="rounded-lg border border-rose-400/40 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500/20 cursor-pointer whitespace-nowrap"
          >
            Qayta urinish
          </button>
        </div>
      )}

      {/* Catalog Grid */}
      {loading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-5">
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="overflow-hidden rounded-xl border border-white/[0.06] bg-[#121216] animate-pulse"
            >
              <div className="aspect-[3/4] bg-zinc-900" />
              <div className="p-3 space-y-2">
                <div className="h-4 w-3/4 rounded bg-zinc-800" />
                <div className="h-3 w-1/2 rounded bg-zinc-900" />
              </div>
            </div>
          ))}
        </div>
      ) : items.length === 0 ? (
        <div className="rounded-2xl border border-white/[0.08] bg-[#121216] py-16 text-center text-sm text-zinc-400">
          Tanlangan filtrlar bo‘yicha manga topilmadi. Boshqa janr yoki qidiruv so‘zini tanlang.
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-5">
          {items.map((item) => {
            const alreadyInLib = existingMangas.some((m) => m.id === `ru-${item.id}`);
            return (
              <article
                key={item.id}
                onClick={() => openMangaChapters(item)}
                className="group flex flex-col overflow-hidden rounded-xl border border-white/[0.08] bg-[#121216] transition-colors hover:border-rose-500/60 cursor-pointer"
              >
                <div className="relative aspect-[3/4] overflow-hidden bg-zinc-950">
                  {item.coverUrl ? (
                    <img
                      src={item.coverUrl}
                      alt={item.title}
                      referrerPolicy="no-referrer"
                      loading="lazy"
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.04]"
                    />
                  ) : (
                    <div className="flex h-full w-full items-center justify-center p-4 text-center text-xs text-zinc-500">
                      {item.title}
                    </div>
                  )}
                  <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/90 via-black/45 to-transparent p-3">
                    <p className="text-[11px] text-zinc-300 truncate">
                      RU · {item.year || 'Manga'}
                      {alreadyInLib ? ' · Kutubxonada' : ''}
                    </p>
                  </div>
                </div>

                <div className="flex flex-1 flex-col justify-between p-3 space-y-1">
                  <h2 className="line-clamp-2 font-display text-sm font-semibold text-zinc-100 leading-snug group-hover:text-white">
                    {item.title}
                  </h2>
                  <p className="truncate text-[11px] text-zinc-400">{item.genre}</p>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Pagination */}
      {!loading && total > 18 && (
        <div className="flex items-center justify-center gap-3 pt-2">
          <button
            type="button"
            disabled={offset === 0}
            onClick={() => setOffset((o) => Math.max(0, o - 18))}
            className="rounded-lg border border-white/[0.1] px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.06] disabled:opacity-35 cursor-pointer"
          >
            Oldingi sahifa
          </button>
          <span className="font-mono text-xs tabular-nums text-zinc-400">
            {Math.floor(offset / 18) + 1} / {Math.ceil(total / 18)}
          </span>
          <button
            type="button"
            disabled={offset + 18 >= total}
            onClick={() => setOffset((o) => o + 18)}
            className="rounded-lg border border-white/[0.1] px-4 py-2 text-xs font-medium text-zinc-200 hover:bg-white/[0.06] disabled:opacity-35 cursor-pointer"
          >
            Keyingi sahifa
          </button>
        </div>
      )}

      {/* Selected Russian Manga Chapters Modal */}
      {selectedManga && (
        <div
          role="dialog"
          aria-modal="true"
          onClick={() => !importingChapterId && !importingAll && setSelectedManga(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/80 p-4 backdrop-blur-sm"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="flex max-h-[88vh] w-full max-w-3xl flex-col overflow-hidden rounded-2xl border border-white/[0.1] bg-[#121216] shadow-2xl"
          >
            {/* Header */}
            <div className="flex gap-5 border-b border-white/[0.08] p-6">
              {selectedManga.coverUrl && (
                <img
                  src={selectedManga.coverUrl}
                  alt={selectedManga.title}
                  referrerPolicy="no-referrer"
                  className="h-36 w-24 shrink-0 rounded-lg object-cover border border-white/[0.1]"
                />
              )}
              <div className="flex-1 min-w-0 space-y-2">
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <p className="text-xs text-zinc-400">
                      {selectedManga.author} · {selectedManga.genre}
                    </p>
                    <h2 className="mt-0.5 font-display text-xl font-bold text-zinc-50 leading-snug">
                      {selectedManga.title}
                    </h2>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedManga(null)}
                    aria-label="Yopish"
                    className="rounded-lg p-1.5 text-zinc-400 hover:bg-white/[0.06] hover:text-zinc-100 cursor-pointer"
                  >
                    <X className="h-5 w-5" />
                  </button>
                </div>

                <p className="line-clamp-3 text-xs leading-relaxed text-zinc-400">
                  {selectedManga.description}
                </p>

                {/* Color Style Picker + Batch Import */}
                <div className="flex flex-wrap items-center gap-3 pt-2">
                  <div className="flex items-center gap-1.5">
                    <Palette className="h-4 w-4 text-zinc-400" />
                    <select
                      value={selectedStyle}
                      onChange={(e) =>
                        setSelectedStyle(e.target.value as ColorStylePreset)
                      }
                      className="rounded-lg border border-white/[0.1] bg-[#09090B] px-2.5 py-1.5 text-xs text-zinc-100 focus:border-rose-500 focus:outline-none"
                    >
                      {(Object.keys(STYLE_PRESETS) as ColorStylePreset[]).map((k) => (
                        <option key={k} value={k}>
                          Rang uslubi: {STYLE_PRESETS[k].label}
                        </option>
                      ))}
                    </select>
                  </div>

                  {chapters.length > 1 && (
                    <button
                      type="button"
                      disabled={importingAll || Boolean(importingChapterId)}
                      onClick={() => handleImportFirstChaptersBatch(selectedManga, 3)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.12] bg-white/[0.04] px-3 py-1.5 text-xs font-medium text-zinc-100 hover:bg-white/[0.08] disabled:opacity-45 cursor-pointer whitespace-nowrap"
                    >
                      {importingAll ? (
                        <>
                          <Loader2 className="h-3.5 w-3.5 animate-spin text-rose-500" />
                          <span>{importProgressText}</span>
                        </>
                      ) : (
                        <>
                          <Download className="h-3.5 w-3.5 text-rose-500" />
                          <span>Ilk 3 bobni import va ranglash</span>
                        </>
                      )}
                    </button>
                  )}
                </div>
              </div>
            </div>

            {/* Chapter List */}
            <div className="flex-1 overflow-y-auto p-6 space-y-2.5">
              {chaptersError && (
                <div className="mb-3 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                  {chaptersError}
                </div>
              )}

              {!chaptersLoading && chapters.length > 0 && (
                <div className="mb-3 space-y-2">
                  <div className="flex items-center justify-between text-xs text-zinc-400">
                    <div className="flex items-center gap-2">
                      <span>Barcha mavjud boblar</span>
                      <span className="rounded border border-white/[0.1] bg-white/[0.04] px-1.5 py-0.5 font-mono text-[10px] uppercase text-zinc-300">
                        {chaptersLang}
                      </span>
                    </div>
                    <span className="font-mono tabular-nums">{chapters.length} ta bob</span>
                  </div>
                  {chapters.length > 10 && (
                    <div className="relative">
                      <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-500" />
                      <input
                        type="text"
                        value={chapterFilter}
                        onChange={(e) => setChapterFilter(e.target.value)}
                        placeholder="Bob raqami yoki nomi bo‘yicha qidirish..."
                        className="w-full rounded-lg border border-white/[0.1] bg-[#09090B] pl-9 pr-3 py-2 text-xs text-zinc-100 placeholder-zinc-500 focus:border-rose-500 focus:outline-none"
                      />
                    </div>
                  )}
                </div>
              )}

              {chaptersLoading ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-zinc-400">
                  <Loader2 className="h-5 w-5 animate-spin text-rose-500" />
                  <span>Barcha boblar yuklanmoqda...</span>
                </div>
              ) : chapters.length === 0 ? (
                <div className="py-12 text-center text-sm text-zinc-400">
                  Ushbu manga uchun ochiq boblar topilmadi.
                </div>
              ) : (
                chapters
                  .filter((ch) => {
                    const q = chapterFilter.trim().toLowerCase();
                    if (!q) return true;
                    return (
                      ch.title.toLowerCase().includes(q) ||
                      ch.chapter.toLowerCase().includes(q)
                    );
                  })
                  .map((ch) => {
                  const imported = isChapterAlreadyImported(selectedManga.id, ch.id);
                  const isBusy = importingChapterId === ch.id;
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
                        {imported ? (
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedManga(null);
                              onOpenReader(`ru-${selectedManga.id}`, `ruch-${ch.id}`);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-lg bg-emerald-600/20 border border-emerald-500/40 px-3 py-1.5 text-xs font-semibold text-emerald-300 hover:bg-emerald-600/30 cursor-pointer whitespace-nowrap"
                          >
                            <Check className="h-3.5 w-3.5" />
                            <span>Rangli o‘qish</span>
                          </button>
                        ) : (
                          <>
                            <button
                              type="button"
                              disabled={isBusy || importingAll}
                              onClick={() =>
                                handleImportChapter(selectedManga, ch, false)
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg border border-white/[0.1] px-3 py-1.5 text-xs font-medium text-zinc-200 hover:bg-white/[0.06] disabled:opacity-45 cursor-pointer whitespace-nowrap"
                            >
                              {isBusy ? (
                                <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              ) : (
                                <Download className="h-3.5 w-3.5" />
                              )}
                              <span>Navbatga qo‘shish</span>
                            </button>
                            <button
                              type="button"
                              disabled={isBusy || importingAll}
                              onClick={() =>
                                handleImportChapter(selectedManga, ch, true)
                              }
                              className="inline-flex items-center gap-1.5 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-500 disabled:opacity-45 cursor-pointer whitespace-nowrap"
                            >
                              <BookOpen className="h-3.5 w-3.5" />
                              <span>Ranglab o‘qish</span>
                            </button>
                          </>
                        )}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
