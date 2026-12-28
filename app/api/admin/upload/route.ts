import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { uploadFile } from '@/lib/vercel/blob';
import { del, head } from '@vercel/blob';

export const runtime = 'nodejs';
const ALLOWED_ROLES = ['super_admin', 'admin', 'osis', 'moderator', 'editor'];
const ALLOWED_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/svg+xml',
  'video/mp4', 'video/webm', 'video/quicktime', 'video/ogg', 'application/pdf',
]);

function clean(value: string): string {
  return value.split('/').filter((part) => part && part !== '.' && part !== '..')
    .map((part) => part.replace(/[^a-zA-Z0-9._-]/g, '_')).join('/');
}

async function requireUploadUser() {
  const session = await auth();
  if (!session?.user) return { response: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }) };
  const role = ((session.user as { role?: string }).role || '').toLowerCase();
  if (!ALLOWED_ROLES.includes(role)) {
    return { response: NextResponse.json({ error: 'Forbidden', role }, { status: 403 }) };
  }
  return { user: session.user };
}

export async function POST(request: NextRequest) {
  try {
    const access = await requireUploadUser();
    if ('response' in access) return access.response;

    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }
    if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
      return NextResponse.json({ error: `Tipe file tidak didukung: ${file.type || 'unknown'}` }, { status: 400 });
    }
    const isVideo = file.type.startsWith('video/');
    const maxSize = isVideo ? 100 * 1024 * 1024 : 10 * 1024 * 1024;
    if (file.size > maxSize) {
      return NextResponse.json({ error: `Ukuran file melebihi batas ${Math.round(maxSize / 1024 / 1024)} MB.` }, { status: 413 });
    }

    const bucket = clean(String(formData.get('bucket') || 'gallery')) || 'gallery';
    const folder = clean(String(formData.get('folder') || ''));
    const filename = file.name.replace(/[^a-zA-Z0-9._-]/g, '_') || 'upload';
    const pathname = ['uploads', bucket, folder, `${Date.now()}_${filename}`].filter(Boolean).join('/');
    const blob = await uploadFile(pathname, Buffer.from(await file.arrayBuffer()), {
      access: 'public', contentType: file.type, addRandomSuffix: true,
      bucket: bucket === 'backgrounds' ? 'backgrounds' : 'gallery',
    });
    return NextResponse.json({
      success: true, url: blob.url, publicUrl: blob.url, signedUrl: blob.url,
      path: blob.pathname, storage: 'neon-object-storage',
      data: { url: blob.url, publicUrl: blob.url, signedUrl: blob.url, path: blob.pathname },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Upload gagal.';
    console.error('[Admin upload]', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const access = await requireUploadUser();
    if ('response' in access) return access.response;
    const { searchParams } = new URL(request.url);
    const path = searchParams.get('path');
    if (!path) return NextResponse.json({ error: 'Path required' }, { status: 400 });
    if (!path.startsWith('https://')) {
      return NextResponse.json({ error: 'Hapus file membutuhkan URL Blob lengkap.' }, { status: 400 });
    }
    await del(path);
    return NextResponse.json({ success: true });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Gagal menghapus file.';
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export async function GET(request: NextRequest) {
  try {
    const access = await requireUploadUser();
    if ('response' in access) return access.response;
    const path = new URL(request.url).searchParams.get('path');
    if (!path) return NextResponse.json({ error: 'Path required' }, { status: 400 });
    if (!path.startsWith('https://')) {
      return NextResponse.json({ error: 'Path perlu berupa URL Blob lengkap.' }, { status: 400 });
    }
    const blob = await head(path);
    return NextResponse.json({ success: true, url: blob.url, publicUrl: blob.url, pathname: blob.pathname });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'File tidak ditemukan.';
    return NextResponse.json({ error: message }, { status: 404 });
  }
}
