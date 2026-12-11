import { NextResponse } from 'next/server';
import { unstable_cache } from 'next/cache';
import { supabaseAdmin } from '@/lib/supabase/server';

const getDesigns = unstable_cache(async () => {
    const { data, error } = await supabaseAdmin
        .from('page_content')
        .select('page_key, content, updated_at')
        .like('page_key', 'design_override_%')
        .eq('category', 'design')
        .order('updated_at', { ascending: true });
    if (error) throw error;
    return data || [];
}, ['page-content-design-overrides-v1'], { revalidate: 60, tags: ['design-overrides'] });

/**
 * API to load ALL design overrides from database
 * Returns combined CSS for all components that have been redesigned by AI
 */
export async function GET() {
    try {
        const designs = await getDesigns();
        const headers = { 'Cache-Control': 'public, s-maxage=60, stale-while-revalidate=300' };

        if (!designs || designs.length === 0) {
            return NextResponse.json(
                { css: '', components: [], count: 0 },
                { headers }
            );
        }

        // Combine all CSS with component comments
        const allCSS = designs.map(d => {
            const componentName = d.page_key.replace('design_override_', '');
            return `
/* ════════════════════════════════════════
   Component: ${componentName}
   Updated: ${d.updated_at || 'unknown'}
   ════════════════════════════════════════ */
${d.content}
`;
        }).join('\n');

        const componentNames = designs.map(d => d.page_key.replace('design_override_', ''));

        return NextResponse.json(
            {
                css: allCSS,
                components: componentNames,
                count: designs.length,
                updatedAt: new Date().toISOString(),
            },
            { headers }
        );
    } catch (error) {
        console.error('Error in load-all designs:', error);
        return NextResponse.json({ css: '', components: [], error: 'Failed to load designs' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
    }
}
