import { NextResponse } from 'next/server';

type PlatformCounts = {
  instagram: number | null;
  youtube: number | null;
  tiktok: number | null;
  spotify: number | null;
};

const asCount = (value: unknown): number | null => {
  const parsed = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(parsed) && parsed >= 0 ? parsed : null;
};

async function readInstagramCount(): Promise<number | null> {
  const token = process.env.INSTAGRAM_ACCESS_TOKEN || process.env.NEXT_PUBLIC_INSTAGRAM_ACCESS_TOKEN;
  const userId = process.env.INSTAGRAM_USER_ID || process.env.NEXT_PUBLIC_INSTAGRAM_USER_ID;
  if (!token || !userId) return null;

  const url = new URL(`https://graph.instagram.com/${encodeURIComponent(userId)}`);
  url.searchParams.set('fields', 'followers_count');
  url.searchParams.set('access_token', token);
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`Instagram API returned ${response.status}`);
  const data = await response.json();
  return asCount(data.followers_count);
}

async function readYouTubeCount(): Promise<number | null> {
  const apiKey = process.env.YOUTUBE_API_KEY || process.env.NEXT_PUBLIC_YOUTUBE_API_KEY;
  const channelId = process.env.YOUTUBE_CHANNEL_ID || process.env.NEXT_PUBLIC_YOUTUBE_CHANNEL_ID;
  if (!apiKey || !channelId) return null;

  const url = new URL('https://www.googleapis.com/youtube/v3/channels');
  url.searchParams.set('part', 'statistics');
  url.searchParams.set('id', channelId);
  url.searchParams.set('key', apiKey);
  const response = await fetch(url, { cache: 'no-store', signal: AbortSignal.timeout(8000) });
  if (!response.ok) throw new Error(`YouTube API returned ${response.status}`);
  const data = await response.json();
  return asCount(data.items?.[0]?.statistics?.subscriberCount);
}

async function readTikTokCount(): Promise<number | null> {
  const token = process.env.TIKTOK_ACCESS_TOKEN;
  if (!token) return null;
  const response = await fetch('https://open.tiktokapis.com/v2/user/info/?fields=follower_count', {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`TikTok API returned ${response.status}`);
  const data = await response.json();
  return asCount(data.data?.user?.follower_count);
}

async function readSpotifyCount(): Promise<number | null> {
  const clientId = process.env.SPOTIFY_CLIENT_ID;
  const clientSecret = process.env.SPOTIFY_CLIENT_SECRET;
  const artistId = process.env.SPOTIFY_ARTIST_ID;
  if (!clientId || !clientSecret || !artistId) return null;

  const credentials = Buffer.from(`${clientId}:${clientSecret}`).toString('base64');
  const tokenResponse = await fetch('https://accounts.spotify.com/api/token', {
    method: 'POST',
    headers: {
      Authorization: `Basic ${credentials}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: 'grant_type=client_credentials',
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!tokenResponse.ok) throw new Error(`Spotify auth returned ${tokenResponse.status}`);
  const token = (await tokenResponse.json()).access_token;
  if (!token) return null;

  const response = await fetch(`https://api.spotify.com/v1/artists/${encodeURIComponent(artistId)}`, {
    headers: { Authorization: `Bearer ${token}` },
    cache: 'no-store',
    signal: AbortSignal.timeout(8000),
  });
  if (!response.ok) throw new Error(`Spotify API returned ${response.status}`);
  const data = await response.json();
  return asCount(data.followers?.total);
}

export const dynamic = 'force-dynamic';

export async function GET() {
  const tasks = await Promise.allSettled([
    readInstagramCount(),
    readYouTubeCount(),
    readTikTokCount(),
    readSpotifyCount(),
  ]);
  const platforms: (keyof PlatformCounts)[] = ['instagram', 'youtube', 'tiktok', 'spotify'];
  const followers = {} as PlatformCounts;

  tasks.forEach((result, index) => {
    const platform = platforms[index];
    if (result.status === 'fulfilled') followers[platform] = result.value;
    else {
      followers[platform] = null;
      console.warn(`[social-media/stats] ${platform} sync failed:`, result.reason);
    }
  });

  return NextResponse.json({ followers, updatedAt: new Date().toISOString() }, {
    headers: { 'Cache-Control': 'no-store, max-age=0' },
  });
}
