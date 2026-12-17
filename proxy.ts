import { NextResponse, type NextRequest } from 'next/server';
import { getFreebuffAuth } from '@/lib/auth';

// Refreshes an expired Freebuff session before the page renders.
export function proxy(request: NextRequest) {
  const auth = getFreebuffAuth();
  if (!auth) return NextResponse.next();
  return auth.proxy(request);
}

export const config = {
  matcher: ['/((?!_next/static|_next/image|favicon.ico|sw.js|manifest.webmanifest|icon-|apple-touch-).*)'],
};
