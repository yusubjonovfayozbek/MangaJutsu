import { createClient, SupabaseClient } from '@supabase/supabase-js';
import type { MangaSeries } from '../types/manga';

let customClient: SupabaseClient | null = null;

export function getSupabaseClient(
  overrideUrl?: string,
  overrideKey?: string
): SupabaseClient | null {
  const url = overrideUrl || (import.meta.env.VITE_SUPABASE_URL as string | undefined);
  const key = overrideKey || (import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined);

  if (!url || !key) return null;

  if (customClient && !overrideUrl && !overrideKey) {
    return customClient;
  }

  const client = createClient(url, key, {
    auth: { persistSession: false },
  });

  if (!overrideUrl && !overrideKey) {
    customClient = client;
  }
  return client;
}

/**
 * Syncs a manga series and its colored pages to Supabase tables ('mangas', 'chapters', 'pages').
 * Gracefully handles missing Supabase configuration without disrupting local IndexedDB.
 */
export async function syncMangaToSupabase(
  manga: MangaSeries,
  supabaseUrl?: string,
  supabaseKey?: string
): Promise<boolean> {
  const client = getSupabaseClient(supabaseUrl, supabaseKey);
  if (!client) return false;

  try {
    // 1. Upsert Manga Series
    const { error: mangaErr } = await client.from('mangas').upsert({
      id: manga.id,
      title: manga.title,
      author: manga.author,
      genre: manga.genre,
      description: manga.description,
      cover_url: manga.coverUrl,
      reference_url: manga.referenceUrl || null,
      params: manga.params,
      updated_at: manga.updatedAt,
    });
    if (mangaErr) {
      console.warn('Supabase manga sync error:', mangaErr.message);
      return false;
    }

    // 2. Upsert Chapters & Pages
    for (const chapter of manga.chapters) {
      const { error: chErr } = await client.from('chapters').upsert({
        id: chapter.id,
        manga_id: manga.id,
        number: chapter.number,
        title: chapter.title,
        created_at: chapter.createdAt,
        last_read_page_index: chapter.lastReadPageIndex,
      });
      if (chErr) continue;

      for (const page of chapter.pages) {
        // Only sync pages that have coloredUrl or error/status
        const { error: pErr } = await client.from('pages').upsert({
          id: page.id,
          chapter_id: chapter.id,
          manga_id: manga.id,
          page_index: page.index,
          name: page.name,
          original_url: page.originalUrl,
          colored_url: page.coloredUrl || null,
          status: page.status,
          colored_by: page.coloredBy || null,
          processing_ms: page.processingMs || null,
          colored_at: page.coloredAt || null,
        });
        if (pErr) {
          // If table schema does not exist yet or size is large, log warning but keep working locally
          console.warn('Supabase page sync notice:', pErr.message);
        }
      }
    }
    return true;
  } catch (err) {
    console.warn('Supabase sync exception:', err);
    return false;
  }
}

/**
 * Loads shared mangas and pre-colored pages from Supabase.
 */
export async function loadMangasFromSupabase(
  supabaseUrl?: string,
  supabaseKey?: string
): Promise<MangaSeries[]> {
  const client = getSupabaseClient(supabaseUrl, supabaseKey);
  if (!client) return [];

  try {
    const { data: mangaRows, error: mErr } = await client
      .from('mangas')
      .select('*')
      .order('updated_at', { ascending: false });

    if (mErr || !mangaRows) return [];

    const result: MangaSeries[] = [];

    for (const m of mangaRows) {
      const { data: chRows } = await client
        .from('chapters')
        .select('*')
        .eq('manga_id', m.id)
        .order('number', { ascending: true });

      const chapters = [];
      for (const ch of chRows || []) {
        const { data: pRows } = await client
          .from('pages')
          .select('*')
          .eq('chapter_id', ch.id)
          .order('page_index', { ascending: true });

        const pages = (pRows || []).map((p) => ({
          id: p.id,
          index: p.page_index,
          name: p.name,
          originalUrl: p.original_url,
          coloredUrl: p.colored_url || undefined,
          status: p.colored_url ? ('done' as const) : p.status || 'pending',
          coloredBy: p.colored_by || undefined,
          processingMs: p.processing_ms || undefined,
          coloredAt: p.colored_at || undefined,
        }));

        chapters.push({
          id: ch.id,
          number: ch.number,
          title: ch.title,
          pages,
          createdAt: ch.created_at,
          lastReadPageIndex: ch.last_read_page_index || 0,
        });
      }

      result.push({
        id: m.id,
        title: m.title,
        author: m.author,
        genre: m.genre,
        description: m.description,
        coverUrl: m.cover_url,
        referenceUrl: m.reference_url || undefined,
        params: m.params,
        chapters,
        createdAt: m.updated_at,
        updatedAt: m.updated_at,
      });
    }

    return result;
  } catch (err) {
    console.warn('Supabase load exception:', err);
    return [];
  }
}
