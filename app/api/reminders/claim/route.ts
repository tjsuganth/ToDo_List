import { NextResponse } from 'next/server';
import { getCurrentUser, isSameOrigin } from '@/lib/auth';
import { claimDueReminders } from '@/lib/db';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

/** Returns the signed-in user's due reminders once and marks them as sent. */
export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: 'This request is not allowed.' }, { status: 403, headers: NO_STORE });
  }
  const user = await getCurrentUser();
  if (!user) {
    return NextResponse.json({ error: 'Please sign in to see your reminders.' }, { status: 401, headers: NO_STORE });
  }

  try {
    const tasks = await claimDueReminders(user.sub, 10);
    return NextResponse.json({ tasks }, { headers: NO_STORE });
  } catch (error) {
    console.error('POST /api/reminders/claim failed', error);
    return NextResponse.json({ error: 'Could not check reminders.' }, { status: 500, headers: NO_STORE });
  }
}
