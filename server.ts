import express from 'express';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;

app.use(express.json({ limit: '50mb' }));

app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    engine: 'manganinja-studio',
    aiColorizer: 'sharky172/manga-light-colorizer',
    remoteConfigured: Boolean(
      process.env.BINITDOX_SERVER_URL || process.env.MANGANINJA_REMOTE_URL
    ),
    russianApi: 'mangadex-ru',
  });
});

// --- Free Russian Manga API (MangaDex RU) ---
const MANGADEX_API = 'https://api.mangadex.org';
const MANGADEX_UA = 'MangaNinjaStudio/1.0 (https://mangadex.org)';

function isAllowedMangaImageHost(hostname: string): boolean {
  const host = hostname.toLowerCase();
  return (
    host === 'uploads.mangadex.org' ||
    host.endsWith('.mangadex.network') ||
    host === 'mangadex.org'
  );
}

function buildProxiedImageUrl(rawUrl: string): string {
  return `/api/ru-manga/image?url=${encodeURIComponent(rawUrl)}`;
}

const TAG_NAME_RU_BY_ID: Record<string, string> = {
  '391b0423-d847-456f-aff0-8b0cfc03066b': 'Экшен',
  '423e2eae-a7a2-4a8b-ac03-a8351462d71d': 'Романтика',
  'a3c67850-4684-404e-9b7f-c69850ee5da6': 'Юри',
  '5920b825-4181-4a17-beeb-9918b0ff7a30': 'Яой',
  'aafb99c1-7f60-43fa-b75f-fc9502ce29c7': 'Гарем',
  '65761a2a-415e-47f3-bef2-a9dababba7a6': 'Обратный гарем',
  '4d32cc48-9f00-4cca-9b5a-a839f0764984': 'Комедия',
  'b9af3a63-f058-46de-a9a0-e0c13906197a': 'Драма',
  '3b60b75c-a2d7-4860-ab56-05f391bb889c': 'Психология',
  'cdad7e68-1419-41dd-bdce-27753074a640': 'Ужасы',
  '07251805-a27e-4d59-b488-f0bfbec15168': 'Триллер',
  'ee968100-4191-4968-93d3-f82d72be7e46': 'Детектив',
  '256c8bd9-4904-4360-bf4f-508a76d67183': 'Научная фантастика',
  'e5301a23-ebd9-49dd-a0cb-2add944c7fe9': 'Повседневность',
  '69964a64-2f90-4d33-beeb-f3ed2875eb4c': 'Спорт',
  '33771934-028e-4cb3-8744-691e866a923e': 'Исторический',
  '5ca48985-9a9d-4bd8-be29-80dc0303db72': 'Криминал',
  '799c202e-7daa-44eb-9cf7-8a3c0441531e': 'Боевые искусства',
  'caaa44eb-cd40-4177-b930-79d3ef2afe87': 'Школа',
  '87cc87cd-a395-47af-b27a-93258283bbc6': 'Приключения',
  'cdc58593-87dd-415e-bbc0-2ec27bf404cc': 'Фэнтези',
  'ace04997-f6bd-436e-b261-779182193d3d': 'Исекай',
  'acc803a4-c95a-4c22-86fc-eb6b582d82a2': 'Уся',
  'f8f62932-27da-4fe4-8ee1-6779a8c5edba': 'Трагедия',
  '50880a9d-5440-4732-9afb-8f457127e836': 'Меха',
  'b1e97889-25b4-4258-b28b-cd7f4d28ea9b': 'Философия',
  'c8cbe35b-1b2b-4a3f-9c37-db84c4514856': 'Медицина',
  '7064a261-a137-4d3a-8848-2d385de3a99c': 'Супергерои',
  '81c836c9-914a-4eca-981a-560dad663e73': 'Махо-сёдзё',
  'eabc5b4c-6aff-42f3-b657-3e90cbd00b75': 'Сверхъестественное',
  'a1f53773-c69a-4ce5-8cab-fffcd90b1565': 'Магия',
  'd7d1730f-6eb0-4ba6-9437-602cac38664c': 'Вампиры',
  '39730448-9a5f-48a2-85b0-a70db87b1233': 'Демоны',
  '81183756-1453-4c81-aa9e-f6e1b63be016': 'Самураи',
  '489dd859-9b61-4c37-af75-5b18e88daafc': 'Ниндзя',
  '5fff9cde-849c-4d78-aab0-0d52b2ee1d25': 'Выживание',
  '9467335a-1b83-4497-9231-765337a00b96': 'Постапокалипсис',
  '292e862b-2d17-4062-90a2-0356caa4ae27': 'Путешествия во времени',
  '0bc90acb-ccc1-44ca-a34a-b9f3a73259d0': 'Реинкарнация',
  'ac72833b-c4e9-4878-b9db-6c8a4a99444a': 'Военное',
  '85daba54-a71c-4554-8a28-9901a8b0afad': 'Мафия',
  'df33b754-73a3-4c54-80e6-1a74a8058539': 'Полиция',
  '631ef465-9aba-4afb-b0fc-ea10efe274a8': 'Зомби',
  '36fd93ea-e8b8-445e-b836-358f02b3d33d': 'Монстры',
  'dd1f77c5-dea9-4e2b-97ae-224af09caf99': 'Девушки-монстры',
  'd14322ac-4d6f-4e9b-afd9-629d5f4d8a41': 'Злодейка',
  '3bb26d85-09d5-4d2e-880c-c34b974339e9': 'Призраки',
  'e64f6742-c834-471d-8d72-dd51fc02b835': 'Инопланетяне',
  '9438db5a-7e2a-4ac0-b39e-e0d95a34b8a8': 'Видеоигры',
  '8c86611e-fab7-4986-9dec-d1a2f44acdd5': 'Виртуальная реальность',
  'ea2bc92d-1c26-4930-9b7c-d5c0dc1b6869': 'Кулинария',
  'f42fbf9e-188a-447b-9fdc-f19dc1e4d685': 'Музыка',
  '92d6d951-ca5e-429c-ac78-451071cbf064': 'Офис',
  'da2d50ca-3018-4cc0-ac7a-6b7d472a29ea': 'Хулиганы',
  '2bd2e8d0-f146-434a-9b51-fc9ff2c5fe6a': 'Смена пола',
  '9ab53f92-3eed-4e9b-903a-917c86035ee3': 'Кроссдрессинг',
  'fad12b5e-68ba-460e-b933-9ae8318f5b65': 'Гяру',
  '3de8c75d-8ee3-48ff-98ee-e20a65c86451': 'Животные',
};

