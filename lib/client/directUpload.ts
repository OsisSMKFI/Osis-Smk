export interface DirectUploadResult {
  success: boolean;
  url: string;
  publicUrl: string;
  signedUrl?: string;
  path: string;
  error?: string;
}

export interface DirectUploadOptions {
  bucket?: string;
  folder?: string;
  onProgress?: (percent: number) => void;
}

function safeSegment(value: string): string {
  return value.split('/').filter((part) => part && part !== '.' && part !== '..')
    .map((part) => part.replace(/[^a-zA-Z0-9._-]/g, '_')).join('/');
}

/** Ask the app server for a short-lived Neon S3 PUT URL, then send the file directly to Neon. */
export async function directUploadToNeon(file: File, options: DirectUploadOptions = {}): Promise<DirectUploadResult> {
  try {
    const bucket = safeSegment(options.bucket || 'gallery') || 'gallery';
    const folder = safeSegment(options.folder || '');
    const response = await fetch('/api/upload/signed-url', {
      method: 'POST',
      credentials: 'include',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ fileName: file.name, bucket, folder, contentType: file.type, size: file.size }),
    });
    const signed = await response.json().catch(() => ({}));
    if (!response.ok || !signed.uploadUrl) throw new Error(signed.error || 'Gagal membuat URL upload Neon.');

    await new Promise<void>((resolve, reject) => {
      const xhr = new XMLHttpRequest();
      xhr.open('PUT', signed.uploadUrl, true);
      xhr.setRequestHeader('Content-Type', file.type || 'application/octet-stream');
      xhr.upload.onprogress = (event) => {
        if (event.lengthComputable) options.onProgress?.(Math.round((event.loaded / event.total) * 100));
      };
      xhr.onload = () => xhr.status >= 200 && xhr.status < 300 ? resolve() : reject(new Error(`Upload ke Neon gagal (${xhr.status}).`));
      xhr.onerror = () => reject(new Error('Jaringan gagal saat upload ke Neon.'));
      xhr.send(file);
    });
    const url = signed.publicUrl || signed.storageUrl;
    return { success: true, url, publicUrl: signed.publicUrl || '', path: signed.path, signedUrl: signed.publicUrl };
  } catch (error) {
    return { success: false, url: '', publicUrl: '', path: '', error: error instanceof Error ? error.message : 'Upload gagal.' };
  }
}

// Compatibility alias for existing upload forms.
export const directUploadToSupabase = directUploadToNeon;
export const directUploadToBlob = directUploadToNeon;

export async function smartUpload(file: File, options: DirectUploadOptions = {}): Promise<DirectUploadResult> {
  return directUploadToNeon(file, options);
}
