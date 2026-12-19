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

  /** Sends the visitor back to the app and records why sign-in failed, so the screen can show it. */
  const fail = (reason: string, detail?: unknown) => {
    if (detail !== undefined) console.error(`GitHub sign-in failed [${reason}]`, detail);
    else console.error(`GitHub sign-in failed [${reason}]`);
    return finish(NextResponse.redirect(`${origin}/?signin_error=${encodeURIComponent(reason)}`));
  };

  const code = url.searchParams.get('code');
  const state = url.searchParams.get('state');
  const saved = store.get(GITHUB_STATE_COOKIE)?.value ?? '';
  const separator = saved.indexOf(':');
  const savedState = separator === -1 ? saved : saved.slice(0, separator);
  const returnTo = safeReturnTo(separator === -1 ? '/' : saved.slice(separator + 1));

  if (!code || !state || !savedState || state !== savedState) {
    const githubError = url.searchParams.get('error');
    return fail('state', {
      hasCode: Boolean(code),
      hasState: Boolean(state),
      hasSavedCookie: Boolean(savedState),
      stateMatches: Boolean(state && savedState && state === savedState),
      githubError,
      githubErrorDescription: url.searchParams.get('error_description'),
      origin,
      cookieNames: store.getAll().map((cookie) => cookie.name),
    });
  }

  try {
    const redirectUri = `${origin}/auth/github/callback`;
    const tokenResponse = await fetch('https://github.com/login/oauth/access_token', {
      method: 'POST',
      headers: { Accept: 'application/json', 'Content-Type': 'application/json' },
      body: JSON.stringify({
        client_id: process.env.GITHUB_CLIENT_ID,
        client_secret: process.env.GITHUB_CLIENT_SECRET,
        code,
        redirect_uri: redirectUri,
      }),
    });
    const tokenData = (await tokenResponse.json()) as {
      access_token?: string;
      error?: string;
      error_description?: string;
    };
    if (!tokenData.access_token) {
      return fail('token', {
        status: tokenResponse.status,
        error: tokenData.error,
        errorDescription: tokenData.error_description,
        redirectUri,
      });
    }

    const userResponse = await fetch('https://api.github.com/user', {
      headers: {
        Authorization: `Bearer ${tokenData.access_token}`,
        Accept: 'application/vnd.github+json',
        'User-Agent': 'todo-minimal',
      },
    });
    if (!userResponse.ok) {
      return fail('user', { status: userResponse.status });
    }

    const profile = (await userResponse.json()) as {
      id?: number | string;
      login?: string;
      name?: string | null;
      email?: string | null;
      avatar_url?: string;
    };
    if (profile.id === undefined || profile.id === null) {
      return fail('profile', { login: profile.login });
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
    return fail('error', error instanceof Error ? error.message : error);
  }
}
