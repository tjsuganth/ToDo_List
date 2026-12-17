import { dateKey, formatDueLabel } from './dates';
import type { Task } from './task-meta';

export const SNOOZE_MINUTES = 10;

export interface ReminderContent {
  title: string;
  body: string;
  tag: string;
}

type ReminderTask = Pick<Task, 'id' | 'title' | 'description' | 'priority' | 'dueAt'>;

/** Builds the text used by both in-app reminder cards and service worker notifications. */
export function buildReminderContent(task: ReminderTask, now: Date = new Date()): ReminderContent {
  const parts: string[] = [];
  const description = task.description.trim().replace(/\s+/g, ' ');
  if (description) {
    parts.push(description.length > 110 ? `${description.slice(0, 107)}...` : description);
  }
  if (task.dueAt) parts.push(`Due ${formatDueLabel(task.dueAt, dateKey(now))}`);
  if (task.priority === 'high') parts.push('High priority');

  return {
    title: task.title,
    body: parts.join(' · ') || 'It is time for this task.',
    tag: `task-${task.id}`,
  };
}

export function nextSnoozeTime(minutes: number = SNOOZE_MINUTES, from: Date = new Date()): string {
  return new Date(from.getTime() + minutes * 60 * 1000).toISOString();
}
