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
