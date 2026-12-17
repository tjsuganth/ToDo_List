import crypto from 'node:crypto';
import { NextResponse } from 'next/server';
import { GITHUB_STATE_COOKIE, getAppOrigin, githubAuthEnabled } from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

/** Only allow paths on this site after sign-in. */
function safeReturnTo(value: string | null): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/';
  return value;
}

/** Sends the visitor to GitHub to allow sign-in, then back to /auth/github/callback. */
export async function GET(request: Request) {
  if (!githubAuthEnabled()) return new Response('Not found', { status: 404 });

  const url = new URL(request.url);
  const origin = getAppOrigin(request);
  const returnTo = safeReturnTo(url.searchParams.get('returnTo'));
  const state = crypto.randomBytes(16).toString('hex');

  const authorize = new URL('https://github.com/login/oauth/authorize');
  authorize.searchParams.set('client_id', process.env.GITHUB_CLIENT_ID as string);
  authorize.searchParams.set('redirect_uri', `${origin}/auth/github/callback`);
  authorize.searchParams.set('scope', 'read:user');
  authorize.searchParams.set('state', state);

  const response = NextResponse.redirect(authorize.toString());
  response.cookies.set(GITHUB_STATE_COOKIE, `${state}:${returnTo}`, {
    httpOnly: true,
    sameSite: 'lax',
    secure: origin.startsWith('https:'),
    path: '/',
    maxAge: 10 * 60,
  });
  return response;
}