const TAG_NAME_RU_BY_EN: Record<string, string> = {
  Action: 'Экшен',
  Romance: 'Романтика',
  "Girls' Love": 'Юри',
  "Boys' Love": 'Яой',
  Harem: 'Гарем',
  'Reverse Harem': 'Обратный гарем',
  Comedy: 'Комедия',
  Drama: 'Драма',
  Psychological: 'Психология',
  Horror: 'Ужасы',
  Thriller: 'Триллер',
  Mystery: 'Детектив',
  'Sci-Fi': 'Научная фантастика',
  'Slice of Life': 'Повседневность',
  Sports: 'Спорт',
  Historical: 'Исторический',
  Crime: 'Криминал',
  'Martial Arts': 'Боевые искусства',
  'School Life': 'Школа',
  Adventure: 'Приключения',
  Fantasy: 'Фэнтези',
  Isekai: 'Исекай',
  Wuxia: 'Уся',
  Tragedy: 'Трагедия',
  Mecha: 'Меха',
  Philosophical: 'Философия',
  Medical: 'Медицина',
  Superhero: 'Супергерои',
  'Magical Girls': 'Махо-сёдзё',
  Supernatural: 'Сверхъестественное',
  Magic: 'Магия',
  Vampires: 'Вампиры',
  Demons: 'Демоны',
  Samurai: 'Самураи',
  Ninja: 'Ниндзя',
  Survival: 'Выживание',
  'Post-Apocalyptic': 'Постапокалипсис',
  'Time Travel': 'Путешествия во времени',
  Reincarnation: 'Реинкарнация',
  Military: 'Военное',
  Mafia: 'Мафия',
  Police: 'Полиция',
  Zombies: 'Зомби',
  Monsters: 'Монстры',
  'Monster Girls': 'Девушки-монстры',
  Villainess: 'Злодейка',
  Ghosts: 'Призраки',
  Aliens: 'Инопланетяне',
  'Video Games': 'Видеоигры',
  'Virtual Reality': 'Виртуальная реальность',
  Cooking: 'Кулинария',
  Music: 'Музыка',
  'Office Workers': 'Офис',
  Delinquents: 'Хулиганы',
  Genderswap: 'Смена пола',
  Crossdressing: 'Кроссдрессинг',
  Gyaru: 'Гяру',
  Animals: 'Животные',
  'Award Winning': 'Хит',
  'Full Color': 'Цветная',
  'Web Comic': 'Веб-комикс',
  'Long Strip': 'Вебтун',
  Adaptation: 'Адаптация',
  Oneshot: 'Ваншот',
  '4-Koma': 'Ёнкома',
  Doujinshi: 'Додзинси',
  Anthology: 'Антология',
  Suggestive: 'Этти',
};

const MANGADEX_GENRE_ALLOWLIST = new Set(Object.keys(TAG_NAME_RU_BY_ID));

const FANTASY_TAG_ID = 'cdc58593-87dd-415e-bbc0-2ec27bf404cc';
const ISEKAI_TAG_ID = 'ace04997-f6bd-436e-b261-779182193d3d';

const DIVERSE_GENRE_BUCKETS = [
  'a3c67850-4684-404e-9b7f-c69850ee5da6', // Юри
  '5920b825-4181-4a17-beeb-9918b0ff7a30', // Яой
  '423e2eae-a7a2-4a8b-ac03-a8351462d71d', // Романтика
  'aafb99c1-7f60-43fa-b75f-fc9502ce29c7', // Гарем
  '3b60b75c-a2d7-4860-ab56-05f391bb889c', // Психология
  'cdad7e68-1419-41dd-bdce-27753074a640', // Ужасы
  '69964a64-2f90-4d33-beeb-f3ed2875eb4c', // Спорт
  'ee968100-4191-4968-93d3-f82d72be7e46', // Детектив
  '256c8bd9-4904-4360-bf4f-508a76d67183', // Научная фантастика
  'b9af3a63-f058-46de-a9a0-e0c13906197a', // Драма
  '391b0423-d847-456f-aff0-8b0cfc03066b', // Экшен
  'e5301a23-ebd9-49dd-a0cb-2add944c7fe9', // Повседневность
];

const DEMOGRAPHIC_ALLOWLIST = new Set(['shounen', 'seinen', 'shoujo', 'josei']);

interface RawMangaDexItem {
  id: string;
  attributes: {
    title?: Record<string, string>;
    altTitles?: Array<Record<string, string>>;
    description?: Record<string, string>;
    year?: number | null;
    status?: string;
    contentRating?: string;
    originalLanguage?: string;
    publicationDemographic?: string | null;
    tags?: Array<{ id?: string; attributes?: { name?: Record<string, string> } }>;
  };
  relationships?: Array<{
    type: string;
    attributes?: { fileName?: string; name?: string };
  }>;
}

