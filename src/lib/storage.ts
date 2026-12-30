import type { AppSettings, MangaSeries } from '../types/manga';
import { DEFAULT_APP_SETTINGS } from '../types/manga';

const DB_NAME = 'manganinja_studio_db';
const DB_VERSION = 1;
const STORE_MANGAS = 'mangas';
const STORE_META = 'meta';

function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, DB_VERSION);
    request.onupgradeneeded = () => {
      const db = request.result;
      if (!db.objectStoreNames.contains(STORE_MANGAS)) {
        db.createObjectStore(STORE_MANGAS, { keyPath: 'id' });
      }
      if (!db.objectStoreNames.contains(STORE_META)) {
        db.createObjectStore(STORE_META, { keyPath: 'key' });
      }
    };
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

export async function loadAllMangas(): Promise<MangaSeries[]> {
  try {
    const db = await openDB();
    return await new Promise((resolve, reject) => {
      const tx = db.transaction(STORE_MANGAS, 'readonly');
      const store = tx.objectStore(STORE_MANGAS);
      const req = store.getAll();
      req.onsuccess = () => {
        const list = (req.result as MangaSeries[]) || [];
        list.sort((a, b) => b.updatedAt - a.updatedAt);
        resolve(list);
      };
      req.onerror = () => reject(req.error);
    });
  } catch {
    return [];
  }
}

export async function saveManga(manga: MangaSeries): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MANGAS, 'readwrite');
    tx.objectStore(STORE_MANGAS).put(manga);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function saveMangasBatch(mangas: MangaSeries[]): Promise<void> {
  if (mangas.length === 0) return;
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MANGAS, 'readwrite');
    const store = tx.objectStore(STORE_MANGAS);
    for (const manga of mangas) {
      store.put(manga);
    }
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function deleteMangaFromDB(mangaId: string): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_MANGAS, 'readwrite');
    tx.objectStore(STORE_MANGAS).delete(mangaId);
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function loadSettings(): Promise<AppSettings> {
  try {
    const db = await openDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('settings');
      req.onsuccess = () => {
        const stored = req.result?.value as Partial<AppSettings> | undefined;
        if (!stored) {
          resolve(DEFAULT_APP_SETTINGS);
          return;
        }
        const merged: AppSettings = {
          ...DEFAULT_APP_SETTINGS,
          ...stored,
          binitdoxServerUrl: stored.binitdoxServerUrl || stored.remoteServerUrl || '',
        };
        if ((stored.settingsVersion ?? 1) < 2) {
          const legacyMode = stored.engineMode as string | undefined;
          merged.engineMode =
            legacyMode === 'remote' && merged.binitdoxServerUrl
              ? 'binitdox'
              : 'cloud-ai';
          merged.cloudAiResolution = stored.cloudAiResolution ?? '768';
          merged.fjSuperResolution = Boolean(stored.fjSuperResolution);
          merged.settingsVersion = 2;
        }
        resolve(merged);
      };
      req.onerror = () => resolve(DEFAULT_APP_SETTINGS);
    });
  } catch {
    return DEFAULT_APP_SETTINGS;
  }
}

export async function saveSettings(settings: AppSettings): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put({ key: 'settings', value: settings });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}

export async function isSeeded(): Promise<boolean> {
  try {
    const db = await openDB();
    return await new Promise((resolve) => {
      const tx = db.transaction(STORE_META, 'readonly');
      const req = tx.objectStore(STORE_META).get('seeded_v1');
      req.onsuccess = () => resolve(Boolean(req.result?.value));
      req.onerror = () => resolve(false);
    });
  } catch {
    return false;
  }
}

export async function markSeeded(): Promise<void> {
  const db = await openDB();
  await new Promise<void>((resolve, reject) => {
    const tx = db.transaction(STORE_META, 'readwrite');
    tx.objectStore(STORE_META).put({ key: 'seeded_v1', value: true });
    tx.oncomplete = () => resolve();
    tx.onerror = () => reject(tx.error);
  });
}
