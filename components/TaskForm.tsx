'use client';

import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useEffect, useState, type FormEvent } from 'react';
import { BellRing, Check, CircleAlert, Clock, Trash2 } from 'lucide-react';
import { useApp } from './AppProvider';
import { PageHeader } from './PageHeader';
import { CATEGORY_ICONS, CategoryIcon } from './CategoryIcon';
import { ConfirmDialog } from './ConfirmDialog';
import { EmptyState, ErrorState, LoadingState } from './States';
import { useNotificationPermission } from '@/lib/use-notifications';
import type { PermissionState } from '@/lib/notifications';
import {
  addDays,
  combineLocalDateTime,
  dateKey,
  defaultDueTime,
  formatDueLabel,
  parseDateKey,
  splitLocalDateTime,
  subtractMinutes,
} from '@/lib/dates';
import {
  CATEGORY_IDS,
  CATEGORY_LABELS,
  DESCRIPTION_MAX_LENGTH,
  PRIORITY_IDS,
  PRIORITY_LABELS,
  TITLE_MAX_LENGTH,
  type CategoryId,
  type NewTaskData,
  type Priority,
  type Task,
  type TaskPatch,
} from '@/lib/task-meta';

interface TaskFormProps {
  mode: 'create' | 'edit';
  taskId?: string;
  initialDate?: string;
}

interface FormState {
  title: string;
  description: string;
  category: CategoryId;
  priority: Priority;
  dueDate: string;
  dueTime: string;
  reminderDate: string;
  reminderTime: string;
}

type FieldErrorKey = 'title' | 'due' | 'reminder' | 'form';
type Errors = Partial<Record<FieldErrorKey, string>>;

function makeEmptyForm(todayKey: string, now: Date, initialDate?: string): FormState {
  const requested = parseDateKey(initialDate ?? '');
  const dueDate = requested ? dateKey(requested) : todayKey;
  const dueTime = dueDate === todayKey ? defaultDueTime(todayKey, now) : '09:00';
  return {
    title: '',
    description: '',
    category: 'personal',
    priority: 'medium',
    dueDate,
    dueTime,
    reminderDate: '',
    reminderTime: '',
  };
}

function formFromTask(task: Task): FormState {
  const due = splitLocalDateTime(task.dueAt);
  const reminder = splitLocalDateTime(task.reminderAt);
  return {
    title: task.title,
    description: task.description,
    category: task.category,
    priority: task.priority,
    dueDate: due.date,
    dueTime: due.time,
    reminderDate: reminder.date,
    reminderTime: reminder.time,
  };
}

function PriorityBars({ level }: { level: Priority }) {
  const active = level === 'low' ? 1 : level === 'medium' ? 2 : 3;
  return (
    <span className="priority-bars" aria-hidden="true">
      {[0, 1, 2].map((index) => (
        <span
          key={index}
          className={index < active ? 'on' : ''}
          style={{ height: `${6 + index * 4}px` }}
        />
      ))}
    </span>
  );
}

function PreviewCard({ form, todayKey }: { form: FormState; todayKey: string }) {
  const dueAt = form.dueDate && form.dueTime ? combineLocalDateTime(form.dueDate, form.dueTime) : null;
  const dueLabel = dueAt ? formatDueLabel(dueAt, todayKey) : '';
  const title = form.title.trim();
  const showPriority = form.priority === 'high';

  return (
    <div className="task-card preview-card" aria-hidden="true">
      <span className="check-btn" />
      <div className="task-body">
        <span className={`task-title${title ? '' : ' is-placeholder'}`}>{title || 'Your task title'}</span>
        {(dueLabel || showPriority) && (
          <div className="task-meta">
            {dueLabel && (
              <span className="meta-item">
                <Clock size={13} strokeWidth={1.6} />
                {dueLabel}
              </span>
            )}
            {showPriority && <span className="meta-priority">High priority</span>}
          </div>
        )}
      </div>
      <span className="task-icon">
        <CategoryIcon category={form.category} size={23} />
      </span>
    </div>
  );
}

