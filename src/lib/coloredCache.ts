import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  query,
  serverTimestamp,
  setDoc,
  where,
} from 'firebase/firestore';
import { getDownloadURL, ref, uploadBytes } from 'firebase/storage';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
  storage,
} from './firebase';
import type { ColorEngineMode, MangaSeries } from '../types/manga';
import { DEFAULT_MANGANINJA_PARAMS } from '../types/manga';

export interface CachedColoredPage {
  pageKey: string;
  mangaId: string;
  chapterId: string;
  pageIndex: number;
  originalUrl: string;
  coloredUrl: string;
  coloredBy: ColorEngineMode;
  width: number;
  height: number;
  processingMs: number;
  updatedAt?: number;
}

const COLORED_PAGES_COLLECTION = 'colored_pages';
const SHARED_MANGAS_COLLECTION = 'shared_mangas';

/**
 * Ensures any identifier strictly matches Firestore rules ID pattern: ^[a-zA-Z0-9_\-]+$ (<= 128 chars).
 */
export function sanitizeFirestoreId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/^_+|_+$/g, '');
  if (!cleaned) return 'unknown';
  return cleaned.slice(0, 128);
}

function dataUrlToBlob(dataUrl: string): Blob {
  const [header, b64] = dataUrl.split(',');
  const mimeMatch = header.match(/data:([^;]+)/i);
  const mime = mimeMatch ? mimeMatch[1] : 'image/webp';
  const binary = atob(b64 || '');
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return new Blob([bytes], { type: mime });
}

/**
 * Compresses an AI-colorized Data URL to crisp WebP well under Firestore's 1MB limit
 * as a reliable fallback if Firebase Storage bucket is not enabled.
 */
async function compressImageForFirestore(
  dataUrl: string,
  maxBytes = 680_000
): Promise<{ dataUrl: string; width: number; height: number }> {
  if (dataUrl.startsWith('https://') || dataUrl.length <= maxBytes) {
    return { dataUrl, width: 768, height: 1080 };
  }

  return await new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      let maxDim = 1024;
      let quality = 0.78;
      let bestUrl = dataUrl;
      let outW = img.naturalWidth || 768;
      let outH = img.naturalHeight || 1080;

      for (let attempt = 0; attempt < 5; attempt++) {
        const scale = Math.min(1, maxDim / Math.max(outW, outH));
        const w = Math.max(64, Math.round((img.naturalWidth || 768) * scale));
        const h = Math.max(64, Math.round((img.naturalHeight || 1080) * scale));
        const canvas = document.createElement('canvas');
        canvas.width = w;
        canvas.height = h;
        const ctx = canvas.getContext('2d');
        if (!ctx) break;
        ctx.drawImage(img, 0, 0, w, h);
        const candidate = canvas.toDataURL('image/webp', quality);
        bestUrl = candidate;
        outW = w;
        outH = h;
        if (candidate.length <= maxBytes) break;
        maxDim = Math.round(maxDim * 0.82);
        quality = Math.max(0.5, quality - 0.1);
      }
      resolve({ dataUrl: bestUrl, width: outW, height: outH });
    };
    img.onerror = () => resolve({ dataUrl, width: 768, height: 1080 });
    img.src = dataUrl;
  });
}

/**
 * Fetches ALL pre-colored pages for a single chapter in ONE Firestore query (quota-efficient).
 * Works for both guests and signed-in users so AI is NEVER re-run on already colored pages.
 */
