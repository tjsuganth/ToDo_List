import { NextResponse } from 'next/server';
import { getCurrentUser, isSameOrigin } from '@/lib/auth';
import { deletePushSubscription, savePushSubscription } from '@/lib/db';
import { rateLimitWrites } from '@/lib/rate-limit';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

function isNonEmptyString(value: unknown): value is string {
  return typeof value === 'string' && value.trim().length > 0;
}

/** Stores a browser Push API subscription for the signed-in user's future reminders. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'This request is not allowed.' }, { status: 403, headers: NO_STORE });
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Please sign in to turn on reminders.' }, { status: 401, headers: NO_STORE });
  }

  const limited = await rateLimitWrites(user.sub);
  if (limited) return limited;

  try {
    const body = (await request.json()) as {
      subscription?: { endpoint?: unknown; keys?: { p256dh?: unknown; auth?: unknown } };
    };
    const subscription = body?.subscription;
    const endpoint = subscription?.endpoint;
    const p256dh = subscription?.keys?.p256dh;
    const auth = subscription?.keys?.auth;

    if (
      !isNonEmptyString(endpoint) ||
      !endpoint.startsWith('https://') ||
      endpoint.length > 2048 ||
      !isNonEmptyString(p256dh) ||
      !isNonEmptyString(auth)
    ) {
      return NextResponse.json({ error: 'A valid push subscription is required.' }, { status: 400, headers: NO_STORE });
    }

    await savePushSubscription(user.sub, endpoint, p256dh, auth);
    return NextResponse.json({ ok: true }, { status: 201, headers: NO_STORE });
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400, headers: NO_STORE });
  }
}

export async function DELETE(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'This request is not allowed.' }, { status: 403, headers: NO_STORE });
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Please sign in to change reminders.' }, { status: 401, headers: NO_STORE });
  }

  const limited = await rateLimitWrites(user.sub);
  if (limited) return limited;

  const { searchParams } = new URL(request.url);
  let endpoint = searchParams.get('endpoint');

  if (!endpoint) {
    try {
      const body = (await request.json()) as { endpoint?: unknown };
      if (typeof body?.endpoint === 'string') endpoint = body.endpoint;
    } catch {
      endpoint = null;
    }
  }

  if (!endpoint) return NextResponse.json({ error: 'An endpoint is required.' }, { status: 400, headers: NO_STORE });
  await deletePushSubscription(user.sub, endpoint);
  return NextResponse.json({ ok: true }, { headers: NO_STORE });
}
