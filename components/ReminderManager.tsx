'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { BellRing, X } from 'lucide-react';
import { useApp } from './AppProvider';
import { useNotificationPermission } from '@/lib/use-notifications';
import { registerServiceWorker } from '@/lib/notifications';
import { buildReminderContent, nextSnoozeTime, SNOOZE_MINUTES } from '@/lib/reminders';
import type { Task } from '@/lib/task-meta';

interface ActiveReminder {
  task: Task;
  body: string;
}

async function closeNotification(taskId: string): Promise<void> {
  if (!('serviceWorker' in navigator)) return;
  try {
    const registration = await navigator.serviceWorker.getRegistration();
    const notifications = await registration?.getNotifications({ tag: `task-${taskId}` });
    notifications?.forEach((notification) => notification.close());
  } catch {
    /* Closing an OS notification is best effort. */
  }
}

export function ReminderManager() {
  const { refresh, updateTask, notify } = useApp();
  const { permission } = useNotificationPermission();
  const [active, setActive] = useState<ActiveReminder[]>([]);
  const polling = useRef(false);
  const permissionRef = useRef(permission);

  useEffect(() => {
    permissionRef.current = permission;
  }, [permission]);

  useEffect(() => {
    void registerServiceWorker();
  }, []);

  const poll = useCallback(async () => {
    if (polling.current || permissionRef.current !== 'granted') return;
    polling.current = true;

    try {
      const response = await fetch('/api/reminders/claim', { method: 'POST', cache: 'no-store' });
      if (!response.ok) return;

      const data = (await response.json()) as { tasks?: Task[] };
      const due = data.tasks ?? [];
      if (due.length === 0) return;

      let registration: ServiceWorkerRegistration | null = null;
      try {
        registration = await Promise.race([
          navigator.serviceWorker.ready,
          new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
        ]);
      } catch {
        registration = null;
      }

      for (const task of due) {
        const content = buildReminderContent(task);
        const options: NotificationOptions & { actions: { action: string; title: string }[] } = {
          body: content.body,
          icon: '/icon-192.png',
          badge: '/icon-192.png',
          tag: content.tag,
          data: { taskId: task.id, url: '/' },
          actions: [
            { action: 'snooze', title: 'Snooze 10 min' },
            { action: 'dismiss', title: 'Dismiss' },
          ],
        };

        try {
          if (registration?.showNotification) {
            await registration.showNotification(content.title, options);
          } else if ('Notification' in window) {
            new Notification(content.title, options);
          }
        } catch {
          try {
            if ('Notification' in window) new Notification(content.title, options);
          } catch {
            /* The in-app reminder card still appears below. */
          }
        }
      }

      setActive((previous) => {
        const next = new Map(previous.map((item) => [item.task.id, item]));
        due.forEach((task) => next.set(task.id, { task, body: buildReminderContent(task).body }));
        return Array.from(next.values());
      });

      await refresh();
    } catch {
      /* Offline or a transient error: try again on the next tick. */
    } finally {
      polling.current = false;
    }
  }, [refresh]);

  useEffect(() => {
    if (permission !== 'granted') return;

    void registerServiceWorker();
    void poll();
    const timer = window.setInterval(() => void poll(), 20000);
    const onFocus = () => void poll();
    const onVisibility = () => {
      if (document.visibilityState === 'visible') void poll();
    };

    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [permission, poll]);

  useEffect(() => {
    if (!('serviceWorker' in navigator)) return;

    const onMessage = (event: MessageEvent) => {
      if (event.data?.type === 'reminder-snoozed') {
        setActive((previous) => previous.filter((item) => item.task.id !== event.data.taskId));
        void refresh();
      }
    };

    navigator.serviceWorker.addEventListener('message', onMessage);
    return () => navigator.serviceWorker.removeEventListener('message', onMessage);
  }, [refresh]);

  function dismiss(taskId: string) {
    setActive((previous) => previous.filter((item) => item.task.id !== taskId));
    void closeNotification(taskId);
  }

  async function snooze(taskId: string) {
    try {
      await updateTask(taskId, { reminderAt: nextSnoozeTime(), remindedAt: null });
      setActive((previous) => previous.filter((item) => item.task.id !== taskId));
      void closeNotification(taskId);
      notify(`Snoozed for ${SNOOZE_MINUTES} minutes.`);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not snooze the reminder.', 'error');
    }
  }

  if (active.length === 0) return null;

  return (
    <div className="reminder-stack" aria-live="polite">
      {active.map(({ task, body }) => (
        <section className="reminder-toast" key={task.id} aria-label={`Reminder: ${task.title}`}>
          <div className="reminder-toast-head">
            <BellRing size={16} strokeWidth={1.5} aria-hidden="true" />
            <span>Reminder</span>
            <button
              type="button"
              className="reminder-close"
              aria-label="Dismiss reminder"
              onClick={() => dismiss(task.id)}
            >
              <X size={16} strokeWidth={1.6} />
            </button>
          </div>
          <h2 className="reminder-toast-title">{task.title}</h2>
          <p className="reminder-toast-body">{body}</p>
          <div className="reminder-toast-actions">
            <button type="button" className="btn btn-small" onClick={() => void snooze(task.id)}>
              Snooze 10 min
            </button>
            <button type="button" className="btn btn-small btn-ghost" onClick={() => dismiss(task.id)}>
              Dismiss
            </button>
          </div>
        </section>
      ))}
    </div>
  );
}
