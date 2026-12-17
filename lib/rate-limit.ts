import { NextResponse } from 'next/server';
import { consumeWriteAllowance } from './db';

/** Changes one user may make in a minute. Normal use is far below this. */
export const WRITES_PER_MINUTE = 30;
/** Changes one user may make in a UTC day. Keeps one account from using up the database quota. */
export const WRITES_PER_DAY = 300;

const NO_STORE = { 'Cache-Control': 'private, no-store' };

/**
 * Returns a 429 response when the user has made too many changes.
 * Call this after the origin and sign-in checks have passed.
 */
export async function rateLimitWrites(ownerId: string): Promise<NextResponse | null> {
  try {
    const { allowed, retryAfter } = await consumeWriteAllowance(ownerId, WRITES_PER_MINUTE, WRITES_PER_DAY);
    if (allowed) return null;

    return NextResponse.json(
      { error: 'Too many changes. Please wait a moment and try again.' },
      { status: 429, headers: { ...NO_STORE, 'Retry-After': String(retryAfter) } },
    );
  } catch (error) {
    // If the counter cannot be read, let the write try on its own. A database fault will show there.
    console.error('Rate limit check failed', error);
    return null;
  }
}
