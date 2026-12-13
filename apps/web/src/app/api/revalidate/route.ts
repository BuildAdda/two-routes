import { timingSafeEqual } from 'node:crypto';
import { revalidateTag } from 'next/cache';
import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';

export const dynamic = 'force-dynamic';

const bodySchema = z.object({ tags: z.array(z.string().trim().min(1).max(120).regex(/^[a-z0-9:_-]+$/i)).min(1).max(100) });

function secretMatches(given: string | null, expected: string): boolean {
  if (!given) return false;
  const a = Buffer.from(given);
  const b = Buffer.from(expected);
  return a.length === b.length && timingSafeEqual(a, b);
}

/**
 * On-demand revalidation, called by the API after any content change:
 * POST /api/revalidate  header x-revalidate-secret: $REVALIDATE_SECRET  body { tags: string[] }
 */
export async function POST(req: NextRequest) {
  const expected = process.env.REVALIDATE_SECRET;
  if (!expected || !secretMatches(req.headers.get('x-revalidate-secret'), expected)) {
    return NextResponse.json({ ok: false, error: { code: 'UNAUTHORIZED', message: 'Invalid revalidate secret' } }, { status: 401 });
  }
  let json: unknown;
  try {
    json = await req.json();
  } catch (err) {
    console.warn('[revalidate] body is not JSON', (err as Error).message);
    return NextResponse.json({ ok: false, error: { code: 'BAD_REQUEST', message: 'Body must be JSON: { "tags": [...] }' } }, { status: 400 });
  }
  const parsed = bodySchema.safeParse(json);
  if (!parsed.success) {
    return NextResponse.json({ ok: false, error: { code: 'VALIDATION', message: 'Body must be { "tags": string[] }', details: parsed.error.flatten().fieldErrors } }, { status: 400 });
  }
  const tags = [...new Set(parsed.data.tags)];
  for (const tag of tags) revalidateTag(tag);
  return NextResponse.json({ ok: true, data: { revalidated: tags, at: new Date().toISOString() } });
}
