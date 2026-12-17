/* Service worker for reminders. It handles Web Push while the app is closed and notification clicks. */
const APP_URL = '/';
const SNOOZE_MINUTES = 10;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

function showReminder(payload) {
  const title = payload.title || 'Task reminder';
  const taskId = payload.taskId || null;
  const options = {
    body: payload.body || 'It is time for this task.',
    icon: '/icon-192.png',
    badge: '/icon-192.png',
    tag: payload.tag || (taskId ? `task-${taskId}` : 'task-reminder'),
    renotify: true,
    data: { taskId, url: payload.url || APP_URL },
    actions: taskId
      ? [
          { action: 'snooze', title: 'Snooze 10 min' },
          { action: 'dismiss', title: 'Dismiss' },
        ]
      : [],
  };
  return self.registration.showNotification(title, options);
}

self.addEventListener('push', (event) => {
  let payload = {};
  try {
    payload = event.data ? event.data.json() : {};
  } catch {
    payload = { title: 'Task reminder', body: event.data ? event.data.text() : '' };
  }
  event.waitUntil(showReminder(payload));
});

async function notifyClients(message) {
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  clients.forEach((client) => client.postMessage(message));
}

async function snoozeReminder(taskId) {
  const reminderAt = new Date(Date.now() + SNOOZE_MINUTES * 60 * 1000).toISOString();
  await fetch(`/api/tasks/${encodeURIComponent(taskId)}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ reminderAt, remindedAt: null }),
  });
  await notifyClients({ type: 'reminder-snoozed', taskId, minutes: SNOOZE_MINUTES });
}

async function openApp(url) {
  const target = new URL(url || APP_URL, self.location.origin).href;
  const clients = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  for (const client of clients) {
    if ('focus' in client) {
      await client.focus();
      if ('navigate' in client && client.url !== target) {
        try {
          await client.navigate(target);
        } catch {
          /* The open client stays usable even if navigation is blocked. */
        }
      }
      return;
    }
  }
  if (self.clients.openWindow) await self.clients.openWindow(target);
}

self.addEventListener('notificationclick', (event) => {
  const action = event.action;
  const data = event.notification.data || {};
  event.notification.close();

  if (action === 'dismiss') return;

  if (action === 'snooze' && data.taskId) {
    event.waitUntil(
      snoozeReminder(data.taskId).catch(() => {
        /* The in-app reminder stays available if the snooze request fails. */
      }),
    );
    return;
  }

  event.waitUntil(openApp(data.url));
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') self.skipWaiting();
});