export async function fetchColoredPagesForChapter(
  chapterId: string
): Promise<Map<string, CachedColoredPage>> {
  const result = new Map<string, CachedColoredPage>();
  const safeChapterId = sanitizeFirestoreId(chapterId);

  try {
    const q = query(
      collection(db, COLORED_PAGES_COLLECTION),
      where('chapterId', '==', safeChapterId),
      limit(120)
    );
    const snap = await getDocs(q);
    snap.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const coloredUrl = typeof data.coloredUrl === 'string' ? data.coloredUrl : '';
      const pageKey = typeof data.pageKey === 'string' ? data.pageKey : d.id;
      if (!coloredUrl) return;
      result.set(pageKey, {
        pageKey,
        mangaId: String(data.mangaId || ''),
        chapterId: String(data.chapterId || safeChapterId),
        pageIndex: Number(data.pageIndex) || 0,
        originalUrl: String(data.originalUrl || ''),
        coloredUrl,
        coloredBy:
          data.coloredBy === 'binitdox' || data.coloredBy === 'local'
            ? data.coloredBy
            : 'cloud-ai',
        width: Number(data.width) || 768,
        height: Number(data.height) || 1080,
        processingMs: Number(data.processingMs) || 0,
      });
    });
  } catch (error) {
    // Log structured error context without breaking offline reading
    try {
      handleFirestoreError(error, OperationType.LIST, COLORED_PAGES_COLLECTION);
    } catch {
      // Gracefully fall back to IndexedDB/Supabase when offline or rules pending
    }
  }
  return result;
}

/**
 * Fetches a single pre-colored page from Firestore by deterministic page ID.
 * Called right before AI colorization as the final guard against re-coloring.
 */
export async function fetchColoredPageFromDb(
  pageId: string
): Promise<CachedColoredPage | null> {
  const pageKey = sanitizeFirestoreId(pageId);
  try {
    const snap = await getDoc(doc(db, COLORED_PAGES_COLLECTION, pageKey));
    if (!snap.exists()) return null;
    const data = snap.data() as Record<string, unknown>;
    if (typeof data.coloredUrl !== 'string' || !data.coloredUrl) return null;
    return {
      pageKey,
      mangaId: String(data.mangaId || ''),
      chapterId: String(data.chapterId || ''),
      pageIndex: Number(data.pageIndex) || 0,
      originalUrl: String(data.originalUrl || ''),
      coloredUrl: data.coloredUrl,
      coloredBy:
        data.coloredBy === 'binitdox' || data.coloredBy === 'local'
          ? data.coloredBy
          : 'cloud-ai',
      width: Number(data.width) || 768,
      height: Number(data.height) || 1080,
      processingMs: Number(data.processingMs) || 0,
    };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.GET, `${COLORED_PAGES_COLLECTION}/${pageKey}`);
    } catch {
      return null;
    }
  }
  return null;
}

/**
 * Saves an AI-colorized manga page to Firebase (Storage primary -> compact WebP Firestore fallback)
 * so EVERY user can load it from the database without running AI again.
 */
