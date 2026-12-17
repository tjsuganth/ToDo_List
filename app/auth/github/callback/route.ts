import { cookies } from 'next/headers';
import { NextResponse } from 'next/server';
import {
  GITHUB_SESSION_COOKIE,
  GITHUB_SESSION_MAX_AGE,
  GITHUB_STATE_COOKIE,
  createGithubSessionToken,
  getAppOrigin,
  githubAuthEnabled,
} from '@/lib/auth';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

function safeReturnTo(value: string | null | undefined): string {
  if (!value || !value.startsWith('/') || value.startsWith('//')) return '/';
  return value;
}

/** GitHub sends the visitor here. Checks the state, reads the GitHub profile, and sets the session cookie. */
export async function GET(request: Request) {
  if (!githubAuthEnabled()) return new Response('Not found', { status: 404 });

  const url = new URL(request.url);
  const origin = getAppOrigin(request);
  const store = await cookies();

  const finish = (response: NextResponse) => {
    response.cookies.set(GITHUB_STATE_COOKIE, '', { path: '/', maxAge: 0 });
    return response;
  };

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const saved = store.get(GITHUB_STATE_COOKIE)?.value ?? '';
  const separator = saved.indexOf(':');
  const savedState = separator === -1 ? saved : saved.slice(0, separator);
  const returnTo = safeReturnTo(separator === -1 ? '/' : saved.slice(separator + 1));

  if (!code || !state || !savedState || state !== savedState) {
    return finish(NextResponse.redirect(`${origin}/`));
  }

  try {
    const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: `${origin}/auth/github/callback`,
      }),
    });
    const tokenData = (await tokenResponse.json()) as { access_token?: string };
    if (!tokenData.access_token) return finish(NextResponse.redirect(`${origin}/`));

    const userResponse = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'todo-minimal',
      },
    });
    if (!userResponse.ok) return finish(NextResponse.redirect(`${origin}/`));

    const profile = (await userResponse.json()) as {
      id?: number | string;
      login?: string;
      name?: string | null;
      email?: string | null;
      avatar_url?: string;
    };
    if (profile.id === undefined || profile.id === null) {
      return finish(NextResponse.redirect(`${origin}/`));
    }

    const token = await createGithubSessionToken({
      uid: String(profile.id),
      name: profile.name || profile.login || undefined,
      email: profile.email || undefined,
      picture: profile.avatar_url || undefined,
    });

    const response = NextResponse.redirect(`${origin}${returnTo}`);
    response.cookies.set(GITHUB_SESSION_COOKIE, token, {
      httpOnly: true,
      sameSite: 'lax',
      secure: origin.startsWith('https:'),
      path: '/',
      maxAge: GITHUB_SESSION_MAX_AGE,
    });
    return finish(response);
  } catch (error) {
    console.error('GitHub sign-in failed', error);
    return finish(NextResponse.redirect(`${origin}/`));
  }
}