function mapMangaDexItem(m: RawMangaDexItem, forcedGenreLabel?: string) {
  const altRu = m.attributes.altTitles?.find((t) => t.ru)?.ru;
  const titleObj = m.attributes.title ?? {};
  const title =
    altRu ||
    titleObj.ru ||
    titleObj.en ||
    Object.values(titleObj)[0] ||
    'Без названия';

  const descObj = m.attributes.description ?? {};
  const description =
    descObj.ru ||
    descObj.en ||
    Object.values(descObj)[0] ||
    'Русский перевод доступен для автоматической раскраски.';

  const coverRel = m.relationships?.find((r) => r.type === 'cover_art');
  const coverFile = coverRel?.attributes?.fileName;
  const rawCover = coverFile
    ? `https://uploads.mangadex.org/covers/${m.id}/${coverFile}.512.jpg`
    : '';

  const authorRel = m.relationships?.find((r) => r.type === 'author');
  const author = authorRel?.attributes?.name || 'Неизвестный автор';

  const tagSet = new Set<string>();
  if (forcedGenreLabel) {
    tagSet.add(forcedGenreLabel);
  }
  if (m.attributes.contentRating === 'suggestive') {
    tagSet.add('Этти');
  }
  for (const t of m.attributes.tags ?? []) {
    const byId = t.id ? TAG_NAME_RU_BY_ID[t.id] : undefined;
    const enName = t.attributes?.name?.en || '';
    const ruName =
      byId ||
      t.attributes?.name?.ru ||
      TAG_NAME_RU_BY_EN[enName] ||
      '';
    if (ruName && ruName !== 'Хит' && ruName !== 'Адаптация') {
      tagSet.add(ruName);
    }
    if (tagSet.size >= 3) break;
  }

  const tags = Array.from(tagSet).slice(0, 3);

  return {
    id: m.id,
    title,
    originalTitle: titleObj.en || titleObj['ja-ro'] || Object.values(titleObj)[0] || '',
    description: description.slice(0, 360),
    author,
    year: m.attributes.year ?? null,
    status: m.attributes.status ?? 'ongoing',
    originalLanguage: m.attributes.originalLanguage ?? 'ja',
    demographic: m.attributes.publicationDemographic ?? null,
    genre: tags.length > 0 ? tags.join(' · ') : 'Манга',
    coverUrl: rawCover ? buildProxiedImageUrl(rawCover) : '',
  };
}

let autoLibraryCache: { ts: number; items: ReturnType<typeof mapMangaDexItem>[] } | null = null;
const AUTO_LIBRARY_CACHE_TTL_MS = 15 * 60 * 1000;

async function hasReadableRussianChapters(mangaId: string): Promise<boolean> {
  try {
    const params = new URLSearchParams();
    params.append('translatedLanguage[]', 'ru');
    params.set('limit', '1');
    params.set('includeExternalUrl', '0');
    params.append('contentRating[]', 'safe');
    params.append('contentRating[]', 'suggestive');
    params.append('contentRating[]', 'erotica');
    const r = await fetch(`${MANGADEX_API}/manga/${mangaId}/feed?${params.toString()}`, {
      headers: { 'User-Agent': MANGADEX_UA },
    });
    if (!r.ok) return false;
    const j = (await r.json()) as { total?: number; data?: Array<{ attributes?: { pages?: number } }> };
    return (j.total ?? 0) > 0 && (j.data?.[0]?.attributes?.pages ?? 0) > 0;
  } catch {
    return false;
  }
}

// 0. Auto-Populate Library with ALL Genres (verified readable chapters, cached 15m)
app.get('/api/ru-manga/auto-library', async (_req, res) => {
  try {
    if (autoLibraryCache && Date.now() - autoLibraryCache.ts < AUTO_LIBRARY_CACHE_TTL_MS) {
      return res.json({ items: autoLibraryCache.items });
    }

    const buckets: Array<{ label: string; tagId?: string; suggestiveOnly?: boolean }> = [
      { label: 'Юри', tagId: 'a3c67850-4684-404e-9b7f-c69850ee5da6' },
      { label: 'Яой', tagId: '5920b825-4181-4a17-beeb-9918b0ff7a30' },
      { label: 'Этти', suggestiveOnly: true },
      { label: 'Романтика', tagId: '423e2eae-a7a2-4a8b-ac03-a8351462d71d' },
      { label: 'Гарем', tagId: 'aafb99c1-7f60-43fa-b75f-fc9502ce29c7' },
      { label: 'Экшен', tagId: '391b0423-d847-456f-aff0-8b0cfc03066b' },
      { label: 'Психология', tagId: '3b60b75c-a2d7-4860-ab56-05f391bb889c' },
      { label: 'Ужасы', tagId: 'cdad7e68-1419-41dd-bdce-27753074a640' },
      { label: 'Триллер', tagId: '07251805-a27e-4d59-b488-f0bfbec15168' },
      { label: 'Детектив', tagId: 'ee968100-4191-4968-93d3-f82d72be7e46' },
      { label: 'Драма', tagId: 'b9af3a63-f058-46de-a9a0-e0c13906197a' },
      { label: 'Комедия', tagId: '4d32cc48-9f00-4cca-9b5a-a839f0764984' },
      { label: 'Спорт', tagId: '69964a64-2f90-4d33-beeb-f3ed2875eb4c' },
      { label: 'Научная фантастика', tagId: '256c8bd9-4904-4360-bf4f-508a76d67183' },
      { label: 'Повседневность', tagId: 'e5301a23-ebd9-49dd-a0cb-2add944c7fe9' },
      { label: 'Исторический', tagId: '33771934-028e-4cb3-8744-691e866a923e' },
      { label: 'Школа', tagId: 'caaa44eb-cd40-4177-b930-79d3ef2afe87' },
      { label: 'Фэнтези', tagId: 'cdc58593-87dd-415e-bbc0-2ec27bf404cc' },
    ];

    const results = await Promise.all(
      buckets.map(async (b) => {
        try {
          const params = new URLSearchParams();
          params.set('limit', '5');
          params.append('availableTranslatedLanguage[]', 'ru');
          params.append('includes[]', 'cover_art');
          params.append('includes[]', 'author');
          if (b.suggestiveOnly) {
            params.append('contentRating[]', 'suggestive');
            params.append('contentRating[]', 'erotica');
          } else {
            params.append('contentRating[]', 'safe');
            params.append('contentRating[]', 'suggestive');
            params.append('contentRating[]', 'erotica');
          }
          params.set('hasAvailableChapters', 'true');
          if (b.tagId) {
            params.append('includedTags[]', b.tagId);
          }
          if (b.label !== 'Фэнтези') {
            params.append('excludedTags[]', ISEKAI_TAG_ID);
          }
          params.set('order[followedCount]', 'desc');

          const r = await fetch(`${MANGADEX_API}/manga?${params.toString()}`, {
            headers: { 'User-Agent': MANGADEX_UA },
          });
          if (!r.ok) return [] as ReturnType<typeof mapMangaDexItem>[];
          const j = (await r.json()) as { data?: RawMangaDexItem[] };
          return (j.data ?? []).map((item) => mapMangaDexItem(item, b.label));
        } catch {
          return [] as ReturnType<typeof mapMangaDexItem>[];
        }
      })
    );

    const seen = new Set<string>();
    const candidates: ReturnType<typeof mapMangaDexItem>[] = [];
    for (let round = 0; round < 5; round++) {
      for (const list of results) {
        const item = list[round];
        if (item && !seen.has(item.id)) {
          seen.add(item.id);
          candidates.push(item);
        }
      }
    }

    // Check top 48 candidates in small parallel batches so only mangas with REAL hosted chapters appear
    const verified: ReturnType<typeof mapMangaDexItem>[] = [];
    const batchSize = 12;
    for (let i = 0; i < Math.min(candidates.length, 48) && verified.length < 36; i += batchSize) {
      const slice = candidates.slice(i, i + batchSize);
      const checks = await Promise.all(slice.map((item) => hasReadableRussianChapters(item.id)));
      for (let k = 0; k < slice.length; k++) {
        if (checks[k]) {
          verified.push(slice[k]);
        }
      }
    }

    const finalItems = verified.length > 0 ? verified.slice(0, 36) : candidates.slice(0, 36);
    autoLibraryCache = { ts: Date.now(), items: finalItems };
    return res.json({ items: finalItems });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Auto-library xatosi';
    return res.status(502).json({ error: message });
  }
});

