// Browser-side API client used by web and admin. Same-origin `/api` (nginx in
// production, Next.js rewrites in development), cookies carry the session.
import type { ApiError, ApiResponse } from '@tworoutes/shared';

export class ApiClientError extends Error {
  constructor(
    message: string,
    public readonly status: number,
    public readonly code: string,
    public readonly details?: Record<string, string[]>,
  ) {
    super(message);
    this.name = 'ApiClientError';
  }
}

type Body = Record<string, unknown> | unknown[] | FormData | undefined;

export async function api<T>(path: string, options: { method?: string; body?: Body; signal?: AbortSignal } = {}): Promise<T> {
  const isForm = typeof FormData !== 'undefined' && options.body instanceof FormData;
  let response: Response;
  try {
    response = await fetch(`/api${path}`, {
      method: options.method ?? (options.body ? 'POST' : 'GET'),
      credentials: 'include',
      headers: options.body && !isForm ? { 'Content-Type': 'application/json' } : undefined,
      body: options.body ? (isForm ? (options.body as FormData) : JSON.stringify(options.body)) : undefined,
      signal: options.signal,
    });
  } catch (err) {
    if (err instanceof Error && err.name === 'AbortError') throw err;
    throw new ApiClientError('Network problem. Please check your connection and try again.', 0, 'NETWORK');
  }

  let json: ApiResponse<T> | null = null;
  try {
    json = (await response.json()) as ApiResponse<T>;
  } catch {
    // Non-JSON (e.g. proxy error page) — handled below.
    json = null;
  }
  if (!json || typeof json !== 'object') throw new ApiClientError('Server error. Please try again.', response.status, 'BAD_RESPONSE');
  if (json.ok !== true) {
    const error = (json as Partial<ApiError>).error;
    throw new ApiClientError(
      error?.message || 'Something went wrong. Please try again.',
      response.status,
      error?.code || (response.ok ? 'BAD_RESPONSE' : `HTTP_${response.status}`),
      error?.details,
    );
  }
  return json.data;
}

/** Turns any thrown value into a message that is safe to show. */
export function errorMessage(err: unknown): string {
  if (err instanceof ApiClientError) return err.message;
  if (err instanceof Error && err.message) return err.message;
  return 'Something went wrong. Please try again.';
}

export function fieldErrors(err: unknown): Record<string, string> {
  if (!(err instanceof ApiClientError) || !err.details) return {};
  const out: Record<string, string> = {};
  for (const [key, messages] of Object.entries(err.details)) {
    const first = Array.isArray(messages) ? messages[0] : undefined;
    if (typeof first === 'string' && first) out[key] = first;
  }
  return out;
}
