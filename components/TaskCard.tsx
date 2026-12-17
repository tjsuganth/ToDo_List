'use client';

import Link from 'next/link';
import { useState } from 'react';
import { Bell, Check, Clock, Pencil, Trash2 } from 'lucide-react';
import { useApp } from './AppProvider';
import { CategoryIcon } from './CategoryIcon';
import { dateKey, formatDueLabel, formatTime } from '@/lib/dates';
import type { Task } from '@/lib/task-meta';

interface TaskCardProps {
  task: Task;
  manage?: boolean;
  onDelete?: (task: Task) => void;
  showDescription?: boolean;
}

export function TaskCard({ task, manage = false, onDelete, showDescription = false }: TaskCardProps) {
  const { updateTask, notify, todayKey } = useApp();
  const [busy, setBusy] = useState(false);

  const overdue = Boolean(!task.completed && task.dueAt && todayKey && dateKey(task.dueAt) < todayKey);
  const dueLabel = task.dueAt ? formatDueLabel(task.dueAt, todayKey) : '';
  const hasMeta = Boolean(task.dueAt || task.reminderAt || (task.priority === 'high' && !task.completed));

  async function handleToggle() {
    if (busy) return;
    setBusy(true);
    try {
      await updateTask(task.id, { completed: !task.completed });
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not update the task.', 'error');
    } finally {
      setBusy(false);
    }
  }

  return (
    <article className={`task-card${task.completed ? ' is-done' : ''}`}>
      <button
        type="button"
        className="check-btn"
        aria-pressed={task.completed}
        aria-label={task.completed ? `Mark ${task.title} as not done` : `Mark ${task.title} as done`}
        onClick={() => void handleToggle()}
        disabled={busy}
      >
        {task.completed && <Check size={17} strokeWidth={2.2} aria-hidden="true" />}
      </button>

      <div className="task-body">
        <Link href={`/tasks/${task.id}/edit`} className="task-title">
          {task.title}
        </Link>

        {hasMeta && (
          <div className="task-meta">
            {task.dueAt && (
              <span className={`meta-item${overdue ? ' meta-overdue' : ''}`}>
                <Clock size={13} strokeWidth={1.6} aria-hidden="true" />
                {overdue ? `Overdue · ${dueLabel}` : dueLabel}
              </span>
            )}
            {task.priority === 'high' && !task.completed && <span className="meta-priority">High priority</span>}
            {task.reminderAt && !task.completed && (
              <span className="meta-item">
                <Bell size={13} strokeWidth={1.6} aria-hidden="true" />
                {formatTime(task.reminderAt)}
              </span>
            )}
          </div>
        )}

        {showDescription && task.description && <p className="task-description">{task.description}</p>}
      </div>

      {manage ? (
        <div className="task-manage">
          <Link href={`/tasks/${task.id}/edit`} className="icon-btn" aria-label={`Edit ${task.title}`}>
            <Pencil size={17} strokeWidth={1.5} aria-hidden="true" />
          </Link>
          <button
            type="button"
            className="icon-btn danger"
            aria-label={`Delete ${task.title}`}
            onClick={() => onDelete?.(task)}
          >
            <Trash2 size={17} strokeWidth={1.5} aria-hidden="true" />
          </button>
        </div>
      ) : (
        <span className="task-icon" aria-hidden="true">
          <CategoryIcon category={task.category} size={23} />
        </span>
      )}
    </article>
  );
}
