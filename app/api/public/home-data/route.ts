import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import {
  getPublicAnnouncements,
  getPublicPolls,
  getPublicPosts,
} from '@/lib/publicData';

export const dynamic = 'force-dynamic';

const readHomeData = unstable_cache(async () => {
  const [posts, announcements, polls] = await Promise.all([
    getPublicPosts(3),
    getPublicAnnouncements(5),
    getPublicPolls(30),
  ]);
  return { posts, announcements, polls };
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