// 1. Search & Browse Russian Manga Catalog (All Genres + Demographics)
app.get('/api/ru-manga/catalog', async (req, res) => {
  try {
    const q = String(req.query.q ?? '').trim();
    const limit = Math.min(24, Math.max(1, Number(req.query.limit) || 18));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const sort = String(req.query.sort ?? 'diverse');
    const bwOnly = String(req.query.bwOnly ?? 'false') === 'true';
    const rawTag = String(req.query.tag ?? '').trim();
    const isEcchiFilter = rawTag === 'ecchi';
    const validTag = MANGADEX_GENRE_ALLOWLIST.has(rawTag) ? rawTag : '';
    const rawDemo = String(req.query.demographic ?? '').trim().toLowerCase();
    const validDemo = DEMOGRAPHIC_ALLOWLIST.has(rawDemo) ? rawDemo : '';
    const excludeFantasy = String(req.query.excludeFantasy ?? 'false') === 'true';

    // Diverse multi-genre mix across all Russian genres
    if (sort === 'diverse' && !validTag && !isEcchiFilter && !q) {
      const bucketOffset = Math.floor(offset / limit) * 2;
      const bucketResults = await Promise.all(
        DIVERSE_GENRE_BUCKETS.map(async (tagId) => {
          const params = new URLSearchParams();
          params.set('limit', '3');
          params.set('offset', String(bucketOffset));
          params.append('availableTranslatedLanguage[]', 'ru');
          params.append('includes[]', 'cover_art');
          params.append('includes[]', 'author');
          params.append('contentRating[]', 'safe');
          params.append('contentRating[]', 'suggestive');
          params.set('hasAvailableChapters', 'true');
          params.append('includedTags[]', tagId);
          params.append('excludedTags[]', ISEKAI_TAG_ID);
          if (excludeFantasy || tagId !== '391b0423-d847-456f-aff0-8b0cfc03066b') {
            params.append('excludedTags[]', FANTASY_TAG_ID);
          }
          if (bwOnly) {
            params.append('originalLanguage[]', 'ja');
          }
          if (validDemo) {
            params.append('publicationDemographic[]', validDemo);
          }
          params.set('order[followedCount]', 'desc');

          const r = await fetch(`${MANGADEX_API}/manga?${params.toString()}`, {
            headers: { 'User-Agent': MANGADEX_UA },
          });
          if (!r.ok) return [] as ReturnType<typeof mapMangaDexItem>[];
          const j = (await r.json()) as { data?: RawMangaDexItem[] };
          const forcedLabel = TAG_NAME_RU_BY_ID[tagId];
          return (j.data ?? []).map((item) => mapMangaDexItem(item, forcedLabel));
        })
      );

      const seen = new Set<string>();
      const interleaved: ReturnType<typeof mapMangaDexItem>[] = [];
      for (let round = 0; round < 3 && interleaved.length < limit; round++) {
        for (const bucket of bucketResults) {
          const item = bucket[round];
          if (item && !seen.has(item.id)) {
            seen.add(item.id);
            interleaved.push(item);
            if (interleaved.length >= limit) break;
          }
        }
      }

      return res.json({
        total: Math.max(interleaved.length, 360),
        items: interleaved,
      });
    }

    const params = new URLSearchParams();
    params.set('limit', String(limit));
    params.set('offset', String(offset));
    params.append('availableTranslatedLanguage[]', 'ru');
    params.append('includes[]', 'cover_art');
    params.append('includes[]', 'author');
    if (isEcchiFilter) {
      params.append('contentRating[]', 'suggestive');
      params.append('contentRating[]', 'erotica');
    } else {
      params.append('contentRating[]', 'safe');
      params.append('contentRating[]', 'suggestive');
      params.append('contentRating[]', 'erotica');
    }
    params.set('hasAvailableChapters', 'true');

    if (bwOnly) {
      params.append('originalLanguage[]', 'ja');
    }
    if (validTag) {
      params.append('includedTags[]', validTag);
    }
    if (excludeFantasy && validTag !== FANTASY_TAG_ID && validTag !== ISEKAI_TAG_ID) {
      params.append('excludedTags[]', FANTASY_TAG_ID);
      params.append('excludedTags[]', ISEKAI_TAG_ID);
    }
    if (validDemo) {
      params.append('publicationDemographic[]', validDemo);
    }
    if (q) {
      params.set('title', q);
    }

    if (sort === 'latest') {
      params.set('order[latestUploadedChapter]', 'desc');
    } else if (sort === 'rating') {
      params.set('order[rating]', 'desc');
    } else {
      params.set('order[followedCount]', 'desc');
    }

    const upstream = await fetch(`${MANGADEX_API}/manga?${params.toString()}`, {
      headers: { 'User-Agent': MANGADEX_UA },
    });

    if (!upstream.ok) {
      return res.status(upstream.status).json({
        error: `Ruscha manga katalogi javob bermadi (${upstream.status})`,
      });
    }

    const json = (await upstream.json()) as {
      total?: number;
      data?: RawMangaDexItem[];
    };

    const forcedLabel = isEcchiFilter
      ? 'Этти'
      : validTag
      ? TAG_NAME_RU_BY_ID[validTag]
      : undefined;
    const items = (json.data ?? []).map((item) => mapMangaDexItem(item, forcedLabel));

    return res.json({
      total: json.total ?? items.length,
      items,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Katalog yuklash xatosi';
    return res.status(502).json({ error: message });
  }
});

// 1b. Stream ALL Russian-translated mangas across ALL genres (safe + suggestive + erotica, excluding pornographic)
const ALL_MANGA_CACHE_TTL_MS = 30 * 60 * 1000;
const allMangaPagesCache = new Map<
  string,
  { ts: number; total: number; items: ReturnType<typeof mapMangaDexItem>[] }
>();

app.get('/api/ru-manga/all', async (req, res) => {
  try {
    const limit = Math.min(100, Math.max(20, Number(req.query.limit) || 100));
    const offset = Math.max(0, Math.min(9900, Number(req.query.offset) || 0));
    const cacheKey = `${offset}:${limit}`;
    const cached = allMangaPagesCache.get(cacheKey);
    if (cached && Date.now() - cached.ts < ALL_MANGA_CACHE_TTL_MS) {
      return res.json({
        total: cached.total,
        offset,
        limit,
        hasMore: offset + cached.items.length < Math.min(cached.total, 10000),
        items: cached.items,
      });
    }

    const params = new URLSearchParams();
    params.set('limit', String(limit));
    params.set('offset', String(offset));
    params.append('availableTranslatedLanguage[]', 'ru');
    params.append('includes[]', 'cover_art');
    params.append('includes[]', 'author');
    params.append('contentRating[]', 'safe');
    params.append('contentRating[]', 'suggestive');
    params.append('contentRating[]', 'erotica');
    params.set('hasAvailableChapters', 'true');
    params.set('order[followedCount]', 'desc');

    const upstream = await fetch(`${MANGADEX_API}/manga?${params.toString()}`, {
      headers: { 'User-Agent': MANGADEX_UA },
    });
    if (!upstream.ok) {
      return res.status(upstream.status).json({
        error: `MangaDex javob bermadi (${upstream.status})`,
      });
    }

    const json = (await upstream.json()) as {
      total?: number;
      data?: RawMangaDexItem[];
    };
    const items = (json.data ?? []).map((item) => mapMangaDexItem(item));
    const total = json.total ?? offset + items.length;

    allMangaPagesCache.set(cacheKey, { ts: Date.now(), total, items });
    return res.json({
      total,
      offset,
      limit,
      hasMore: offset + items.length < Math.min(total, 10000) && items.length > 0,
      items,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Barcha mangalarni yuklash xatosi';
    return res.status(502).json({ error: message });
  }
});

// Helper to fetch ALL hosted chapters for a manga and language (paginates 500 at a time up to 5000 feed entries)
type RawChapterFeedItem = {
  id: string;
  attributes: {
    volume?: string | null;
    chapter?: string | null;
    title?: string | null;
    pages?: number;
    externalUrl?: string | null;
    publishAt?: string;
    translatedLanguage?: string;
  };
  relationships?: Array<{
    type: string;
    attributes?: { name?: string };
  }>;
};

interface ChapterListEntry {
  id: string;
  chapter: string;
  volume: string | null;
  title: string;
  pages: number;
  publishAt: string;
  group: string;
  lang: string;
}

async function fetchAllHostedChapters(
  mangaId: string,
  lang: string
): Promise<ChapterListEntry[]> {
  const PAGE_SIZE = 500;
  const MAX_FEED_ITEMS = 5000;
  const byChapterKey = new Map<string, ChapterListEntry>();

  let offset = 0;
  let total = Infinity;

  while (offset < total && offset < MAX_FEED_ITEMS) {
    const params = new URLSearchParams();
    params.append('translatedLanguage[]', lang);
    params.set('order[chapter]', 'asc');
    params.set('limit', String(PAGE_SIZE));
    params.set('offset', String(offset));
    params.set('includeExternalUrl', '0');
    params.append('includes[]', 'scanlation_group');
    // Include safe, suggestive, and non-pornographic mature mainstream (erotica, e.g. Berserk); strictly exclude pornographic
    params.append('contentRating[]', 'safe');
    params.append('contentRating[]', 'suggestive');
    params.append('contentRating[]', 'erotica');

    const upstream = await fetch(
      `${MANGADEX_API}/manga/${mangaId}/feed?${params.toString()}`,
      { headers: { 'User-Agent': MANGADEX_UA } }
    );

    if (!upstream.ok) {
      if (offset === 0) {
        throw new Error(`Boblar ro'yxatini yuklab bo'lmadi (${upstream.status})`);
      }
      break;
    }

    const json = (await upstream.json()) as {
      total?: number;
      data?: RawChapterFeedItem[];
    };

    const rows = json.data ?? [];
    total = json.total ?? rows.length;

    for (const ch of rows) {
      if (ch.attributes.externalUrl || !ch.attributes.pages || ch.attributes.pages <= 0) {
        continue;
      }
      const rawCh = ch.attributes.chapter?.trim();
      const chNum = rawCh || '';
      // Normalize numeric chapter keys (e.g. "01" and "1" -> "1") so duplicate scanlations merge cleanly
      const numVal = rawCh !== undefined && rawCh !== '' ? Number(rawCh) : NaN;
      const dedupeKey = !rawCh
        ? `extra-${ch.id}`
        : !Number.isNaN(numVal)
        ? `n-${numVal}`
        : `s-${rawCh.toLowerCase()}`;

      const groupName =
        ch.relationships?.find((r) => r.type === 'scanlation_group')?.attributes?.name ||
        `${lang.toUpperCase()} Перевод`;

      const displayLabel = rawCh
        ? ch.attributes.title?.trim()
          ? `Глава ${rawCh}: ${ch.attributes.title.trim()}`
          : `Глава ${rawCh}`
        : ch.attributes.title?.trim()
        ? ch.attributes.title.trim()
        : 'Экстра / Ваншот';

      const entry: ChapterListEntry = {
        id: ch.id,
        chapter: chNum || '0',
        volume: ch.attributes.volume ?? null,
        title: displayLabel,
        pages: ch.attributes.pages,
        publishAt: ch.attributes.publishAt ?? '',
        group: groupName,
        lang,
      };

      const existing = byChapterKey.get(dedupeKey);
      if (
        !existing ||
        entry.pages > existing.pages ||
        (entry.pages === existing.pages && entry.publishAt > existing.publishAt)
      ) {
        byChapterKey.set(dedupeKey, entry);
      }
    }

    offset += PAGE_SIZE;
    if (rows.length < PAGE_SIZE) break;
  }

  return Array.from(byChapterKey.values()).sort((a, b) => {
    const na = parseFloat(a.chapter);
    const nb = parseFloat(b.chapter);
    if (!Number.isNaN(na) && !Number.isNaN(nb) && na !== nb) return na - nb;
    return a.chapter.localeCompare(b.chapter);
  });
}

// 2. List ALL Chapters for a Manga (paginated RU primary, optional UZ/EN fallback when RU has 0 hosted chapters)
app.get('/api/ru-manga/:mangaId/chapters', async (req, res) => {
  try {
    const mangaId = String(req.params.mangaId ?? '').trim();
    if (!/^[a-f0-9-]{20,64}$/i.test(mangaId)) {
      return res.status(400).json({ error: "Manga identifikatori noto'g'ri" });
    }

    const requestedLang = String(req.query.lang ?? '').trim().toLowerCase();
    const allowedLangs = new Set(['ru', 'uz', 'en']);
    const primaryLang = allowedLangs.has(requestedLang) ? requestedLang : 'ru';

    let chapters = await fetchAllHostedChapters(mangaId, primaryLang);
    let usedLang = primaryLang;

    // If user didn't force a specific language and RU has 0 hosted chapters, fall back to UZ then EN
    if (chapters.length === 0 && !requestedLang) {
      for (const fallback of ['uz', 'en']) {
        const fbChapters = await fetchAllHostedChapters(mangaId, fallback);
        if (fbChapters.length > 0) {
          chapters = fbChapters;
          usedLang = fallback;
          break;
        }
      }
    }

    return res.json({
      chapters,
      total: chapters.length,
      language: usedLang,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Boblar yuklash xatosi';
    return res.status(502).json({ error: message });
  }
});

// 3. Fetch Page URLs for a Russian Chapter
app.get('/api/ru-manga/chapter/:chapterId/pages', async (req, res) => {
  try {
    const chapterId = String(req.params.chapterId ?? '').trim();
    if (!/^[a-f0-9-]{20,64}$/i.test(chapterId)) {
      return res.status(400).json({ error: "Bob identifikatori noto'g'ri" });
    }

    const quality = String(req.query.quality ?? 'saver');
    const upstream = await fetch(`${MANGADEX_API}/at-home/server/${chapterId}`, {
      headers: { 'User-Agent': MANGADEX_UA },
    });

    if (!upstream.ok) {
      return res.status(upstream.status).json({
        error: `Sahifalarni olib bo'lmadi (${upstream.status})`,
      });
    }

    const json = (await upstream.json()) as {
      baseUrl?: string;
      chapter?: {
        hash?: string;
        data?: string[];
        dataSaver?: string[];
      };
    };

    const baseUrl = json.baseUrl;
    const hash = json.chapter?.hash;
    const useHd = quality === 'hd' && (json.chapter?.data?.length ?? 0) > 0;
    const files = useHd ? json.chapter?.data ?? [] : json.chapter?.dataSaver ?? json.chapter?.data ?? [];
    const folder = useHd ? 'data' : json.chapter?.dataSaver?.length ? 'data-saver' : 'data';

    if (!baseUrl || !hash || files.length === 0) {
      return res.status(404).json({ error: "Ushbu bobda sahifalar topilmadi" });
    }

    const pages = files.map((fileName, idx) => {
      const rawUrl = `${baseUrl}/${folder}/${hash}/${fileName}`;
      return {
        index: idx,
        name: fileName,
        url: buildProxiedImageUrl(rawUrl),
      };
    });

    return res.json({ pages });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Sahifalarni yuklash xatosi';
    return res.status(502).json({ error: message });
  }
});

// 4. Strictly Allowlisted Manga Image Proxy (enables CORS-clean canvas colorization)
app.get('/api/ru-manga/image', async (req, res) => {
  try {
    const rawUrl = String(req.query.url ?? '').trim();
    if (!rawUrl) {
      return res.status(400).send('Missing url');
    }

    let parsed: URL;
    try {
      parsed = new URL(rawUrl);
    } catch {
      return res.status(400).send('Invalid url');
    }

    if (parsed.protocol !== 'https:' || !isAllowedMangaImageHost(parsed.hostname)) {
      return res.status(403).send('Host not allowed');
    }

    const upstream = await fetch(parsed.toString(), {
      headers: {
        'User-Agent': MANGADEX_UA,
        Referer: 'https://mangadex.org/',
      },
    });

    if (!upstream.ok) {
      return res.status(upstream.status).send('Image fetch failed');
    }

    const contentType = upstream.headers.get('content-type') || 'image/jpeg';
    const arrayBuffer = await upstream.arrayBuffer();
    res.setHeader('Content-Type', contentType);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    return res.send(Buffer.from(arrayBuffer));
  } catch {
    return res.status(502).send('Image proxy error');
  }
});

// --- URL & Image Validation Helpers ---
const SHARKY_SPACE_ORIGIN = 'https://sharky172-manga-light-colorizer.hf.space';
const DATA_IMAGE_REGEX = /^data:image\/(png|jpeg|jpg|webp);base64,([A-Za-z0-9+/=\s]+)$/i;
const MAX_IMAGE_BYTES = 15 * 1024 * 1024;

function isPrivateOrLocalHost(hostname: string): boolean {
  const h = hostname.toLowerCase().replace(/^\[|\]$/g, '');
  if (
    h === 'localhost' ||
    h.endsWith('.localhost') ||
    h === '0.0.0.0' ||
    h === '::1' ||
    h === '::' ||
    h.startsWith('fc') ||
    h.startsWith('fd') ||
    h.startsWith('fe80')
  ) {
    return true;
  }
  const ipv4 = h.match(/^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/);
  if (ipv4) {
    const a = Number(ipv4[1]);
    const b = Number(ipv4[2]);
    if (a === 127 || a === 10 || a === 0) return true;
    if (a === 169 && b === 254) return true;
    if (a === 192 && b === 168) return true;
    if (a === 172 && b >= 16 && b <= 31) return true;
  }
  return false;
}

function validateExternalGpuUrl(rawUrl: string): { ok: true; url: URL } | { ok: false; error: string } {
  const trimmed = rawUrl.trim();
  if (!trimmed) {
    return { ok: false, error: 'GPU server manzili kiritilmagan.' };
  }
  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return {
      ok: false,
      error: "Server manzili noto'g'ri formatda. Masalan: https://xxxx.ngrok-free.app",
    };
  }
  if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
    return {
      ok: false,
      error: "Faqat http:// yoki https:// manzillar qo'llab-quvvatlanadi.",
    };
  }
  if (isPrivateOrLocalHost(parsed.hostname)) {
    return {
      ok: false,
      error: 'Ichki yoki lokal tarmoq manzillariga ulanish taqiqlangan. Ochiq ngrok/HTTPS manzil kiriting.',
    };
  }
  return { ok: true, url: parsed };
}

function parseValidatedImageDataUrl(
  rawDataUrl: unknown
): { ok: true; mime: string; buffer: Buffer; normalizedDataUrl: string } | { ok: false; error: string } {
  if (typeof rawDataUrl !== 'string') {
    return { ok: false, error: "Rasm ma'lumoti yuborilmadi." };
  }
  const match = rawDataUrl.trim().match(DATA_IMAGE_REGEX);
  if (!match) {
    return {
      ok: false,
      error: "Faqat PNG, JPEG yoki WEBP formatidagi rasm qo'llab-quvvatlanadi.",
    };
  }
  const subtype = match[1].toLowerCase() === 'jpg' ? 'jpeg' : match[1].toLowerCase();
  const cleanB64 = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(cleanB64, 'base64');
  if (buffer.length === 0 || buffer.length > MAX_IMAGE_BYTES) {
    return {
      ok: false,
      error: "Rasm hajmi bo'sh yoki 15 MB chegarasidan katta.",
    };
  }
  return {
    ok: true,
    mime: `image/${subtype}`,
    buffer,
    normalizedDataUrl: `data:image/${subtype};base64,${cleanB64}`,
  };
}

// --- 1. Free Cloud Neural GAN Colorizer (sharky172/manga-light-colorizer) ---
app.post('/api/colorize/cloud-ai', async (req, res) => {
  try {
    const { imageDataUrl, inferSize = '768', fileName = 'manga_page.jpg' } = req.body ?? {};

    const parsedImg = parseValidatedImageDataUrl(imageDataUrl);
    if (!parsedImg.ok) {
      return res.status(400).json({ error: parsedImg.error });
    }

    const sizeStr = String(inferSize);
    const allowedSizes = new Set(['512', '768', '1024']);
    const validSize = allowedSizes.has(sizeStr) ? Number(sizeStr) : 768;

    const safeFileName = String(fileName)
      .replace(/[^a-zA-Z0-9._-]/g, '_')
      .slice(0, 64) || 'manga_page.jpg';

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120000);

    try {
      // Step 1: Upload page to Gradio Space
      const form = new FormData();
      const uint8 = new Uint8Array(parsedImg.buffer);
      form.append('files', new Blob([uint8], { type: parsedImg.mime }), safeFileName);

      const uploadRes = await fetch(`${SHARKY_SPACE_ORIGIN}/gradio_api/upload`, {
        method: 'POST',
        body: form,
        signal: controller.signal,
      });

      if (!uploadRes.ok) {
        const text = await uploadRes.text().catch(() => '');
        return res.status(502).json({
          error: `AI serverga rasm yuklab bo'lmadi (${uploadRes.status}): ${text.slice(0, 140)}`,
        });
      }

      const uploadedPaths = (await uploadRes.json()) as unknown;
      if (!Array.isArray(uploadedPaths) || typeof uploadedPaths[0] !== 'string') {
        return res.status(502).json({
          error: "AI server yuklangan fayl manzilini qaytarmadi.",
        });
      }

      // Step 2: Queue inference on /colorize_image
      const callRes = await fetch(`${SHARKY_SPACE_ORIGIN}/gradio_api/call/colorize_image`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          data: [
            {
              path: uploadedPaths[0],
              meta: { _type: 'gradio.FileData' },
            },
            validSize,
          ],
        }),
      });

      if (!callRes.ok) {
        const text = await callRes.text().catch(() => '');
        return res.status(502).json({
          error: `AI ranglash so'rovi rad etildi (${callRes.status}): ${text.slice(0, 140)}`,
        });
      }

      const callJson = (await callRes.json()) as { event_id?: string };
      if (!callJson.event_id) {
        return res.status(502).json({
          error: 'AI server event_id qaytarmadi.',
        });
      }

      // Step 3: Read SSE stream until complete or error
      const sseRes = await fetch(
        `${SHARKY_SPACE_ORIGIN}/gradio_api/call/colorize_image/${encodeURIComponent(callJson.event_id)}`,
        { signal: controller.signal }
      );

      if (!sseRes.ok) {
        return res.status(502).json({
          error: `AI natijasini olishda xato (${sseRes.status}).`,
        });
      }

      const sseText = await sseRes.text();
      const blocks = sseText.split(/\r?\n\r?\n/);
      let completeDataRaw: string | null = null;
      let errorDataRaw: string | null = null;

      for (const block of blocks) {
        const lines = block.split(/\r?\n/);
        let eventName = '';
        const dataLines: string[] = [];
        for (const line of lines) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trim());
          }
        }
        if (eventName === 'complete' && dataLines.length > 0) {
          completeDataRaw = dataLines.join('\n');
        } else if (eventName === 'error') {
          errorDataRaw = dataLines.join('\n') || 'AI modeli xato qaytardi.';
        }
      }

      if (errorDataRaw) {
        return res.status(502).json({
          error: `AI ranglash xatosi: ${errorDataRaw.slice(0, 180)}`,
        });
      }

      if (!completeDataRaw) {
        return res.status(502).json({
          error: 'AI server tugallangan natija qaytarmadi. Birozdan so‘ng qayta urining.',
        });
      }

      const parsedOutput = JSON.parse(completeDataRaw) as unknown[];
      const imgObj = parsedOutput?.[0] as { url?: string; path?: string } | undefined;
      const statusText = typeof parsedOutput?.[1] === 'string' ? parsedOutput[1] : '';

      let outputUrl = imgObj?.url || '';
      if (!outputUrl && imgObj?.path) {
        outputUrl = `${SHARKY_SPACE_ORIGIN}/gradio_api/file=${imgObj.path}`;
      }

      if (!outputUrl) {
        return res.status(502).json({
          error: 'AI javobida ranglangan rasm manzili topilmadi.',
        });
      }

      // Strictly confirm output image URL stays on sharky172 HF Space origin
      let parsedOutUrl: URL;
      try {
        parsedOutUrl = new URL(outputUrl);
      } catch {
        return res.status(502).json({ error: 'Natija rasm manzili yaroqsiz.' });
      }
      if (parsedOutUrl.origin !== SHARKY_SPACE_ORIGIN) {
        return res.status(502).json({ error: 'Ruxsat etilmagan natija manzili.' });
      }

      // Step 4: Download AI-colorized image & return as base64 Data URL
      const outRes = await fetch(parsedOutUrl.toString(), {
        signal: controller.signal,
      });
      if (!outRes.ok) {
        return res.status(502).json({
          error: `Ranglangan rasmni yuklab bo'lmadi (${outRes.status}).`,
        });
      }
      const rawMime = (outRes.headers.get('content-type') || 'image/webp').split(';')[0].trim().toLowerCase();
      const outMime =
        rawMime === 'image/png' || rawMime === 'image/jpeg' || rawMime === 'image/webp'
          ? rawMime
          : 'image/webp';
      const outBuf = Buffer.from(await outRes.arrayBuffer());
      const coloredImage = `data:${outMime};base64,${outBuf.toString('base64')}`;

      return res.json({
        coloredImage,
        statusText,
        engine: 'sharky172/manga-light-colorizer',
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const message = isAbort
      ? "AI server juda uzoq javob berdi (vaqt tugadi). Qayta urinib ko'ring."
      : err instanceof Error
      ? err.message
      : 'AI server bilan ulanishda xatolik';
    return res.status(502).json({ error: message });
  }
});

