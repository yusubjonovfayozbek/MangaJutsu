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
    remoteConfigured: Boolean(process.env.MANGANINJA_REMOTE_URL),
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

// 1. Search & Browse Russian Manga Catalog
app.get('/api/ru-manga/catalog', async (req, res) => {
  try {
    const q = String(req.query.q ?? '').trim();
    const limit = Math.min(24, Math.max(1, Number(req.query.limit) || 18));
    const offset = Math.max(0, Number(req.query.offset) || 0);
    const sort = String(req.query.sort ?? 'followedCount');
    const bwOnly = String(req.query.bwOnly ?? 'true') === 'true';

    const params = new URLSearchParams();
    params.set('limit', String(limit));
    params.set('offset', String(offset));
    params.append('availableTranslatedLanguage[]', 'ru');
    params.append('includes[]', 'cover_art');
    params.append('includes[]', 'author');
    params.append('contentRating[]', 'safe');
    params.append('contentRating[]', 'suggestive');
    params.set('hasAvailableChapters', 'true');

    if (bwOnly) {
      params.append('originalLanguage[]', 'ja');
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
      data?: Array<{
        id: string;
        attributes: {
          title?: Record<string, string>;
          altTitles?: Array<Record<string, string>>;
          description?: Record<string, string>;
          year?: number | null;
          status?: string;
          originalLanguage?: string;
          tags?: Array<{ attributes?: { name?: Record<string, string> } }>;
        };
        relationships?: Array<{
          type: string;
          attributes?: { fileName?: string; name?: string };
        }>;
      }>;
    };

    const items = (json.data ?? []).map((m) => {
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

      const tags = (m.attributes.tags ?? [])
        .map((t) => t.attributes?.name?.ru || t.attributes?.name?.en || '')
        .filter(Boolean)
        .slice(0, 3);

      return {
        id: m.id,
        title,
        originalTitle: titleObj.en || titleObj['ja-ro'] || Object.values(titleObj)[0] || '',
        description: description.slice(0, 360),
        author,
        year: m.attributes.year ?? null,
        status: m.attributes.status ?? 'ongoing',
        originalLanguage: m.attributes.originalLanguage ?? 'ja',
        genre: tags.length > 0 ? tags.join(' · ') : 'Манга · RU',
        coverUrl: rawCover ? buildProxiedImageUrl(rawCover) : '',
      };
    });

    return res.json({
      total: json.total ?? items.length,
      items,
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Katalog yuklash xatosi';
    return res.status(502).json({ error: message });
  }
});

// 2. List Russian-translated Chapters for a Manga
app.get('/api/ru-manga/:mangaId/chapters', async (req, res) => {
  try {
    const mangaId = String(req.params.mangaId ?? '').trim();
    if (!/^[a-f0-9-]{20,64}$/i.test(mangaId)) {
      return res.status(400).json({ error: "Manga identifikatori noto'g'ri" });
    }

    const params = new URLSearchParams();
    params.append('translatedLanguage[]', 'ru');
    params.set('order[chapter]', 'asc');
    params.set('limit', '100');
    params.set('includeExternalUrl', '0');
    params.append('includes[]', 'scanlation_group');
    params.append('contentRating[]', 'safe');
    params.append('contentRating[]', 'suggestive');

    const upstream = await fetch(
      `${MANGADEX_API}/manga/${mangaId}/feed?${params.toString()}`,
      { headers: { 'User-Agent': MANGADEX_UA } }
    );

    if (!upstream.ok) {
      return res.status(upstream.status).json({
        error: `Boblar ro'yxatini yuklab bo'lmadi (${upstream.status})`,
      });
    }

    const json = (await upstream.json()) as {
      data?: Array<{
        id: string;
        attributes: {
          volume?: string | null;
          chapter?: string | null;
          title?: string | null;
          pages?: number;
          externalUrl?: string | null;
          publishAt?: string;
        };
        relationships?: Array<{
          type: string;
          attributes?: { name?: string };
        }>;
      }>;
    };

    // Keep valid hosted chapters with pages > 0 and deduplicate by chapter number (prefer highest page count)
    const byChapterKey = new Map<
      string,
      {
        id: string;
        chapter: string;
        volume: string | null;
        title: string;
        pages: number;
        publishAt: string;
        group: string;
      }
    >();

    for (const ch of json.data ?? []) {
      if (ch.attributes.externalUrl || !ch.attributes.pages || ch.attributes.pages <= 0) {
        continue;
      }
      const chNum = ch.attributes.chapter || '0';
      const groupName =
        ch.relationships?.find((r) => r.type === 'scanlation_group')?.attributes?.name ||
        'RU Перевод';
      const entry = {
        id: ch.id,
        chapter: chNum,
        volume: ch.attributes.volume ?? null,
        title: ch.attributes.title?.trim()
          ? `Глава ${chNum}: ${ch.attributes.title.trim()}`
          : `Глава ${chNum}`,
        pages: ch.attributes.pages,
        publishAt: ch.attributes.publishAt ?? '',
        group: groupName,
      };
      const existing = byChapterKey.get(chNum);
      if (!existing || entry.pages > existing.pages) {
        byChapterKey.set(chNum, entry);
      }
    }

    const chapters = Array.from(byChapterKey.values()).sort((a, b) => {
      const na = parseFloat(a.chapter);
      const nb = parseFloat(b.chapter);
      if (!Number.isNaN(na) && !Number.isNaN(nb)) return na - nb;
      return a.chapter.localeCompare(b.chapter);
    });

    return res.json({ chapters });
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

// Optional proxy for users connecting their own self-hosted MangaNinja Python/Gradio GPU server
app.post('/api/remote-colorize', async (req, res) => {
  try {
    const {
      remoteUrl,
      targetImage,
      referenceImage,
      isLineart = true,
      denoiseSteps = 20,
      guidanceScaleRef = 9,
      guidanceScalePoint = 15,
      points = [],
    } = req.body ?? {};

    const endpoint = String(remoteUrl || process.env.MANGANINJA_REMOTE_URL || '').trim();
    if (!endpoint) {
      return res.status(400).json({
        error: "Tashqi MangaNinja server manzili kiritilmagan.",
      });
    }

    let parsedUrl: URL;
    try {
      parsedUrl = new URL(endpoint);
    } catch {
      return res.status(400).json({
        error: "Server manzili noto'g'ri formatda. Masalan: https://your-gpu-server/api/predict",
      });
    }

    if (parsedUrl.protocol !== 'http:' && parsedUrl.protocol !== 'https:') {
      return res.status(400).json({
        error: "Faqat http:// yoki https:// manzillar qo'llab-quvvatlanadi.",
      });
    }

    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 90000);

    try {
      const upstream = await fetch(parsedUrl.toString(), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          data: [
            referenceImage || targetImage,
            targetImage,
            denoiseSteps,
            guidanceScaleRef,
            guidanceScalePoint,
            -1,
            JSON.stringify(points.map((p: { refY: number; refX: number }) => [Math.round(p.refY * 512), Math.round(p.refX * 512)])),
            JSON.stringify(points.map((p: { targetY: number; targetX: number }) => [Math.round(p.targetY * 512), Math.round(p.targetX * 512)])),
            Boolean(isLineart),
          ],
        }),
      });

      if (!upstream.ok) {
        const text = await upstream.text().catch(() => '');
        return res.status(upstream.status).json({
          error: `Tashqi MangaNinja server xatosi (${upstream.status}): ${text.slice(0, 180)}`,
        });
      }

      const payload = (await upstream.json()) as { data?: unknown[]; coloredImage?: string };
      const firstOutput = Array.isArray(payload.data) ? payload.data[0] : payload.coloredImage;

      if (typeof firstOutput === 'string' && firstOutput.startsWith('data:image/')) {
        return res.json({ coloredImage: firstOutput });
      }
      if (
        firstOutput &&
        typeof firstOutput === 'object' &&
        'url' in firstOutput &&
        typeof (firstOutput as { url?: unknown }).url === 'string'
      ) {
        return res.json({ coloredImage: (firstOutput as { url: string }).url });
      }

      return res.status(502).json({
        error: "Tashqi server kutilgan rasm javobini qaytarmadi.",
      });
    } finally {
      clearTimeout(timeout);
    }
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Server ulanish xatosi';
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
