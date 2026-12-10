
import { MetadataRoute } from 'next';
import { supabaseAdmin as supabase } from '@/lib/supabase/server';

const SITE_URL = (
  process.env.NEXT_PUBLIC_SITE_URL || 'https://osissmkfi.bilanium.site'
).replace(/\/+$/, '');

export const dynamic = 'force-dynamic';

async function getEvents() {
  try {
    const { data, error } = await supabase
      .from('events')
      .select('id, updated_at')
      .order('created_at', { ascending: false })
      .limit(500);

    if (error) {
      console.error('[Sitemap] Gagal mengambil events:', error.message);
      return [];
    }

    return data || [];
  } catch (error) {
    console.error('[Sitemap] Events mengalami error:', error);
    return [];
  }
}

async function getPosts() {
  try {
    const { data, error } = await supabase
      .from('posts')
      .select('slug, updated_at')
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .limit(500);

    if (error) {
      console.error('[Sitemap] Gagal mengambil posts:', error.message);
      return [];
    }

    return data || [];
  } catch (error) {
    console.error('[Sitemap] Posts mengalami error:', error);
    return [];
  }
}

export default async function sitemap(): Promise<MetadataRoute.Sitemap> {
  const currentDate = new Date();

  const staticPages: MetadataRoute.Sitemap = [
    {
      url: SITE_URL,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 1,
    },
    {
      url: `${SITE_URL}/about`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.9,
    },
    {
      url: `${SITE_URL}/sekbid`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/people`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/gallery`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/info`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 0.8,
    },
    {
      url: `${SITE_URL}/our-social-media`,
      lastModified: currentDate,
      changeFrequency: 'weekly',
      priority: 0.7,
    },
    {
      url: `${SITE_URL}/posts`,
      lastModified: currentDate,
      changeFrequency: 'daily',
      priority: 0.8,
    },
  ];

  // Ambil data secara bersamaan agar tidak menunggu secara berurutan.
  const [events, posts] = await Promise.all([
    getEvents(),
    getPosts(),
  ]);

  const eventPages: MetadataRoute.Sitemap = events.map((event) => ({
    url: `${SITE_URL}/info/event/${event.id}`,
    lastModified: event.updated_at
      ? new Date(event.updated_at)
      : currentDate,
    changeFrequency: 'weekly',
    priority: 0.7,
  }));

  const postPages: MetadataRoute.Sitemap = posts
    .filter((post) => Boolean(post.slug))
    .map((post) => ({
      url: `${SITE_URL}/posts/${post.slug}`,
      lastModified: post.updated_at
        ? new Date(post.updated_at)
        : currentDate,
      changeFrequency: 'weekly',
      priority: 0.7,
    }));

  return [...staticPages, ...eventPages, ...postPages];
}