// --- 2. BinitDOX/Manga-Colorizer & Manga-Colorization-FJ GPU Proxy ---
app.post('/api/colorize/binitdox/ping', async (req, res) => {
  try {
    const rawEndpoint = String(
      req.body?.remoteUrl || process.env.BINITDOX_SERVER_URL || ''
    );
    const check = validateExternalGpuUrl(rawEndpoint);
    if (!check.ok) {
      return res.status(400).json({ ok: false, error: check.error });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const pingUrl = `${check.url.origin}/`;
      const upstream = await fetch(pingUrl, {
        headers: { 'ngrok-skip-browser-warning': 'true' },
        signal: controller.signal,
      });
      const text = (await upstream.text().catch(() => '')).trim();
      if (!upstream.ok) {
        return res.status(upstream.status).json({
          ok: false,
          error: `GPU server xatosi (${upstream.status}): ${text.slice(0, 140)}`,
        });
      }
      return res.json({
        ok: true,
        message: text.slice(0, 140) || 'GPU server faol va tayyor!',
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch (err) {
    const message =
      err instanceof Error ? err.message : "GPU serverga ulanib bo'lmadi";
    return res.status(502).json({ ok: false, error: message });
  }
});

app.post('/api/colorize/binitdox', async (req, res) => {
  try {
    const {
      remoteUrl,
      imgName = 'page.jpg',
      imgWidth = 768,
      imgHeight = 1080,
      imgData,
      useSuperRes = false,
    } = req.body ?? {};

    const rawEndpoint = String(
      remoteUrl || process.env.BINITDOX_SERVER_URL || ''
    );
    const check = validateExternalGpuUrl(rawEndpoint);
    if (!check.ok) {
      return res.status(400).json({ error: check.error });
    }

    const parsedImg = parseValidatedImageDataUrl(imgData);
    if (!parsedImg.ok) {
      return res.status(400).json({ error: parsedImg.error });
    }

    const basePath = check.url.pathname.replace(/\/+$/, '');
    const targetEndpoint = basePath.endsWith('/colorize-image-data')
      ? check.url.toString()
      : `${check.url.origin}${basePath}/colorize-image-data`;

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 120000);

    try {
      const upstream = await fetch(targetEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'ngrok-skip-browser-warning': 'true',
        },
        signal: controller.signal,
        body: JSON.stringify({
          imgName: String(imgName).slice(0, 80),
          imgWidth: Math.max(64, Math.min(4096, Number(imgWidth) || 768)),
          imgHeight: Math.max(64, Math.min(4096, Number(imgHeight) || 1080)),
          imgData: parsedImg.normalizedDataUrl,
          useSuperRes: Boolean(useSuperRes),
        }),
      });

      if (!upstream.ok) {
        const text = await upstream.text().catch(() => '');
        return res.status(upstream.status).json({
          error: `BinitDOX/FJ server xatosi (${upstream.status}): ${text.slice(0, 160)}`,
        });
      }

      const payload = (await upstream.json()) as {
        colorImgData?: string;
        msg?: string;
      };

      if (!payload.colorImgData || typeof payload.colorImgData !== 'string') {
        return res.status(502).json({
          error: payload.msg || 'GPU server ranglangan rasm qaytarmadi.',
        });
      }

      const coloredImage = payload.colorImgData.startsWith('data:image/')
        ? payload.colorImgData
        : `data:image/png;base64,${payload.colorImgData}`;

      return res.json({
        coloredImage,
        engine: 'binitdox',
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch (err) {
    const isAbort = err instanceof Error && err.name === 'AbortError';
    const message = isAbort
      ? 'BinitDOX/FJ GPU server vaqtida javob bermadi.'
      : err instanceof Error
      ? err.message
      : 'GPU server ulanish xatosi';
    return res.status(502).json({ error: message });
  }
});

async function startServer() {
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true, hmr: false },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('/{*splat}', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`MangaNinja Studio server running at http://0.0.0.0:${PORT}`);
  });
}

startServer();
