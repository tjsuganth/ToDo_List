import { isSameOriginRequest } from '@freebuff/auth';
import { createFreebuffNext } from '@freebuff/auth/next';

export interface SessionUser {
  /** Stable user id from the sign-in provider. All task queries are scoped by this value. */
  sub: string;
  name?: string;
  email?: string;
  picture?: string;
  /** True when the app runs locally without sign-in (single shared list). */
  local: boolean;
}

/** Which sign-in method this server uses: Freebuff on Freebuff Sites, GitHub on Vercel, none locally. */
export type SignInKind = 'freebuff' | 'github' | 'local';

const LOCAL_USER: SessionUser = { sub: 'local', local: true };
const CLOUDFLARE_CONTEXT_SYMBOL = Symbol.for('__cloudflare-context__');

export const GITHUB_SESSION_COOKIE = 'todo_session';
export const GITHUB_STATE_COOKIE = 'todo_oauth_state';
export const GITHUB_SESSION_MAX_AGE = 60 * 60 * 24 * 30; // 30 days

type FreebuffNext = ReturnType<typeof createFreebuffNext>;

let cached: FreebuffNext | null | undefined;

/** True inside the Cloudflare Worker (the live site). Local computers have no Cloudflare context. */
function runningOnCloudflare(): boolean {
  return Boolean((globalThis as Record<symbol, unknown>)[CLOUDFLARE_CONTEXT_SYMBOL]);
}

/**
 * Sign in with Freebuff is active only when the host injects FREEBUFF_CLIENT_ID and
 * APP_ORIGIN (Freebuff Sites does this on deploy).
 */
export function getFreebuffAuth(): FreebuffNext | null {
  if (cached !== undefined) return cached;

  const clientId = process.env.FREEBUFF_CLIENT_ID;
  const baseUrl = process.env.APP_ORIGIN;
  if (!clientId || !baseUrl) {
    cached = null;
    return cached;
  }

  // Only the local wrangler test uses plain http on a loopback address. The live site is https.
  const isLoopbackHttp = /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(baseUrl);

  try {
    cached = createFreebuffNext({
      clientId,
      baseUrl,
      ...(isLoopbackHttp ? { allowInsecureLocalhost: true } : {}),
    });
  } catch (error) {
    console.error('Could not set up sign-in.', error instanceof Error ? error.message : error);
    cached = null;
  }
  return cached;
}

/** GitHub sign-in is active when its OAuth app keys and a cookie signing secret are set (the Vercel setup). */
export function githubAuthEnabled(): boolean {
  return Boolean(process.env.GITHUB_CLIENT_ID && process.env.GITHUB_CLIENT_SECRET && process.env.AUTH_SECRET);
}

export function signInKind(): SignInKind {
  if (getFreebuffAuth()) return 'freebuff';
  if (githubAuthEnabled()) return 'github';
  // A hosted database (Vercel) always needs sign-in, even before the GitHub keys are added.
  if (process.env.TURSO_DATABASE_URL) return 'github';
  return 'local';
}

export function authEnabled(): boolean {
  return signInKind() !== 'local';
}

/**
 * Address the visitor used to reach this site, from the Host headers.
 * Vercel sets x-forwarded-host and x-forwarded-proto; a local run has Host only.
 */
function getRequestOrigin(request: Request): string {
  const first = (value: string | null) => value?.split(',')[0]?.trim() || '';
  const host = first(request.headers.get('x-forwarded-host')) || first(request.headers.get('host'));
  const proto =
    first(request.headers.get('x-forwarded-proto')) || new URL(request.url).protocol.replace(':', '');
  return host ? `${proto}://${host}` : new URL(request.url).origin;
}

/** Public address of this site. APP_ORIGIN wins on Freebuff Sites; otherwise it comes from the request. */
export function getAppOrigin(request: Request): string {
  return process.env.APP_ORIGIN ?? getRequestOrigin(request);
}

