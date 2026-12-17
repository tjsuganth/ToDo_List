import { NextResponse } from 'next/server';
import { claimDueReminders, listPushOwners, listPushSubscriptions } from '@/lib/db';
import { pushConfigured, sendReminderPush } from '@/lib/push';

export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';

const NO_STORE = { 'Cache-Control': 'private, no-store' };

/**
 * Background Web Push sender. Point a cron job at this route every minute with
 * "Authorization: Bearer $CRON_SECRET". It does nothing until VAPID keys are set.
 * Each user's reminders go only to that user's own browser subscriptions.
 */
export async function POST(request: Request) {
  if (!pushConfigured()) {
    return NextResponse.json(
      { error: 'Web Push is not configured. Set NEXT_PUBLIC_VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY and VAPID_SUBJECT.' },
      { status: 503, headers: NO_STORE },
    );
  }

  const secret = process.env.CRON_SECRET;
  if (!secret) {
    return NextResponse.json(
      { error: 'Set CRON_SECRET before calling the push dispatcher.' },
      { status: 503, headers: NO_STORE },
    );
  }

  const authorization = request.headers.get('authorization');
  const headerSecret = request.headers.get('x-cron-secret');
  if (authorization !== `Bearer ${secret}` && headerSecret !== secret) {
    return NextResponse.json({ error: 'Unauthorized.' }, { status: 401, headers: NO_STORE });
  }

  try {
    const owners = await listPushOwners();
    if (owners.length === 0) {
      return NextResponse.json({ ok: true, claimed: 0, sent: 0, removed: 0 }, { headers: NO_STORE });
    }

    let claimed = 0;
    let sent = 0;
    let removed = 0;

    for (const owner of owners) {
      const subscriptions = await listPushSubscriptions(owner);
      if (subscriptions.length === 0) continue;

      const dueTasks = await claimDueReminders(owner, 20);
      for (const task of dueTasks) {
        claimed += 1;
        const result = await sendReminderPush(task, subscriptions);
        sent += result.sent;
        removed += result.removed;
      }
    }

    return NextResponse.json({ ok: true, claimed, sent, removed }, { headers: NO_STORE });
  } catch (error) {
    console.error('POST /api/push/dispatch failed', error);
    return NextResponse.json({ error: 'Could not dispatch push reminders.' }, { status: 500, headers: NO_STORE });
  }
}
