// lib/hooks/useSocialMediaData.ts
'use client';

import { useState, useEffect } from 'react';
import { fetchYouTubeVideos, formatYouTubeVideo } from '../api/youtube';

// Type imports only - no sample data
import type { 
  InstagramPost,
  YouTubeVideo,
  SpotifyContent,
  TikTokVideo
} from '../socialMediaData';

export function useSocialMediaData() {
  // Initialize with empty arrays - NO sample/fallback data
  const [instagramPosts, setInstagramPosts] = useState<InstagramPost[]>([]);
  const [youtubeVideos, setYoutubeVideos] = useState<YouTubeVideo[]>([]);
  const [spotifyContent] = useState<SpotifyContent[]>([]); // Empty - no account yet
  const [tiktokVideos] = useState<TikTokVideo[]>([]); // Empty - no account yet
  const [instagramStats, setInstagramStats] = useState({ followers: 0, following: 0, posts: 0 });
  const [instagramConfigured, setInstagramConfigured] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const apisConfigured = Boolean(instagramConfigured ||
    (process.env.NEXT_PUBLIC_YOUTUBE_API_KEY && process.env.NEXT_PUBLIC_YOUTUBE_API_KEY !== 'your_youtube_api_key_here') ||
    (process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID && process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID !== 'your_spotify_client_id_here')
  );

  // Build a helpful list of missing or placeholder keys to show to the user
  const missingKeys: string[] = [];
  if (!instagramConfigured) missingKeys.push('INSTAGRAM_ACCESS_TOKEN and INSTAGRAM_USER_ID');
  if (!(process.env.NEXT_PUBLIC_YOUTUBE_API_KEY && process.env.NEXT_PUBLIC_YOUTUBE_API_KEY !== 'your_youtube_api_key_here')) {
    missingKeys.push('NEXT_PUBLIC_YOUTUBE_API_KEY');
  }
  // For spotify we require both client id and secret (server side ideally), but suggest adding client id/secret
  if (!(process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID && process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_ID !== 'your_spotify_client_id_here') ||
      !(process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_SECRET && process.env.NEXT_PUBLIC_SPOTIFY_CLIENT_SECRET !== 'your_spotify_client_secret_here')) {
    missingKeys.push('NEXT_PUBLIC_SPOTIFY_CLIENT_ID and NEXT_PUBLIC_SPOTIFY_CLIENT_SECRET');
  }

  useEffect(() => {
    async function fetchData() {
      try {
        setLoading(true);
        setError(null);

        const instagramResponse = await fetch('/api/social-media/instagram');
        if (instagramResponse.ok) {
          const instagramData = await instagramResponse.json();
          setInstagramConfigured(Boolean(instagramData.configured));
          if (Array.isArray(instagramData.posts)) setInstagramPosts(instagramData.posts);
          if (instagramData.stats) setInstagramStats(instagramData.stats);
        }

        // Fetch YouTube videos
        const youtubeApiKey = process.env.NEXT_PUBLIC_YOUTUBE_API_KEY;
        if (youtubeApiKey && youtubeApiKey !== 'your_youtube_api_key_here') {
          try {
            const ytVideos = await fetchYouTubeVideos(12);
            if (ytVideos.length > 0) {
              const formatted = ytVideos.map((video, index) => formatYouTubeVideo(video, index));
              setYoutubeVideos(formatted);
            }
          } catch (err) {
            console.error('YouTube fetch error:', err);
          }
        }

      } catch (err) {
        setError(err instanceof Error ? err.message : 'Failed to fetch social media data');
        console.error('Error fetching social media data:', err);
      } finally {
        setLoading(false);
      }
    }

    fetchData();

    // Auto-refresh every 30 minutes (or based on env variable)
    const refreshInterval = parseInt(process.env.NEXT_PUBLIC_REFRESH_INTERVAL || '30') * 60 * 1000;
    const intervalId = setInterval(fetchData, refreshInterval);

    return () => clearInterval(intervalId);
  }, []);

  return {
    instagramPosts,
    youtubeVideos,
    spotifyContent,
    tiktokVideos,
    instagramStats,
    loading,
    error,
    apisConfigured,
    missingKeys
  };
}
