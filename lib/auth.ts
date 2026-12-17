import { isSameOriginRequest } from '@freebuff/auth';
import { createFreebuffNext } from '@freebuff/auth/next';

export interface SessionUser {
  /** Stable user id from Freebuff. All task queries are scoped by this value. */
  sub: string;
  name?: string;
  email?: string;
  picture?: string;
  /** True when the app runs locally without sign-in (single shared list). */
  local: boolean;
}

const LOCAL_USER: SessionUser = { sub: 'local', local: true };
const CLOUDFLARE_CONTEXT_SYMBOL = Symbol.for('__cloudflare-context__');

type FreebuffNext = ReturnType<typeof createFreebuffNext>;

let cached: FreebuffNext | null | undefined;

/** True inside the Cloudflare Worker (the live site). Local computers have no Cloudflare context. */
function runningOnCloudflare(): boolean {
  return Boolean((globalThis as Record<symbol, unknown>)[CLOUDFLARE_CONTEXT_SYMBOL]);
}

/**
 * Sign in with Freebuff is active only when the host injects FREEBUFF_CLIENT_ID and
 * APP_ORIGIN (the live site does this on deploy). Local runs stay single-user.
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

export function authEnabled(): boolean {
  return getFreebuffAuth() !== null;
}

export async function getCurrentUser(): Promise<SessionUser | null> {
  const auth = getFreebuffAuth();
  if (!auth) {
    // Fail closed on the live site: never share one list when sign-in is not configured.
    if (runningOnCloudflare()) {
      console.error('Sign-in is not configured. FREEBUFF_CLIENT_ID and APP_ORIGIN are required.');
      return null;
    }
    return LOCAL_USER;
  }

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

/** State-changing requests must come from this site. Local mode has no fixed origin. */
export function isSameOrigin(request: Request): boolean {
  const origin = process.env.APP_ORIGIN;
  if (!origin) return true;
  return isSameOriginRequest(request, origin);
}
