const storageBaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL || 'https://mhefqwregrldvxtqqxbb.supabase.co';

/** Convert a stored path or expired signed URL to the public storage URL. */
export function toPublicStorageUrl(url: string | null | undefined): string | null {
  if (!url) return null;
  if (url.startsWith('http')) {
    if (url.includes('/storage/v1/object/sign/')) {
      try {
        const parsed = new URL(url);
        const match = parsed.pathname.match(/\/storage\/v1\/object\/sign\/([^/]+\/.+)/);
        if (match?.[1]) return `${storageBaseUrl}/storage/v1/object/public/${match[1]}`;
      } catch {
        return url;
      }
    }
    return url;
  }
  return `${storageBaseUrl}/storage/v1/object/public/${url.replace(/^\/+/, '')}`;
}
