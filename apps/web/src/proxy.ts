import { NextResponse, type NextRequest } from 'next/server';

/**
 * Next.js 16 proxy.ts convention (replaces deprecated middleware.ts).
 * Performs fast Better Auth session cookie checks on /host/* routes.
 * Demo login cookies are NOT accepted — hosts must sign in via Google OAuth.
 * Authoritative session validation ALWAYS runs server-side via
 * auth.api.getSession({ headers: await headers() }) inside handlers/pages.
 */
export function proxy(request: NextRequest) {
  const { pathname } = request.nextUrl;

  if (pathname.startsWith('/host') && !pathname.startsWith('/host/login')) {
    const hasSessionCookie =
      request.cookies.has('better-auth.session_token') ||
      request.cookies.has('__Secure-better-auth.session_token');

    if (!hasSessionCookie) {
      const loginUrl = new URL('/host/login', request.url);
      loginUrl.searchParams.set('next', pathname);
      return NextResponse.redirect(loginUrl);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/host/:path*'],
};
