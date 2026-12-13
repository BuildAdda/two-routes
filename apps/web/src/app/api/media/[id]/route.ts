import { NextResponse, type NextRequest } from 'next/server';

export const dynamic = 'force-dynamic';

const API = (process.env.API_INTERNAL_URL ?? 'http://localhost:4000').replace(/\/$/, '');
const ID_RE = /^[A-Za-z0-9:._-]{1,200}$/;

/**
 * Media proxy used by next/image. Admin images live at `${API_PUBLIC_URL}/api/media/<id>`; the web
 * turns them into the relative `/api/media/<id>` so next/image optimises them as local images (no
 * remotePatterns/host config needed). In Docker nginx sends browser requests for /api/* straight to
 * the API; this route only serves the image optimiser (and `next dev`), reading API_INTERNAL_URL at runtime.
 */
export async function GET(_req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const raw = (await params).id;
  let id = raw;
  try {
    id = decodeURIComponent(raw);
  } catch (err) {
    console.warn(`[media] bad id encoding "${raw.slice(0, 60)}":`, (err as Error).message);
  }
  if (!ID_RE.test(id)) return new NextResponse('Not found', { status: 404 });
  try {
    const upstream = await fetch(`${API}/api/media/${encodeURIComponent(id)}`, { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
    if (!upstream.ok || !upstream.body) {
      console.warn(`[media] ${id} → upstream HTTP ${upstream.status}`);
      return new NextResponse('Not found', { status: upstream.status === 404 ? 404 : 502 });
    }
    const headers = new Headers();
    for (const h of ['content-type', 'content-length', 'cache-control', 'etag', 'last-modified']) {
      const v = upstream.headers.get(h);
      if (v) headers.set(h, v);
    }
    if (!headers.has('cache-control')) headers.set('cache-control', 'public, max-age=86400');
    return new NextResponse(upstream.body, { status: 200, headers });
  } catch (err) {
    console.error(`[media] ${id} → fetch failed:`, (err as Error).message);
    return new NextResponse('Media temporarily unavailable', { status: 502 });
  }
}