function ReminderHint({
  permission,
  busy,
  onEnable,
}: {
  permission: PermissionState | null;
  busy: boolean;
  onEnable: () => void;
}) {
  if (permission === 'granted') {
    return (
      <p className="field-hint">
        <BellRing size={15} strokeWidth={1.6} aria-hidden="true" />
        Browser reminders are on.
      </p>
    );
  }
  if (permission === 'denied') {
    return <p className="field-hint">Notifications are blocked in your browser settings.</p>;
  }
  if (permission === 'unsupported') {
    return <p className="field-hint">This browser does not support notifications.</p>;
  }

  return (
    <div className="reminder-hint">
      <p>Allow browser notifications to get a nudge when this reminder is due.</p>
      <button
        type="button"
        className="btn btn-small"
        onClick={onEnable}
        disabled={busy || permission === null}
      >
        {busy ? 'Asking...' : 'Enable notifications'}
      </button>
    </div>
  );
}

export function TaskForm({ mode, taskId, initialDate }: TaskFormProps) {
  const {
    tasks,
    loading,
    loadError,
    refresh,
    today,
    todayKey,
    createTask,
    updateTask,
    deleteTask,
    notify,
  } = useApp();
  const router = useRouter();
  const { permission, request } = useNotificationPermission();

  const [form, setForm] = useState<FormState | null>(null);
  const [initial, setInitial] = useState<FormState | null>(null);
  const [notFound, setNotFound] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [submitting, setSubmitting] = useState(false);
  const [permissionBusy, setPermissionBusy] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const task = mode === 'edit' && taskId ? tasks.find((item) => item.id === taskId) ?? null : null;

  useEffect(() => {
    if (form || !today) return;

    if (mode === 'create') {
      const next = makeEmptyForm(todayKey, today, initialDate);
      setForm(next);
      setInitial(next);
      return;
    }

    if (loading) return;
    if (loadError && tasks.length === 0) return;
    if (!task) {
      setNotFound(true);
      return;
    }

    const next = formFromTask(task);
    setForm(next);
    setInitial(next);
  }, [form, today, mode, loading, loadError, tasks.length, task, todayKey, initialDate]);

  function updateField<K extends keyof FormState>(key: K, value: FormState[K]) {
    setForm((previous) => (previous ? { ...previous, [key]: value } : previous));
    setErrors((previous) => {
      const next = { ...previous };
      if (key === 'title') delete next.title;
      if (key === 'dueDate' || key === 'dueTime') delete next.due;
      if (key === 'reminderDate' || key === 'reminderTime') delete next.reminder;
      delete next.form;
      return next;
    });
  }

  function handleDueDateChange(value: string) {
    setForm((previous) => {
      if (!previous) return previous;
      return {
        ...previous,
        dueDate: value,
        dueTime: value ? previous.dueTime || '09:00' : '',
      };
    });
    setErrors((previous) => ({ ...previous, due: undefined, form: undefined }));
  }

  function quickDue(daysFromToday: number) {
    if (!today) return;
    const key = dateKey(addDays(today, daysFromToday));
    setForm((previous) => {
      if (!previous) return previous;
      const nextTime = previous.dueTime || (daysFromToday === 0 ? defaultDueTime(todayKey, today) : '09:00');
      return { ...previous, dueDate: key, dueTime: nextTime };
    });
    setErrors((previous) => ({ ...previous, due: undefined, form: undefined }));
  }

  function clearDue() {
    setForm((previous) => (previous ? { ...previous, dueDate: '', dueTime: '' } : previous));
    setErrors((previous) => ({ ...previous, due: undefined, form: undefined }));
  }

  function applyReminderPreset(minutesBefore: number) {
    if (!form) return;
    if (!form.dueDate || !form.dueTime) {
      setErrors((previous) => ({ ...previous, reminder: 'Set a due date and time first.' }));
      return;
    }

    const dueAt = combineLocalDateTime(form.dueDate, form.dueTime);
    if (!dueAt) {
      setErrors((previous) => ({ ...previous, reminder: 'The due date is not valid.' }));
      return;
    }

    const reminderAt = minutesBefore === 0 ? dueAt : subtractMinutes(dueAt, minutesBefore);
    if (Date.parse(reminderAt) <= Date.now()) {
      setErrors((previous) => ({ ...previous, reminder: 'That reminder time is already in the past.' }));
      return;
    }

    const parts = splitLocalDateTime(reminderAt);
    setForm((previous) =>
      previous ? { ...previous, reminderDate: parts.date, reminderTime: parts.time } : previous,
    );
    setErrors((previous) => ({ ...previous, reminder: undefined, form: undefined }));
  }

  function clearReminder() {
    setForm((previous) => (previous ? { ...previous, reminderDate: '', reminderTime: '' } : previous));
    setErrors((previous) => ({ ...previous, reminder: undefined, form: undefined }));
  }

  async function handlePermission() {
    if (permissionBusy) return;
    setPermissionBusy(true);
    const next = await request();
    setPermissionBusy(false);
    if (next === 'granted') notify('Browser reminders are on.');
    else if (next === 'denied') notify('Notifications were blocked. You can allow them in browser settings.', 'error');
    else if (next === 'unsupported') notify('This browser does not support notifications.', 'error');
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!form || submitting) return;

    const nextErrors: Errors = {};
    const title = form.title.trim();

    if (!title) nextErrors.title = 'Give your task a title.';
    if (form.dueDate && !form.dueTime) nextErrors.due = 'Add a due time, or clear the due date.';
    if (!form.dueDate && form.dueTime) nextErrors.due = 'Add a due date, or clear the due time.';
    if (form.reminderDate && !form.reminderTime) nextErrors.reminder = 'Add a reminder time.';
    if (!form.reminderDate && form.reminderTime) nextErrors.reminder = 'Add a reminder date.';

    let dueAt: string | null = null;
    let reminderAt: string | null = null;

    if (form.dueDate && form.dueTime) {
      dueAt = combineLocalDateTime(form.dueDate, form.dueTime);
      if (!dueAt) nextErrors.due = 'That due date is not valid.';
    }

    if (form.reminderDate && form.reminderTime) {
      reminderAt = combineLocalDateTime(form.reminderDate, form.reminderTime);
      if (!reminderAt) nextErrors.reminder = 'That reminder date is not valid.';
    }

    if (reminderAt && Date.parse(reminderAt) <= Date.now()) {
      const unchanged =
        mode === 'edit' &&
        initial !== null &&
        initial.reminderDate === form.reminderDate &&
        initial.reminderTime === form.reminderTime;
      if (!unchanged) nextErrors.reminder = 'Choose a reminder time in the future.';
    }

    if (Object.keys(nextErrors).length > 0) {
      setErrors(nextErrors);
      return;
    }

    setErrors({});
    setSubmitting(true);

    try {
      if (mode === 'create') {
        const input: NewTaskData = {
          title,
          description: form.description.trim(),
          category: form.category,
          priority: form.priority,
          dueAt,
          reminderAt,
        };
        await createTask(input);
        notify('Task added.');
        const target = dueAt && dateKey(new Date(dueAt)) === todayKey ? '/' : '/tasks';
        router.push(target);
      } else if (taskId) {
        const patch: TaskPatch = {
          title,
          description: form.description.trim(),
          category: form.category,
          priority: form.priority,
          dueAt,
        };
        const reminderChanged =
          !initial ||
          initial.reminderDate !== form.reminderDate ||
          initial.reminderTime !== form.reminderTime;
        if (reminderChanged) patch.reminderAt = reminderAt;

        await updateTask(taskId, patch);
        notify('Task updated.');
        router.push('/tasks');
      }
    } catch (error) {
      setErrors({ form: error instanceof Error ? error.message : 'Could not save the task.' });
    } finally {
      setSubmitting(false);
    }
  }

  async function handleDelete() {
    if (!taskId || deleteBusy) return;
    setDeleteBusy(true);
    try {
      await deleteTask(taskId);
      notify('Task deleted.');
      setDeleteOpen(false);
      router.push('/tasks');
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not delete the task.', 'error');
    } finally {
      setDeleteBusy(false);
    }
  }

  if (mode === 'edit' && loadError && tasks.length === 0) {
    return (
      <>
        <PageHeader title="Edit Task" backHref="/tasks" backLabel="All tasks" />
        <ErrorState message={loadError} onRetry={() => void refresh().catch(() => undefined)} />
      </>
    );
  }

  if (notFound) {
    return (
      <>
        <PageHeader title="Edit Task" backHref="/tasks" backLabel="All tasks" />
        <EmptyState
          title="This task is gone."
          text="It may have been deleted from another tab."
          action={
            <Link href="/tasks" className="btn btn-small">
              Back to all tasks
            </Link>
          }
        />
      </>
    );
  }

  if (!form || !today) {
    return (
      <>
        <PageHeader
          title={mode === 'create' ? 'New Task' : 'Edit Task'}
          backHref={mode === 'create' ? '/' : '/tasks'}
          backLabel={mode === 'create' ? 'Today' : 'All tasks'}
        />
        <LoadingState />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title={mode === 'create' ? 'New Task' : 'Edit Task'}
        subtitle={mode === 'create' ? 'A small thing, written down.' : 'Change the details, or let it go.'}
        backHref={mode === 'create' ? '/' : '/tasks'}
        backLabel={mode === 'create' ? 'Today' : 'All tasks'}
      />

      <form className="task-form" onSubmit={(event) => void handleSubmit(event)} noValidate>
        <div className="form-layout">
          <div className="form-main">
            {errors.form && (
              <div className="form-alert" role="alert">
                <CircleAlert size={18} strokeWidth={1.6} aria-hidden="true" />
                <span>{errors.form}</span>
              </div>
            )}

            <div className="field">
              <label className="field-label" htmlFor="task-title">
                Title
              </label>
              <input
                id="task-title"
                className="input"
                type="text"
                value={form.title}
                onChange={(event) => updateField('title', event.target.value)}
                placeholder="What needs doing?"
                maxLength={TITLE_MAX_LENGTH}
                autoComplete="off"
                aria-invalid={Boolean(errors.title)}
                aria-describedby={errors.title ? 'task-title-error' : undefined}
              />
              {errors.title && (
                <p className="field-error" id="task-title-error">
                  {errors.title}
                </p>
              )}
            </div>

            <div className="field">
              <label className="field-label" htmlFor="task-description">
                Description <span className="field-note">optional</span>
              </label>
              <textarea
                id="task-description"
                className="textarea"
                value={form.description}
                onChange={(event) => updateField('description', event.target.value)}
                placeholder="A few details, if they help."
                rows={4}
                maxLength={DESCRIPTION_MAX_LENGTH}
              />
            </div>

            <fieldset className="field-group">
              <legend className="field-label">
                Category <span className="field-note">— add to list</span>
              </legend>
              <div className="category-grid">
                {CATEGORY_IDS.map((id) => {
                  const Icon = CATEGORY_ICONS[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      className="category-btn"
                      aria-pressed={form.category === id}
                      aria-label={CATEGORY_LABELS[id]}
                      onClick={() => updateField('category', id)}
                    >
                      <span className="category-circle">
                        <Icon size={25} strokeWidth={1.5} aria-hidden="true" />
                      </span>
                      <span>{CATEGORY_LABELS[id]}</span>
                    </button>
                  );
                })}
              </div>
            </fieldset>

            <fieldset className="field-group">
              <legend className="field-label">Priority</legend>
              <div className="priority-options">
                {PRIORITY_IDS.map((priority) => (
                  <button
                    key={priority}
                    type="button"
                    className="priority-btn"
                    aria-pressed={form.priority === priority}
                    onClick={() => updateField('priority', priority)}
                  >
                    <PriorityBars level={priority} />
                    <span>{PRIORITY_LABELS[priority]}</span>
                  </button>
                ))}
              </div>
            </fieldset>

            <div className="field-group">
              <div className="date-grid">
                <div className="field">
                  <label className="field-label" htmlFor="due-date">
                    Due date
                  </label>
                  <input
                    id="due-date"
                    className="input"
                    type="date"
                    value={form.dueDate}
                    onChange={(event) => handleDueDateChange(event.target.value)}
                    aria-invalid={Boolean(errors.due)}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="due-time">
                    Due time
                  </label>
                  <input
                    id="due-time"
                    className="input"
                    type="time"
                    value={form.dueTime}
                    onChange={(event) => updateField('dueTime', event.target.value)}
                    disabled={!form.dueDate}
                    aria-invalid={Boolean(errors.due)}
                  />
                </div>
              </div>
              <div className="chip-row">
                <button type="button" className="chip-btn" onClick={() => quickDue(0)}>
                  Today
                </button>
                <button type="button" className="chip-btn" onClick={() => quickDue(1)}>
                  Tomorrow
                </button>
                {form.dueDate && (
                  <button type="button" className="chip-btn" onClick={clearDue}>
                    Clear date
                  </button>
                )}
              </div>
              {errors.due && <p className="field-error">{errors.due}</p>}
            </div>

            <div className="field-group">
              <div className="date-grid">
                <div className="field">
                  <label className="field-label" htmlFor="reminder-date">
                    Reminder date <span className="field-note">optional</span>
                  </label>
                  <input
                    id="reminder-date"
                    className="input"
                    type="date"
                    value={form.reminderDate}
                    onChange={(event) => updateField('reminderDate', event.target.value)}
                    aria-invalid={Boolean(errors.reminder)}
                  />
                </div>
                <div className="field">
                  <label className="field-label" htmlFor="reminder-time">
                    Reminder time
                  </label>
                  <input
                    id="reminder-time"
                    className="input"
                    type="time"
                    value={form.reminderTime}
                    onChange={(event) => updateField('reminderTime', event.target.value)}
                    disabled={!form.reminderDate}
                    aria-invalid={Boolean(errors.reminder)}
                  />
                </div>
              </div>
              <div className="chip-row">
                <button type="button" className="chip-btn" onClick={() => applyReminderPreset(0)}>
                  At due time
                </button>
                <button type="button" className="chip-btn" onClick={() => applyReminderPreset(10)}>
                  10 min before
                </button>
                <button type="button" className="chip-btn" onClick={() => applyReminderPreset(60)}>
                  1 hour before
                </button>
                {form.reminderDate && (
                  <button type="button" className="chip-btn" onClick={clearReminder}>
                    Clear reminder
                  </button>
                )}
              </div>
              {errors.reminder && <p className="field-error">{errors.reminder}</p>}
              <ReminderHint
                permission={permission}
                busy={permissionBusy}
                onEnable={() => void handlePermission()}
              />
            </div>

            <div className="form-actions">
              <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
                {submitting ? 'Saving...' : mode === 'create' ? 'Save Task' : 'Save Changes'}
              </button>
              <div className="form-secondary">
                <Link href={mode === 'create' ? '/' : '/tasks'} className="text-link">
                  Cancel
                </Link>
                {mode === 'edit' && (
                  <button
                    type="button"
                    className="text-link-btn danger-text"
                    onClick={() => setDeleteOpen(true)}
                  >
                    <Trash2 size={15} strokeWidth={1.6} aria-hidden="true" />
                    Delete task
                  </button>
                )}
              </div>
            </div>
          </div>

          <aside className="form-aside" aria-label="Task preview">
            <p className="eyebrow">Preview</p>
            <PreviewCard form={form} todayKey={todayKey} />
            <div className="aside-note">
              <div className="aside-note-head">
                <BellRing size={17} strokeWidth={1.5} aria-hidden="true" />
                <h2>Reminders</h2>
              </div>
              <p>
                Keep this tab open to get a browser reminder. When it appears, snooze it for 10 minutes
                or dismiss it.
              </p>
            </div>
          </aside>
        </div>
      </form>

      <ConfirmDialog
        open={deleteOpen}
        title="Delete this task?"
        message={form.title.trim() ? `“${form.title.trim()}” will be removed for good.` : 'This task will be removed for good.'}
        confirmLabel="Delete task"
        busy={deleteBusy}
        onConfirm={() => void handleDelete()}
        onCancel={() => {
          if (!deleteBusy) setDeleteOpen(false);
        }}
      />
    </>
  );
}
