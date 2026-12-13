import { NextResponse, type NextRequest } from 'next/server';

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Country pages use lower-case ISO codes (/ship-to/us): permanent redirect for /ship-to/US.
  if (pathname.startsWith('/ship-to/')) {
    const lower = pathname.toLowerCase();
    if (lower !== pathname) {
      const url = req.nextUrl.clone();
      url.pathname = lower;
      return NextResponse.redirect(url, 308);
    }
    return NextResponse.next();
  }

  // Quick gate for the customer area; the account layout then verifies the session with the API.
  // (The matcher also sends /ship-to itself here — never gate anything outside /account.)
  const isAccount = pathname === '/account' || pathname.startsWith('/account/');
  if (isAccount && !req.cookies.has('tr_session')) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    url.search = `?next=${encodeURIComponent(pathname + req.nextUrl.search)}`;
    return NextResponse.redirect(url);
  }
  return NextResponse.next();
}

export const config = { matcher: ['/account/:path*', '/ship-to/:code*'] };
