import 'server-only';
import { cookies } from 'next/headers';
import { connection } from 'next/server';
import type { ApiResponse, SessionUser } from '@tworoutes/shared';

const API = (process.env.API_INTERNAL_URL ?? 'http://localhost:4000').replace(/\/$/, '');

export type FetchResult<T> = { status: 'ok'; data: T } | { status: 'not_found' } | { status: 'error'; message: string };

interface GetOptions {
  /** Seconds to cache (ISR). Ignored for auth requests. */
  revalidate?: number;
  /** Send the visitor's session cookie (never cached). */
  auth?: boolean;
  /** Cache tags busted by POST /api/revalidate. */
  tags?: string[];
  /** Called from generateStaticParams (no request scope): never opt the route out of prerendering. */
  staticParams?: boolean;
}

/**
 * Server-side fetch to the API that tells "missing" (404) apart from "API down".
 * Never throws: pages decide whether to show a fallback or a 404.
 */
export async function serverFetch<T>(path: string, opts: GetOptions = {}): Promise<FetchResult<T>> {
  const result = await doFetch<T>(path, opts);
  if (result.status === 'error' && !opts.auth && !opts.staticParams) await skipPrerenderDuringBuild(path);
  return result;
}

/**
 * `next build` (e.g. inside Docker) usually cannot reach the API. Without this, pages would be
 * prerendered with the built-in fallback content and served from the ISR cache after every deploy
 * (and the sitemap would stay empty for an hour). Instead such a route renders on request; API
 * responses are still cached in the data cache and busted by tag via POST /api/revalidate.
 */
async function skipPrerenderDuringBuild(path: string) {
  if (process.env.NEXT_PHASE !== 'phase-production-build') return;
  console.warn(`[serverFetch] API not reachable during build (${path}); route will render on request instead of being prerendered.`);
  await connection();
}

async function doFetch<T>(path: string, opts: GetOptions): Promise<FetchResult<T>> {
  try {
    const headers: Record<string, string> = { accept: 'application/json' };
    if (opts.auth) {
      const store = await cookies();
      const session = store.get('tr_session');
      if (!session) return { status: 'error', message: 'No session' };
      headers.cookie = `tr_session=${session.value}`;
    }
    const res = await fetch(`${API}/api${path}`, {
      headers,
      ...(opts.auth ? { cache: 'no-store' as const } : { next: { revalidate: opts.revalidate ?? 300, tags: opts.tags } }),
      signal: AbortSignal.timeout(8_000),
    });
    if (res.status === 404) return { status: 'not_found' };
    if (!res.ok) {
      console.error(`[serverFetch] ${path} → HTTP ${res.status}`);
      return { status: 'error', message: `HTTP ${res.status}` };
    }
    const json = await readJson<T>(res);
    if (!json) {
      console.error(`[serverFetch] ${path} → non-JSON or malformed response (${res.headers.get('content-type') ?? 'no content-type'})`);
      return { status: 'error', message: 'Bad response from API' };
    }
    if (!json.ok) {
      console.error(`[serverFetch] ${path} → ${json.error?.code}: ${json.error?.message}`);
      return { status: 'error', message: json.error?.message ?? 'API error' };
    }
    return { status: 'ok', data: json.data };
  } catch (err) {
    const message = describeError(err);
    console.error(`[serverFetch] ${path} failed:`, message);
    return { status: 'error', message };
  }
}

/** Parses the API envelope; null when the body is not JSON or not `{ ok: boolean }`. */
async function readJson<T>(res: Response): Promise<ApiResponse<T> | null> {
  let body: unknown;
  try {
    body = await res.json();
  } catch (err) {
    console.error('[serverFetch] response body is not JSON:', describeError(err));
    return null;
  }
  if (typeof body !== 'object' || body === null || typeof (body as { ok?: unknown }).ok !== 'boolean') return null;
  return body as ApiResponse<T>;
}

function describeError(err: unknown): string {
  if (err instanceof Error) {
    if (err.name === 'TimeoutError' || err.name === 'AbortError') return 'API request timed out';
    return err.message || err.name;
  }
  return String(err);
}

/**
 * Server-side fetch to the API. Public data is cached (ISR); returns null on any
 * failure so pages still render (with fallbacks) if the API is briefly down.
 */
export async function serverGet<T>(path: string, opts: GetOptions = {}): Promise<T | null> {
  const result = await serverFetch<T>(path, opts);
  return result.status === 'ok' ? result.data : null;
}

export interface SessionInfo {
  user: SessionUser;
  /** A policy (terms/privacy) changed since the user last accepted it. */
  needsReaccept: boolean;
  /** Policies that need a fresh acceptance, if the API lists them. */
  reacceptPolicies: { slug: string; title: string; version?: string }[];
}

export async function getSession(): Promise<SessionInfo | null> {
  const data = await serverGet<{
    user: SessionUser & { needsReaccept?: boolean };
    needsReaccept?: boolean;
    reacceptPolicies?: { slug: string; title: string; version?: string }[];
  }>('/auth/me', { auth: true });
  if (!data?.user) return null;
  return {
    user: data.user,
    needsReaccept: Boolean(data.needsReaccept ?? data.user.needsReaccept),
    reacceptPolicies: Array.isArray(data.reacceptPolicies) ? data.reacceptPolicies : [],
  };
}

export async function getSessionUser(): Promise<SessionUser | null> {
  return (await getSession())?.user ?? null;
}
