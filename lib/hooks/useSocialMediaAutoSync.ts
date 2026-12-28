'use client';

import { useCallback, useEffect, useState } from 'react';

interface FollowerCounts {
  instagram: number | null;
  youtube: number | null;
  tiktok: number | null;
  spotify: number | null;
}

interface SyncStatus {
  followers: FollowerCounts;
  lastSync: Date | null;
  error: string | null;
  isSyncing: boolean;
}

const EMPTY_COUNTS: FollowerCounts = {
  instagram: null,
  youtube: null,
  tiktok: null,
  spotify: null,
};

export function useSocialMediaAutoSync() {
  const [syncStatus, setSyncStatus] = useState<SyncStatus>({
    followers: EMPTY_COUNTS,
    lastSync: null,
    error: null,
    isSyncing: false,
  });
  const [isAutoSyncEnabled, setIsAutoSyncEnabled] = useState(true);

  const syncAll = useCallback(async () => {
    setSyncStatus((previous) => ({ ...previous, isSyncing: true, error: null }));
    try {
      const response = await fetch('/api/social-media/stats', { cache: 'no-store' });
      if (!response.ok) throw new Error(`Social media stats request failed: ${response.status}`);
      const data = await response.json();
      const received = data?.followers || {};
      setSyncStatus({
        followers: {
          instagram: typeof received.instagram === 'number' ? received.instagram : null,
          youtube: typeof received.youtube === 'number' ? received.youtube : null,
          tiktok: typeof received.tiktok === 'number' ? received.tiktok : null,
          spotify: typeof received.spotify === 'number' ? received.spotify : null,
        },
        lastSync: data?.updatedAt ? new Date(data.updatedAt) : new Date(),
        error: null,
        isSyncing: false,
      });
    } catch (error) {
      setSyncStatus((previous) => ({
        ...previous,
        error: error instanceof Error ? error.message : 'Gagal mengambil statistik media sosial',
        isSyncing: false,
      }));
    }
  }, []);

  useEffect(() => {
    if (!isAutoSyncEnabled) return;
    void syncAll();
    const interval = window.setInterval(() => void syncAll(), 30 * 60 * 1000);
    return () => window.clearInterval(interval);
  }, [isAutoSyncEnabled, syncAll]);

  useEffect(() => {
    const onFocus = () => {
      if (isAutoSyncEnabled && (!syncStatus.lastSync || Date.now() - syncStatus.lastSync.getTime() > 5 * 60 * 1000)) {
        void syncAll();
      }
    };
    window.addEventListener('focus', onFocus);
    return () => window.removeEventListener('focus', onFocus);
  }, [isAutoSyncEnabled, syncAll, syncStatus.lastSync]);

  return {
    syncStatus,
    isAutoSyncEnabled,
    setIsAutoSyncEnabled,
    syncAll,
    syncInstagram: syncAll,
    syncYouTube: syncAll,
  };
}
