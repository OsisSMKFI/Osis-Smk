import { NextResponse } from 'next/server';
import { neonJwtPublicJwks } from '@/lib/neon/jwt';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    return NextResponse.json(neonJwtPublicJwks(), {
      headers: { 'Cache-Control': 'public, max-age=300, s-maxage=300' },
    });
  } catch {
    return NextResponse.json({ error: 'Neon JWT keys are not configured.' }, { status: 503 });
  }
}
