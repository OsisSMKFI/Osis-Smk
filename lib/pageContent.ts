'use client';

// Cache for page content
let contentCache: Record<string, string> | null = null;
let cacheTimestamp = 0;
const CACHE_TTL = 60 * 1000;
const STORAGE_KEY = 'osis:last-good:page-content:v1';

// In-flight promise dedup - prevents parallel identical queries
let inFlightPromise: Promise<Record<string, string>> | null = null;

/** Drop client cache after admin saves so the next fetch is fresh. */
export function invalidatePageContentCache() {
  contentCache = null;
  cacheTimestamp = 0;
}

function readStoredContent(): Record<string, string> | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed.data !== 'object' || Array.isArray(parsed.data)) return null;
    return parsed.data as Record<string, string>;
  } catch {
    return null;
  }
}

function announceSync(status: 'ok' | 'stale', hasSnapshot: boolean) {
  if (typeof window === 'undefined') return;
  window.dispatchEvent(new CustomEvent('public-data-sync', { detail: { status, hasSnapshot } }));
}

/**
 * Fetch all page_content from DB (with caching + in-flight dedup)
 */
async function fetchAllContent(): Promise<Record<string, string>> {
  if (contentCache && Date.now() - cacheTimestamp < CACHE_TTL) {
    return contentCache;
  }

  // Dedup concurrent calls
  if (inFlightPromise) {
    return inFlightPromise;
  }

  inFlightPromise = (async () => {
    try {
      let response: Response | null = null;
      let lastError: unknown;
      for (let attempt = 0; attempt < 3; attempt++) {
        try {
          response = await fetch('/api/public/page-content', {
            cache: 'no-store',
            headers: { Accept: 'application/json' },
            signal: AbortSignal.timeout(7000),
          });
          if (response.ok) break;
          lastError = new Error(`Page content request failed (${response.status})`);
        } catch (error) {
          lastError = error;
        }
        if (attempt < 2) await new Promise((resolve) => setTimeout(resolve, 500 * 2 ** attempt));
      }

      if (!response?.ok) throw lastError || new Error('Page content request failed');
      const payload = await response.json();
      const map = payload?.content;
      if (!map || typeof map !== 'object' || Array.isArray(map)) {
        throw new Error('Page content response is invalid');
      }

      contentCache = map;
      cacheTimestamp = Date.now();
      try {
        localStorage.setItem(STORAGE_KEY, JSON.stringify({ savedAt: cacheTimestamp, data: map }));
      } catch {
        // Storage may be unavailable or full; the in-memory cache still works.
      }
      announceSync('ok', true);
      return map;
    } catch (err) {
      console.warn('[pageContent] Exception:', err);
      const snapshot = contentCache || readStoredContent();
      if (snapshot) {
        contentCache = snapshot;
        announceSync('stale', true);
        return snapshot;
      }
      announceSync('stale', false);
      return {};
    } finally {
      inFlightPromise = null;
    }
  })();

  return inFlightPromise;
}

/**
 * Get a single content value by key, with fallback
 */
export async function getPageContent(key: string, fallback: string = ''): Promise<string> {
  const all = await fetchAllContent();
  return all[key] || fallback;
}

/**
 * Get multiple content values by keys
 */
export async function getPageContentBatch(
  keys: string[],
  fallbacks: Record<string, string> = {}
): Promise<Record<string, string>> {
  const all = await fetchAllContent();
  const result: Record<string, string> = {};
  keys.forEach((key) => {
    result[key] = all[key] || fallbacks[key] || '';
  });
  return result;
}

/**
 * Get all content for a category
 */
export async function getCategoryContent(category: string): Promise<Record<string, string>> {
  const all = await fetchAllContent();
  const result: Record<string, string> = {};
  Object.entries(all).forEach(([key, value]) => {
    // Keys are stored as page_key, category filtering is done via the category column
    // But we can filter by key prefix patterns
    result[key] = value;
  });
  return result;
}

/**
 * React hook-style helper for components
 * Returns a getter function that lazily fetches content
 */
export function createContentGetter() {
  let loaded = false;
  let content: Record<string, string> = {};

  return async function getContent(key: string, fallback: string = ''): Promise<string> {
    if (!loaded) {
      content = await fetchAllContent();
      loaded = true;
    }
    return content[key] || fallback;
  };
}