function base64UrlEncode(bytes: Uint8Array): string {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

function base64UrlDecode(value: string): Uint8Array | null {
  try {
    const padded = value.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(padded);
    const bytes = new Uint8Array(binary.length);
    for (let index = 0; index < binary.length; index += 1) bytes[index] = binary.charCodeAt(index);
    return bytes;
  } catch {
    return null;
  }
}

async function hmacKey(): Promise<CryptoKey> {
  const secret = new TextEncoder().encode(process.env.AUTH_SECRET as string);
  return crypto.subtle.importKey('raw', secret, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

interface GithubSessionPayload {
  uid: string;
  name?: string;
  email?: string;
  picture?: string;
  /** Expiry time in seconds since the Unix epoch. */
  exp: number;
}

/** Signs a small session token for the cookie. Only its holder can read the user id, and only this server can create it. */
export async function createGithubSessionToken(user: {
  uid: string;
  name?: string;
  email?: string;
  picture?: string;
}): Promise<string> {
  const payload: GithubSessionPayload = {
    ...user,
    exp: Math.floor(Date.now() / 1000) + GITHUB_SESSION_MAX_AGE,
  };
  const body = base64UrlEncode(new TextEncoder().encode(JSON.stringify(payload)));
  const signature = await crypto.subtle.sign('HMAC', await hmacKey(), new TextEncoder().encode(body));
  return `${body}.${base64UrlEncode(new Uint8Array(signature))}`;
}

async function readGithubSessionToken(token: string | undefined): Promise<SessionUser | null> {
  if (!token) return null;
  const [body, signature] = token.split('.');
  if (!body || !signature) return null;

  const signatureBytes = base64UrlDecode(signature);
  const bodyBytes = base64UrlDecode(body);
  if (!signatureBytes || !bodyBytes) return null;

  try {
    const valid = await crypto.subtle.verify(
      'HMAC',
      await hmacKey(),
      signatureBytes as unknown as BufferSource,
      bodyBytes as unknown as BufferSource,
    );
    if (!valid) return null;

    const payload = JSON.parse(new TextDecoder().decode(bodyBytes)) as GithubSessionPayload;
    if (typeof payload.uid !== 'string' || typeof payload.exp !== 'number') return null;
    if (payload.exp <= Math.floor(Date.now() / 1000)) return null;

    return {
      sub: `gh:${payload.uid}`,
      name: payload.name,
      email: payload.email,
      picture: payload.picture,
      local: false,
    };
  } catch {
    return null;
  }
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const auth = getFreebuffAuth();
  if (auth) {
    try {
      const user = await auth.getUser();
      if (!user) return null;
      return {
        sub: user.sub,
        name: user.name,
        email: user.email,
        picture: user.picture,
        local: false,
      };
    } catch (error) {
      console.error('Could not read the sign-in session.', error instanceof Error ? error.message : error);
      return null;
    }
  }

  if (githubAuthEnabled()) {
    try {
      const { cookies } = await import('next/headers');
      const store = await cookies();
      return await readGithubSessionToken(store.get(GITHUB_SESSION_COOKIE)?.value);
    } catch (error) {
      console.error('Could not read the sign-in session.', error instanceof Error ? error.message : error);
      return null;
    }
  }

  // Fail closed on a hosted site: never share one list when sign-in is not configured.
  if (runningOnCloudflare() || process.env.TURSO_DATABASE_URL) {
    console.error('Sign-in is not configured. Add GITHUB_CLIENT_ID, GITHUB_CLIENT_SECRET and AUTH_SECRET.');
    return null;
  }
  return LOCAL_USER;
}

/** State-changing requests must come from this site. */
export function isSameOrigin(request: Request): boolean {
  const origin = process.env.APP_ORIGIN;
  if (origin) return isSameOriginRequest(request, origin);

  // No fixed origin (local run or Vercel): compare with the host this request came to.
  const expected = getRequestOrigin(request);
  const requestOrigin = request.headers.get('origin');
  if (requestOrigin) return requestOrigin === expected;

  const referer = request.headers.get('referer');
  if (referer) {
    try {
      return new URL(referer).origin === expected;
    } catch {
      return false;
    }
  }
  return false;
}
