// Decides how an admin image URL is rendered with next/image.
// - Media library images (`<any host>/api/media/<id>`, what the API returns) become the relative
//   `/api/media/<id>` and are optimised as local images (served by app/api/media/[id]/route.ts for the
//   optimiser, by nginx → API for browsers). This works whatever API_PUBLIC_URL is at runtime.
// - Other absolute URLs are optimised only when their host is in next.config `images.remotePatterns`
//   (site host, API host, IMAGE_HOSTS — fixed at build time); anything else is served as-is.

const ALLOWED = (process.env.NEXT_PUBLIC_IMAGE_HOSTS ?? '')
  .split(',')
  .map((h) => h.trim().toLowerCase())
  .filter(Boolean);

const MEDIA_PATH = /^\/api\/media\/[^/?#]+$/;

/** `http://host/api/media/abc` → `/api/media/abc`; null when the URL is not a media library URL. */
export function mediaPath(url: string | undefined | null): string | null {
  if (!url) return null;
  if (url.startsWith('/')) return MEDIA_PATH.test(url.split('?')[0] ?? '') ? url : null;
  try {
    const u = new URL(url);
    return /^https?:$/.test(u.protocol) && MEDIA_PATH.test(u.pathname) ? `${u.pathname}${u.search}` : null;
  } catch (err) {
    console.error('[images] invalid image URL', url, err);
    return null;
  }
}

export function canOptimize(url: string | undefined | null): boolean {
  if (!url) return false;
  if (mediaPath(url)) return true;
  const clean = url.split('?')[0]?.toLowerCase() ?? '';
  if (clean.endsWith('.svg') || url.startsWith('data:')) return false;
  if (url.startsWith('/')) return !url.startsWith('/api/') && !url.startsWith('//');
  try {
    const u = new URL(url);
    return ALLOWED.includes(u.host.toLowerCase()) || ALLOWED.includes(u.hostname.toLowerCase());
  } catch (err) {
    console.error('[images] invalid image URL', url, err);
    return false;
  }
}

/** src + unoptimized flag for next/image (`Image` / `getImageProps`). */
export function imageSource(url: string): { src: string; unoptimized: boolean } {
  const media = mediaPath(url);
  // SVGs are sent as-is (nothing to resize); everything else goes through the optimiser.
  if (media) return { src: media, unoptimized: /\.svg$/i.test(media.split('?')[0] ?? '') };
  return { src: url, unoptimized: !canOptimize(url) };
}

/** True when a URL is safe to put in src (http(s), root-relative or data image). */
export function isUsableImageUrl(url: string | undefined | null): url is string {
  if (!url) return false;
  return url.startsWith('/') || /^https?:\/\//.test(url) || url.startsWith('data:image/');
}
