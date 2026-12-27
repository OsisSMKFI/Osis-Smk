import { NextRequest, NextResponse } from 'next/server';
import { requirePermission } from '@/lib/apiAuth';

export async function GET(request: NextRequest) {
  try {
    const authErr = await requirePermission('settings:read');
    if (authErr) return authErr;

    // Verify Neon database configuration
    const dataApiUrl = process.env.NEXT_PUBLIC_NEON_DATA_API_URL;
    const hasSigningKey = !!process.env.NEON_JWT_PRIVATE_KEY;
    if (!dataApiUrl || !hasSigningKey) {
      return NextResponse.json({ success: false, neon: { connected: false, configured: false } }, { status: 503 });
    }
    const { supabaseAdmin } = await import('@/lib/supabase/server');
    const { error } = await supabaseAdmin.from('users').select('id').limit(1);

    return NextResponse.json({
      success: !error,
      neon: {
        connected: !error,
        configured: true,
        url: dataApiUrl ? dataApiUrl.substring(0, 42) + '...' : null,
        error: error?.message,
      },
    }, { status: error ? 503 : 200 });
  } catch (error: any) {
    return NextResponse.json({ error: error.message }, { status: 500 });
  }
}
