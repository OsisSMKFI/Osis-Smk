import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/lib/auth';
import { uploadFile } from '@/lib/vercel/blob';

export const runtime = 'nodejs';

const UPLOAD_ALLOWED_ROLES = ['super_admin', 'admin', 'osis', 'moderator', 'editor'];
const MAX_REQUEST_UPLOAD = 4 * 1024 * 1024;
const ALLOWED_TYPES = new Set([
  'image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif', 'image/svg+xml',
  'video/mp4', 'video/webm', 'video/quicktime', 'video/ogg', 'application/pdf',
]);

function safePath(value: string): string {
  return value.split('/')
    .filter((part) => part && part !== '.' && part !== '..')
    .map((part) => part.replace(/[^a-zA-Z0-9._-]/g, '_'))
    .join('/');
}

export async function POST(request: NextRequest) {
  try {
    const session = await auth();
    if (!session?.user) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const role = ((session.user as { role?: string }).role || '').toLowerCase();
    if (!UPLOAD_ALLOWED_ROLES.includes(role)) {
      return NextResponse.json({ error: 'Forbidden', role }, { status: 403 });
    }

    const formData = await request.formData();
    const file = formData.get('file');
    if (!(file instanceof File) || file.size === 0) {
      return NextResponse.json({ error: 'No file provided' }, { status: 400 });
    }
    if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
      return NextResponse.json({ error: `Tipe file tidak didukung: ${file.type || 'unknown'}` }, { status: 400 });
    }
    if (file.size > MAX_REQUEST_UPLOAD) {
      return NextResponse.json({ error: 'File lebih dari 4 MB. Gunakan upload langsung yang didukung oleh form ini.' }, { status: 413 });
    }

    const bucket = safePath(String(formData.get('bucket') || 'gallery')) || 'gallery';
    const folder = safePath(String(formData.get('folder') || ''));
    const filename = file.name.replace(/[^a-zA-Z0-9._-]/g, '_') || 'upload';
    const pathname = ['uploads', bucket, folder, `${Date.now()}_${filename}`].filter(Boolean).join('/');
    const blob = await uploadFile(pathname, Buffer.from(await file.arrayBuffer()), {
      access: 'public',
      contentType: file.type,
      addRandomSuffix: true,
      bucket: bucket === 'backgrounds' ? 'backgrounds' : 'gallery',
    });

    return NextResponse.json({
      success: true,
      url: blob.url,
      publicUrl: blob.url,
      signedUrl: blob.url,
      path: blob.pathname,
      storage: 'neon-object-storage',
      data: { url: blob.url, publicUrl: blob.url, signedUrl: blob.url, path: blob.pathname },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : 'Upload gagal.';
    console.error('[Upload]', message);
    return NextResponse.json({ error: message }, { status: 500 });
  }
}
