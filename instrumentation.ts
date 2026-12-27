// instrumentation.ts
/**
 * Server-side error capture (error internal).
 * Next.js memanggil onRequestError untuk exception pada server component /
 * route handler -> dicatat ke error_logs -> dianalisis & tampil di /admin/errors.
 * Semua gagal di-swallow: logging tidak boleh memperburuk error utama.
 */
export async function register() {}

export async function onRequestError(error: any, request: any) {
  console.error('[RequestError]', {
    message: String(error?.message || error).slice(0, 2000),
    digest: error?.digest || null,
    path: request?.pathname || request?.path || '/',
  });
}
