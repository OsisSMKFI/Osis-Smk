import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { getSupabasePublicServer } from '@/lib/supabase/public-server';

export const dynamic = 'force-dynamic';

const readPublishedContent = unstable_cache(async () => {
  const { data, error } = await getSupabasePublicServer()
    .from('page_content')
    .select('page_key, content')
    .eq('published', true);

  if (error) throw error;
  const content: Record<string, string> = {};
  for (const row of data || []) {
    if (row.page_key) content[row.page_key] = row.content || '';
  }
  return content;
}, ['public-page-content-v1'], { revalidate: 60, tags: ['public-data'] });

export async function GET() {
  try {
    const content = await readPublishedContent();
    return NextResponse.json({ content }, {
      headers: { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' },
    });
  } catch (error) {
    console.error('[PublicPageContent] Database read failed', error);
    return NextResponse.json({ error: 'Konten belum dapat disinkronkan' }, {
      status: 503,
      headers: { 'Cache-Control': 'no-store' },
    });
  }
}
