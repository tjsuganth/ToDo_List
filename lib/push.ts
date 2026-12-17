import { deletePushSubscription, type PushSubscriptionRow } from './db';
import { buildReminderContent } from './reminders';
import type { Task } from './task-meta';

export function pushConfigured(): boolean {
  return Boolean(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY && process.env.VAPID_PRIVATE_KEY && process.env.VAPID_SUBJECT,
  );
}

export interface PushSendResult {
  sent: number;
  removed: number;
}

/** Sends one reminder to one owner's browser subscriptions. Expired endpoints are removed. */
export async function sendReminderPush(task: Task, subscriptions: PushSubscriptionRow[]): Promise<PushSendResult> {
  // Loaded only when Web Push is configured, so the rest of the app never needs it.
  const { sendNotification, setVapidDetails } = await import('web-push');
  setVapidDetails(
    process.env.VAPID_SUBJECT as string,
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY as string,
    process.env.VAPID_PRIVATE_KEY as string,
  );

  const content = buildReminderContent(task);
  const payload = JSON.stringify({
    title: content.title,
    body: content.body,
    tag: content.tag,
    taskId: task.id,
    url: '/',
  });

  let sent = 0;
  let removed = 0;

  await Promise.all(
    subscriptions.map(async (subscription) => {
      try {
        await sendNotification(
          {
            endpoint: subscription.endpoint,
            keys: { p256dh: subscription.p256dh, auth: subscription.auth },
          },
          payload,
          { TTL: 60 * 60, urgency: 'high' },
        );
        sent += 1;
      } catch (error) {
        const statusCode = (error as { statusCode?: number }).statusCode;
        if (statusCode === 404 || statusCode === 410) {
          await deletePushSubscription(subscription.owner_id, subscription.endpoint);
          removed += 1;
        }
      }
    }),
  );

  return { sent, removed };
}
