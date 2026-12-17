'use client';

import { useCallback, useEffect, useRef, useState } from 'react';

export interface Post {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  featured_image: string | null;
  published_at: string;
  views: number;
  author: { name: string; photo_url: string | null } | null;
  sekbid: { name: string; color: string; icon: string } | null;
}

export interface Announcement {
  id: string;
  title: string;
  content: string;
  priority: 'urgent' | 'high' | 'medium' | 'low' | 'normal';
  created_at: string;
  expires_at: string | null;
}

export interface PollOption {
  id: string;
  option_text: string;
  votes: number;
  order_index: number;
}

export interface Poll {
  id: string;
  question: string;
  expires_at: string;
  poll_options: PollOption[];
}

export interface HomePageData {
  posts: Post[];
  announcements: Announcement[];
  polls: Poll[];
}

const EMPTY: HomePageData = { posts: [], announcements: [], polls: [] };
const STORAGE_KEY = 'osis:last-good:home-data:v1';
const CACHE_TTL = 60_000;
let cachedData: HomePageData | null = null;
let cachedAt = 0;
let inFlight: Promise<HomePageData> | null = null;

function readStoredData(): HomePageData | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    const data = parsed?.data;
    if (!data || !Array.isArray(data.posts) || !Array.isArray(data.announcements) || !Array.isArray(data.polls)) return null;
    return data as HomePageData;
  } catch {
    return null;
  }
}

function saveData(data: HomePageData) {
  cachedData = data;
  cachedAt = Date.now();
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ savedAt: cachedAt, data }));
  } catch {
    // Keep the in-memory snapshot if browser storage is full or disabled.
  }
}

function notifySync(status: 'ok' | 'stale', hasSnapshot: boolean) {
  window.dispatchEvent(new CustomEvent('public-data-sync', { detail: { status, hasSnapshot } }));
}

export async function fetchAllHomePageData(force = false): Promise<HomePageData> {
  if (!force && cachedData && Date.now() - cachedAt < CACHE_TTL) return cachedData;
  if (inFlight) return inFlight;

  inFlight = (async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetch('/api/public/home-data', {
          cache: 'no-store',
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(7000),
        });
        if (!response.ok) throw new Error(`Home data request failed (${response.status})`);
        const data = await response.json() as HomePageData;
        if (!Array.isArray(data.posts) || !Array.isArray(data.announcements) || !Array.isArray(data.polls)) {
          throw new Error('Home data response is invalid');
        }
        saveData(data);
        notifySync('ok', true);
        return data;
      } catch (error) {
        lastError = error;
        if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
      }
    }

    const snapshot = cachedData || readStoredData();
    if (snapshot) {
      cachedData = snapshot;
      notifySync('stale', true);
      return snapshot;
    }
    notifySync('stale', false);
    throw lastError || new Error('Home data could not be synchronized');
  })().finally(() => {
    inFlight = null;
  });

  return inFlight;
}

export async function fetchPosts(limit = 3): Promise<Post[]> {
  return (await fetchAllHomePageData()).posts.slice(0, limit);
}

export async function fetchAnnouncements(limit = 5): Promise<Announcement[]> {
  return (await fetchAllHomePageData()).announcements.slice(0, limit);
}

export async function fetchPolls(): Promise<Poll[]> {
  return (await fetchAllHomePageData()).polls;
}

export function useHomePageData(initial?: HomePageData, initialLoadFailed = false) {
  const [data, setData] = useState<HomePageData>(initial || EMPTY);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const fetchedRef = useRef(false);

  const refresh = useCallback(async () => {
    setLoading(true);
    try {
      const result = await fetchAllHomePageData(true);
      setData(result);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Gagal menyinkronkan data');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (initial && !initialLoadFailed) {
      saveData(initial);
      setData(initial);
      return;
    }
    if (fetchedRef.current) return;
    fetchedRef.current = true;

    const stored = readStoredData();
    if (stored) setData(stored);
    setLoading(true);
    fetchAllHomePageData()
      .then((result) => {
        setData(result);
        setError(null);
      })
      .catch((err) => setError(err instanceof Error ? err.message : 'Gagal menyinkronkan data'))
      .finally(() => setLoading(false));
  }, [initial, initialLoadFailed]);

  return { ...data, loading, error, refresh };
}

export function invalidateHomePageCache() {
  cachedData = null;
  cachedAt = 0;
}
