import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { getSupabasePublicServer } from '@/lib/supabase/public-server';
import { resolveStorageUrl } from '@/lib/mediaUrls';

export const dynamic = 'force-dynamic';

const readHomeData = unstable_cache(async () => {
  const supabase = getSupabasePublicServer();
  const now = new Date().toISOString();
  const [posts, announcements, polls] = await Promise.all([
    supabase
      .from('posts')
      .select('*')
      .eq('status', 'published')
      .order('published_at', { ascending: false })
      .limit(3),
    supabase
      .from('announcements')
      .select('*')
      .eq('published', true)
      .or(`expires_at.is.null,expires_at.gte.${now}`)
      .order('created_at', { ascending: false })
      .limit(5),
    supabase
      .from('polls')
      .select('*, poll_options(*)')
      .order('created_at', { ascending: false })
      .limit(30),
  ]);

  for (const result of [posts, announcements, polls]) {
    if (result.error) throw result.error;
  }

  return {
    posts: (posts.data || []).map((post) => ({
      ...post,
      featured_image: resolveStorageUrl(post.featured_image, 'posts'),
      // Public RLS intentionally does not expose the private users table.
      author: null,
      sekbid: null,
    })),
    announcements: announcements.data || [],
    polls: (polls.data || []).filter((poll) => !poll.expires_at || new Date(poll.expires_at).getTime() > Date.now()),
  };
}, ['public-home-data-v1'], { revalidate: 60, tags: ['public-data'] });

export async function GET() {
  try {
    const data = await readHomeData();
    return NextResponse.json(data, {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
    });
  } catch (error) {
    console.error('[PublicHomeData] Database read failed', error);
    return NextResponse.json({ error: 'Data beranda belum dapat disinkronkan' }, {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
