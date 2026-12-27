import { NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { createNeonJwt } from '@/lib/neon/jwt';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const session = await auth();
    const userId = session?.user?.id;
    const token = createNeonJwt(userId || null, userId ? 'authenticated' : 'anon');
    return NextResponse.json({ token }, {
      headers: { 'Cache-Control': 'no-store, max-age=0' },
    });
  } catch (error) {
    console.error('[Neon token] Could not issue database token:', error);
    return NextResponse.json({ error: 'Could not issue Neon database token.' }, { status: 503 });
  }
}
