import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { presignStorageUpload, storageUrl } from '@/lib/vercel/blob';

export const runtime = 'nodejs';

const ALLOWED_ROLES = ['super_admin', 'admin', 'osis', 'moderator', 'editor'];
const ALLOWED_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/svg+xml',
  'video/mp4', 'video/webm', 'video/quicktime', 'video/ogg', 'application/pdf',
]);
const PUBLIC_BUCKETS = new Set(['gallery', 'backgrounds']);

function clean(value: string): string {
  return value.split('/').filter((part) => part && part !== '.' && part !== '..')
    .map((part) => part.replace(/[^a-zA-Z0-9._-]/g, '_')).join('/');
}

function resolveBucket(requested: string): string {
  if (requested === 'backgrounds') return 'backgrounds';
  if (requested === 'attendance' || requested === 'enrollment') return 'attendance';
  // Members, events, posts, gallery and profile images are public site media.
  return 'gallery';
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const role = ((session.user as { role?: string }).role || '').toLowerCase();
    const body = await request.json();
    const requestedBucket = clean(String(body.bucket || 'gallery')) || 'gallery';
    if (!ALLOWED_ROLES.includes(role) && requestedBucket !== 'profile') {
      return NextResponse.json({ error: 'Forbidden', role }, { status: 403 });
    }
    const fileName = String(body.fileName || '');
    const contentType = String(body.contentType || 'application/octet-stream').toLowerCase();
    const size = Number(body.size || 0);
    if (!fileName || !Number.isFinite(size) || size < 1) {
      return NextResponse.json({ error: 'File tidak valid.' }, { status: 400 });
    }
    if (!ALLOWED_TYPES.has(contentType)) return NextResponse.json({ error: 'Tipe file tidak didukung.' }, { status: 400 });
    if (size > 100 * 1024 * 1024) return NextResponse.json({ error: 'Ukuran file maksimal 100 MB.' }, { status: 413 });

    const bucket = resolveBucket(requestedBucket);
    const folder = clean(String(body.folder || ''));
    const safeName = fileName.split(/[\\/]/).pop()!.replace(/[^a-zA-Z0-9._-]/g, '_') || 'upload';
    const path = ['uploads', requestedBucket, folder, `${Date.now()}_${safeName}`].filter(Boolean).join('/');
    const uploadUrl = await presignStorageUpload(bucket, path, contentType, 600);
    const isPublic = PUBLIC_BUCKETS.has(bucket);

    return NextResponse.json({
      success: true,
      uploadUrl,
      headers: { 'Content-Type': contentType },
      path,
      bucket,
      storageUrl: storageUrl(bucket, path),
      publicUrl: isPublic ? storageUrl(bucket, path) : null,
      expiresIn: 600,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Upload gagal.';
    console.error('[Neon signed upload]', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
