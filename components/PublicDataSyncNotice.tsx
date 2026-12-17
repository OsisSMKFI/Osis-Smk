'use client';

import { useEffect, useState } from 'react';
import { getPageContentBatch, invalidatePageContentCache } from '@/lib/pageContent';
import { fetchAllHomePageData, invalidateHomePageCache } from '@/lib/homePageData';

type SyncDetail = { status?: 'ok' | 'stale'; hasSnapshot?: boolean };

export default function PublicDataSyncNotice() {
  const [detail, setDetail] = useState<SyncDetail | null>(null);

  useEffect(() => {
    const onSync = (event: Event) => {
      setDetail((event as CustomEvent<SyncDetail>).detail || null);
    };
    window.addEventListener('public-data-sync', onSync);
    return () => window.removeEventListener('public-data-sync', onSync);
  }, []);

  if (!detail || detail.status === 'ok') return null;

  const retry = () => {
    invalidatePageContentCache();
    invalidateHomePageCache();
    void Promise.allSettled([getPageContentBatch([]), fetchAllHomePageData(true)]);
  };

  return (
    <div
      role="status"
      aria-live="polite"
      className="fixed inset-x-0 top-0 z-[100] flex items-center justify-center gap-3 bg-amber-100 px-4 py-2 text-center text-sm text-amber-950 shadow-md dark:bg-amber-950 dark:text-amber-100"
    >
      <span>
        {detail.hasSnapshot
          ? 'Koneksi database terganggu. Konten terakhir yang berhasil dimuat sedang ditampilkan.'
          : 'Konten belum tersinkron. Sebagian halaman mungkin menampilkan nilai bawaan.'}
      </span>
      <button type="button" onClick={retry} className="shrink-0 font-semibold underline underline-offset-2">
        Coba lagi
      </button>
    </div>
  );
}
