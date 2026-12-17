import { NextResponse } from 'next/server';
import { GITHUB_SESSION_COOKIE, getAppOrigin } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Clears the GitHub sign-in cookie and returns to the sign-in screen. */
export async function POST(request: Request) {
  const origin = getAppOrigin(request);
  const response = NextResponse.redirect(`${origin}/`, 303);
  response.cookies.set(GITHUB_SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: origin.startsWith('https:'),
    path: '/',
    maxAge: 0,
  });
  return response;
}
