import 'server-only';
import { cookies } from 'next/headers';
import type { ApiResponse, SessionUser } from '@tworoutes/shared';

const API = process.env.API_INTERNAL_URL ?? 'http://localhost:4000';

/** Verifies the staff session with the API on every admin page load. */
export async function getStaffUser(): Promise<SessionUser | null> {
  try {
    const store = await cookies();
    const session = store.get('tr_session');
    if (!session) return null;
    const res = await fetch(`${API}/api/auth/me`, { headers: { cookie: `tr_session=${session.value}` }, cache: 'no-store', signal: AbortSignal.timeout(8_000) });
    if (!res.ok) return null;
    const json = (await res.json()) as ApiResponse<{ user: SessionUser }>;
    if (!json.ok || json.data.user.role === 'customer') return null;
    return json.data.user;
  } catch (err) {
    console.error('[admin] session check failed:', (err as Error).message);
    return null;
  }
}
