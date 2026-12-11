import { NextResponse } from 'next/server';
import { fetchInstagramPosts, fetchInstagramStats, formatInstagramPost } from '@/lib/api/instagram';

export const revalidate = 1800;

export async function GET() {
  const configured = Boolean(
    (process.env.INSTAGRAM_ACCESS_TOKEN || process.env.NEXT_PUBLIC_INSTAGRAM_ACCESS_TOKEN) &&
    (process.env.INSTAGRAM_USER_ID || process.env.NEXT_PUBLIC_INSTAGRAM_USER_ID)
  );
  if (!configured) {
    return NextResponse.json({ configured: false, posts: [], stats: { followers: 0, following: 0, posts: 0 } });
  }

  const [posts, stats] = await Promise.all([fetchInstagramPosts(12), fetchInstagramStats()]);
  return NextResponse.json({
    configured: true,
    posts: posts.map(formatInstagramPost),
    stats,
  }, { headers: { 'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600' } });
}
