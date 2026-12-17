import { supabaseAdmin } from '@/lib/supabase/server';
import { unstable_cache } from 'next/cache';
import { mapProkerList } from '@/lib/proker';
import { resolveStorageUrl, dedupeByMedia } from '@/lib/mediaUrls';

async function safeRows<T>(
  cacheKey: string,
  load: () => PromiseLike<{ data: T[] | null; error: unknown }>
): Promise<T[]> {
  const read = unstable_cache(async () => {
    try {
      const { data, error } = await load();
      if (error) throw error;
      // A successful empty result is distinct from a failed database request.
      return (data || []) as T[];
    } catch (error) {
      console.error(`[PublicData] ${cacheKey} query failed`, error);
      throw new Error(`Database query failed for ${cacheKey}`, { cause: error });
    }
  }, ['public-data-v1', cacheKey], { revalidate: 60, tags: ['public-data'] });

  return read();
}

export async function getPublicGallery() {
  const rows = await safeRows<any>('gallery:list', () =>
    supabaseAdmin
      .from('gallery')
      .select('*')
      .order('created_at', { ascending: false })
      .limit(100)
  );
  return dedupeByMedia(
    rows.map((item, i) => {
      const folder = item.category || item.folder || 'general';
      let id = item.id;
      if (id === null || id === undefined || id === '') {
        id = `gal-${i}-${item.image_url || item.video_url || item.url || item.title || 'item'}`;
      }
      const fixedImage = resolveStorageUrl(item.image_url, folder);
      const fixedVideo = resolveStorageUrl(item.video_url, folder);
      const fixedUrl = resolveStorageUrl(item.url, folder);
      const fixedThumb = resolveStorageUrl(item.thumbnail_url, folder);
      return {
        ...item,
        id,
        image_url: fixedImage || fixedVideo || fixedUrl,
        video_url: fixedVideo,
        url: fixedUrl,
        thumbnail_url: fixedThumb || null,
      };
    })
  );
}

export async function getPublicGalleryItem(id: string) {
  if (!id || !/^\d+$/.test(id)) return null;
  const rows = await safeRows<any>(`gallery:item:${id}`, () =>
    supabaseAdmin
      .from('gallery')
      .select('*')
      .eq('id', Number(id))
      .limit(1)
  );
  const item = rows[0];
  if (!item) return null;
  const folder = item.category || item.folder || 'general';
  const fixedImage = resolveStorageUrl(item.image_url, folder);
  const fixedVideo = resolveStorageUrl(item.video_url, folder);
  const fixedUrl = resolveStorageUrl(item.url, folder);
  const fixedThumb = resolveStorageUrl(item.thumbnail_url, folder);
  return {
    ...item,
    image_url: fixedImage || fixedVideo || fixedUrl,
    video_url: fixedVideo,
    url: fixedUrl,
    thumbnail_url: fixedThumb || null,
  };
}

export async function getPublicPosts(limit = 24, featuredOnly = false) {
  const rows = await safeRows<any>(`posts:${limit}:${featuredOnly ? 'featured' : 'all'}`, () => {
    let query = supabaseAdmin
      .from('posts')
      .select('*, author:users!author_id ( id, name, photo_url )')
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .limit(Math.min(limit, 50));
    if (featuredOnly) query = query.eq('is_featured', true);
    return query;
  });

  return rows.map((post) => {
    const next = { ...post };
    next.featured_image = resolveStorageUrl(post.featured_image, 'posts');
    if (post.author) {
      next.author = {
        ...post.author,
        photo_url: resolveStorageUrl(post.author.photo_url, 'profiles'),
      };
    }
    return next;
  });
}

export async function getPublicSekbid() {
  return safeRows<any>('sekbid:list', () =>
    supabaseAdmin.from('sekbid').select('*').order('id', { ascending: true })
  );
}

export async function getPublicMembers() {
  return safeRows<any>('members:active', () =>
    supabaseAdmin
      .from('members')
      .select('*, sekbid:sekbid_id(id, name, color, icon)')
      .eq('is_active', true)
      .order('display_order', { ascending: true })
  );
}

export async function getPublicProker() {
  const rows = await safeRows<any>('program_kerja:list', () =>
    supabaseAdmin
      .from('program_kerja')
      .select(
        `*, sekbid:sekbid_id ( id, name, description, color, icon )`
      )
      .order('created_at', { ascending: false })
  );
  return mapProkerList(rows);
}


export async function getPublicEvents(limit = 50) {
  const rows = await safeRows<any>(`events:${limit}`, () =>
    supabaseAdmin
      .from('events')
      .select('*')
      .order('event_date', { ascending: false })
      .limit(limit)
  );
  return rows.map((event) => ({
    ...event,
    image_url: resolveStorageUrl(event.image_url, 'events'),
  }));
}

export async function getPublicAnnouncements(limit = 20) {
  return safeRows<any>(`announcements:${limit}`, () =>
    supabaseAdmin
      .from('announcements')
      .select('*')
      .eq('published', true)
      .or(`expires_at.is.null,expires_at.gte.${new Date().toISOString()}`)
      .order('created_at', { ascending: false })
      .limit(limit)
  );
}

export async function getPublicPolls(limit = 30) {
  const rows = await safeRows<any>(`polls:${limit}`, () =>
    supabaseAdmin
      .from('polls')
      .select('*, poll_options(*)')
      .order('created_at', { ascending: false })
      .limit(limit)
  );
  const now = Date.now();
  return rows.filter((poll) => !poll.expires_at || new Date(poll.expires_at).getTime() > now);
}

/** All published page_content keys as a flat map (one server query). */
export async function getPublicPageContent(keys?: string[]): Promise<Record<string, string>> {
  const rows = await safeRows<any>('page_content:published', () =>
    supabaseAdmin
      .from('page_content')
      .select('page_key, content')
      .eq('published', true)
  );
  const map: Record<string, string> = {};
  for (const row of rows) {
    if (row.page_key && row.content) map[row.page_key] = row.content;
  }
  if (!keys) return map;
  const out: Record<string, string> = {};
  for (const key of keys) {
    if (map[key]) out[key] = map[key];
  }
  return out;
}