export async function saveColoredPageToDb(params: {
  manga: MangaSeries;
  chapterId: string;
  pageId: string;
  pageIndex: number;
  originalUrl: string;
  coloredDataUrl: string;
  coloredBy: ColorEngineMode;
  width: number;
  height: number;
  processingMs: number;
}): Promise<{ saved: boolean; storedUrl: string; reason?: 'unauthenticated' | 'error' }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { saved: false, storedUrl: params.coloredDataUrl, reason: 'unauthenticated' };
  }

  const pageKey = sanitizeFirestoreId(params.pageId);
  const safeMangaId = sanitizeFirestoreId(params.manga.id);
  const safeChapterId = sanitizeFirestoreId(params.chapterId);

  let storedUrl = params.coloredDataUrl;
  let finalW = Math.max(1, Math.min(8192, Math.round(params.width || 768)));
  let finalH = Math.max(1, Math.min(8192, Math.round(params.height || 1080)));

  // 1. Prefer Firebase Storage for full-resolution CDN URLs (no 1MB limit!)
  if (params.coloredDataUrl.startsWith('data:image/')) {
    try {
      const blob = dataUrlToBlob(params.coloredDataUrl);
      const ext = blob.type.includes('png') ? 'png' : blob.type.includes('jpeg') ? 'jpg' : 'webp';
      const storageRef = ref(storage, `colored_pages/${safeMangaId}/${safeChapterId}/${pageKey}.${ext}`);
      await uploadBytes(storageRef, blob, {
        contentType: blob.type,
        cacheControl: 'public,max-age=31536000',
      });
      storedUrl = await getDownloadURL(storageRef);
    } catch {
      // Storage bucket not enabled or denied -> compact WebP fallback for Firestore doc
      const compressed = await compressImageForFirestore(params.coloredDataUrl, 680_000);
      storedUrl = compressed.dataUrl;
      finalW = Math.max(1, Math.min(8192, Math.round(compressed.width)));
      finalH = Math.max(1, Math.min(8192, Math.round(compressed.height)));
    }
  }

  if (storedUrl.length > 850_000) {
    return { saved: false, storedUrl: params.coloredDataUrl, reason: 'error' };
  }

  const safeOrigUrl = (params.originalUrl.startsWith('data:')
    ? `local:${pageKey}`
    : params.originalUrl
  ).slice(0, 1000);

  // 2. Persist shared colored_pages document
  try {
    const pageRef = doc(db, COLORED_PAGES_COLLECTION, pageKey);
    const existingSnap = await getDoc(pageRef);
    if (!existingSnap.exists()) {
      await setDoc(pageRef, {
        pageKey,
        mangaId: safeMangaId,
        chapterId: safeChapterId,
        pageIndex: Math.max(0, Math.min(10000, Math.round(params.pageIndex))),
        originalUrl: safeOrigUrl,
        coloredUrl: storedUrl,
        coloredBy: params.coloredBy,
        width: finalW,
        height: finalH,
        processingMs: Math.max(0, Math.min(600000, Math.round(params.processingMs || 0))),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    } else {
      // Already saved by someone — preserve original DB entry without unnecessary write
      const existingData = existingSnap.data() as Record<string, unknown>;
      if (typeof existingData.coloredUrl === 'string' && existingData.coloredUrl) {
        return { saved: true, storedUrl: existingData.coloredUrl };
      }
    }

    // 3. Upsert shared manga metadata once if missing
    const mangaRef = doc(db, SHARED_MANGAS_COLLECTION, safeMangaId);
    const mangaSnap = await getDoc(mangaRef);
    if (!mangaSnap.exists()) {
      const safeCover = (params.manga.coverUrl.startsWith('data:')
        ? ''
        : params.manga.coverUrl
      ).slice(0, 1000);
      await setDoc(mangaRef, {
        mangaId: safeMangaId,
        title: (params.manga.title || 'Без названия').slice(0, 240),
        author: (params.manga.author || 'Неизвестный автор').slice(0, 160),
        genre: (params.manga.genre || 'Манга').slice(0, 200),
        coverUrl: safeCover,
        ...(params.manga.remoteMangaDexId
          ? { remoteMangaDexId: params.manga.remoteMangaDexId.slice(0, 128) }
          : {}),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    return { saved: true, storedUrl };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, `${COLORED_PAGES_COLLECTION}/${pageKey}`);
    } catch {
      return { saved: false, storedUrl: params.coloredDataUrl, reason: 'error' };
    }
  }
  return { saved: false, storedUrl: params.coloredDataUrl, reason: 'error' };
}

const SHARED_CHAPTERS_COLLECTION = 'shared_chapters';
const SHARED_PAGES_COLLECTION = 'shared_pages';

/**
 * Uploads an image Data URL to Firebase Storage first, falling back to compact WebP under maxBytes.
 */
async function uploadOrCompactImage(
  storagePath: string,
  dataUrl: string,
  maxBytes: number
): Promise<string> {
  if (!dataUrl.startsWith('data:image/')) {
    return dataUrl.slice(0, maxBytes);
  }
  try {
    const blob = dataUrlToBlob(dataUrl);
    const storageRef = ref(storage, storagePath);
    await uploadBytes(storageRef, blob, {
      contentType: blob.type,
      cacheControl: 'public,max-age=31536000',
    });
    return await getDownloadURL(storageRef);
  } catch {
    const compressed = await compressImageForFirestore(dataUrl, maxBytes);
    return compressed.dataUrl;
  }
}

/**
 * Saves a manually added manga (ZIP/CBZ upload) along with its chapter metadata and original pages
 * into Firebase Firestore/Storage so everyone sees it in the catalog and reads it without re-uploading.
 */
export async function saveUploadedMangaToDb(
  manga: MangaSeries,
  chapter: MangaSeries['chapters'][number],
  onProgress?: (done: number, total: number) => void
): Promise<{ saved: boolean; uploadedPages: number; reason?: 'unauthenticated' | 'error' }> {
  const user = auth.currentUser;
  if (!user || !user.emailVerified) {
    return { saved: false, uploadedPages: 0, reason: 'unauthenticated' };
  }

  const safeMangaId = sanitizeFirestoreId(manga.id);
  const safeChapterId = sanitizeFirestoreId(chapter.id);

  try {
    // 1. Upsert shared_mangas doc (with compact thumbnail or Storage URL)
    const mangaRef = doc(db, SHARED_MANGAS_COLLECTION, safeMangaId);
    const mangaSnap = await getDoc(mangaRef);
    if (!mangaSnap.exists()) {
      const coverUrl = manga.coverUrl
        ? await uploadOrCompactImage(
            `shared_covers/${safeMangaId}.webp`,
            manga.coverUrl,
            120_000
          )
        : '';
      await setDoc(mangaRef, {
        mangaId: safeMangaId,
        title: (manga.title || 'Без названия').slice(0, 240),
        author: (manga.author || 'Неизвестный автор').slice(0, 160),
        genre: (manga.genre || 'Манга').slice(0, 200),
        coverUrl: coverUrl.length <= 150_000 ? coverUrl : '',
        description: (manga.description || '').slice(0, 600),
        isManual: true,
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // 2. Save shared_chapters metadata
    const chRef = doc(db, SHARED_CHAPTERS_COLLECTION, safeChapterId);
    const chSnap = await getDoc(chRef);
    if (!chSnap.exists()) {
      await setDoc(chRef, {
        chapterId: safeChapterId,
        mangaId: safeMangaId,
        number: Math.max(0, Math.min(10000, Number(chapter.number) || 1)),
        title: (chapter.title || '1-bob').slice(0, 200),
        pageCount: Math.max(1, Math.min(500, chapter.pages.length)),
        createdBy: user.uid,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp(),
      });
    }

    // 3. Save original uploaded pages in small batches
    let uploadedPages = 0;
    const total = chapter.pages.length;
    for (let i = 0; i < total; i++) {
      const page = chapter.pages[i];
      const pageKey = sanitizeFirestoreId(page.id);
      const pRef = doc(db, SHARED_PAGES_COLLECTION, pageKey);
      const pSnap = await getDoc(pRef);
      if (!pSnap.exists()) {
        const storedOriginalUrl = await uploadOrCompactImage(
          `shared_pages/${safeMangaId}/${safeChapterId}/${pageKey}.webp`,
          page.originalUrl,
          680_000
        );
        if (storedOriginalUrl.length <= 850_000) {
          await setDoc(pRef, {
            pageKey,
            mangaId: safeMangaId,
            chapterId: safeChapterId,
            pageIndex: Math.max(0, Math.min(10000, Math.round(page.index))),
            name: (page.name || `page-${i + 1}`).slice(0, 200),
            originalUrl: storedOriginalUrl,
            createdBy: user.uid,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
          uploadedPages++;
        }
      } else {
        uploadedPages++;
      }
      onProgress?.(i + 1, total);
    }

    return { saved: true, uploadedPages };
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.WRITE, `${SHARED_MANGAS_COLLECTION}/${safeMangaId}`);
    } catch {
      return { saved: false, uploadedPages: 0, reason: 'error' };
    }
  }
  return { saved: false, uploadedPages: 0, reason: 'error' };
}

/**
 * Loads manually uploaded shared mangas (isManual == true) and their chapter shells from Firestore.
 */
export async function fetchManualMangasFromDb(): Promise<MangaSeries[]> {
  try {
    const q = query(
      collection(db, SHARED_MANGAS_COLLECTION),
      where('isManual', '==', true),
      limit(100)
    );
    const snap = await getDocs(q);
    if (snap.empty) return [];

    const now = Date.now();
    const results: MangaSeries[] = [];

    for (const d of snap.docs) {
      const data = d.data() as Record<string, unknown>;
      const mangaId = String(data.mangaId || d.id);
      const chSnap = await getDocs(
        query(
          collection(db, SHARED_CHAPTERS_COLLECTION),
          where('mangaId', '==', sanitizeFirestoreId(mangaId)),
          limit(100)
        )
      );
      const chapters: MangaSeries['chapters'] = [];
      chSnap.forEach((cd) => {
        const cdata = cd.data() as Record<string, unknown>;
        chapters.push({
          id: String(cdata.chapterId || cd.id),
          number: Number(cdata.number) || 1,
          title: String(cdata.title || '1-bob'),
          pages: [],
          createdAt: now,
          lastReadPageIndex: 0,
        });
      });
      chapters.sort((a, b) => a.number - b.number);

      results.push({
        id: mangaId,
        title: String(data.title || 'Manga'),
        author: String(data.author || "Noma'lum muallif"),
        genre: String(data.genre || 'Манга'),
        description: String(data.description || 'Foydalanuvchi tomonidan yuklangan manga.'),
        coverUrl: String(data.coverUrl || ''),
        params: {
          ...DEFAULT_MANGANINJA_PARAMS,
          isLineart: true,
        },
        chapters,
        createdAt: now,
        updatedAt: now,
      });
    }

    return results;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, SHARED_MANGAS_COLLECTION);
    } catch {
      return [];
    }
  }
  return [];
}

/**
 * Loads original uploaded pages for a shared manual chapter AND merges any pre-colored pages from Firestore.
 */
export async function fetchSharedChapterPages(
  chapterId: string
): Promise<MangaSeries['chapters'][number]['pages']> {
  const safeChapterId = sanitizeFirestoreId(chapterId);
  try {
    const [origSnap, coloredMap] = await Promise.all([
      getDocs(
        query(
          collection(db, SHARED_PAGES_COLLECTION),
          where('chapterId', '==', safeChapterId),
          limit(200)
        )
      ),
      fetchColoredPagesForChapter(safeChapterId),
    ]);

    const pages: MangaSeries['chapters'][number]['pages'] = [];
    origSnap.forEach((d) => {
      const data = d.data() as Record<string, unknown>;
      const pageKey = String(data.pageKey || d.id);
      const originalUrl = String(data.originalUrl || '');
      if (!originalUrl) return;
      const cached = coloredMap.get(pageKey);
      pages.push({
        id: pageKey,
        index: Number(data.pageIndex) || 0,
        name: String(data.name || `page-${pages.length + 1}`),
        originalUrl,
        coloredUrl: cached?.coloredUrl,
        coloredBy: cached?.coloredBy,
        fromDatabase: Boolean(cached?.coloredUrl),
        status: cached?.coloredUrl ? 'done' : 'pending',
        width: cached?.width,
        height: cached?.height,
        processingMs: cached?.processingMs,
      });
    });

    pages.sort((a, b) => a.index - b.index);
    return pages;
  } catch (error) {
    try {
      handleFirestoreError(error, OperationType.LIST, SHARED_PAGES_COLLECTION);
    } catch {
      return [];
    }
  }
  return [];
}
