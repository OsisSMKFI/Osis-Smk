import { NextResponse } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/server';

const FOOTER_KEYS = [
  'site_footer_brand',
  'site_footer_period',
  'site_footer_description',
  'site_school_name',
  'site_address',
  'site_phone',
  'site_email',
  'site_copyright',
] as const;

const FALLBACKS: Record<(typeof FOOTER_KEYS)[number], string> = {
  site_footer_brand: 'OSIS SMK Informatika - KARSA SAMVAYA',
  site_footer_period: 'KARSA SAMVAYA',
  site_footer_description: 'Bersama membangun OSIS yang berkarakter, inovatif, dan bermanfaat bagi seluruh warga sekolah.',
  site_school_name: 'SMK Informatika Fithrah Insani',
  site_address: 'Jl. H. Gofur No. 10 Tanimulya, Ngamprah, Kab. Bandung Barat',
  site_phone: '(022) 87805564',
  site_email: 'osissmkinformatika2.fi@gmail.com',
  site_copyright: 'OSIS SMK Fithrah Insani - KARSA SAMVAYA',
};

export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const { data, error } = await supabaseAdmin
      .from('page_content')
      .select('page_key, content')
      .in('page_key', [...FOOTER_KEYS])
      .eq('published', true);

    if (error) throw error;

    const stored = new Map((data || []).map((row: any) => [row.page_key, row.content]));
    const content = Object.fromEntries(
      FOOTER_KEYS.map((key) => [key, stored.get(key) || FALLBACKS[key]])
    );

    return NextResponse.json({ content }, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (error) {
    console.error('[public/footer-content] Failed to load editable footer content:', error);
    return NextResponse.json({ content: FALLBACKS }, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  }
}
