'use client';

import Link from 'next/link';
import { Check, Plus } from 'lucide-react';
import { useApp } from './AppProvider';
import { PageHeader } from './PageHeader';
import { TaskCard } from './TaskCard';
import { MiniCalendar } from './MiniCalendar';
import { EmptyState, ErrorState, LoadingState } from './States';
import { dateKey, formatDueLabel, formatLongDate } from '@/lib/dates';
import type { Task } from '@/lib/task-meta';

function byDue(a: Task, b: Task): number {
  const aDue = a.dueAt ? Date.parse(a.dueAt) : Number.POSITIVE_INFINITY;
  const bDue = b.dueAt ? Date.parse(b.dueAt) : Number.POSITIVE_INFINITY;
  return aDue - bDue;
}

export function TodayView() {
  const { tasks, loading, loadError, refresh, today, todayKey } = useApp();

  if (loading || !today) {
    return (
      <>
        <PageHeader title="Today Tasks" subtitle="A quiet list for the day." />
        <LoadingState />
      </>
    );
  }

  if (loadError && tasks.length === 0) {
    return (
      <>
        <PageHeader title="Today Tasks" subtitle="A quiet list for the day." />
        <ErrorState message={loadError} onRetry={() => void refresh().catch(() => undefined)} />
      </>
    );
  }

  const todays = tasks.filter((task) => task.dueAt && dateKey(task.dueAt) === todayKey).sort(byDue);
  const overdue = tasks
    .filter((task) => task.dueAt && !task.completed && dateKey(task.dueAt) < todayKey)
    .sort(byDue);
  const done = todays.filter((task) => task.completed).length;
  const upcoming = tasks
    .filter((task) => task.dueAt && !task.completed && dateKey(task.dueAt) > todayKey)
    .sort(byDue)
    .slice(0, 3);

  return (
    <>
      <PageHeader
        title="Today Tasks"
        subtitle={formatLongDate(today)}
        right={
          todays.length > 0 ? (
            <div className="progress-note">
              <Check size={15} strokeWidth={1.8} aria-hidden="true" />
              <span>
                {done} of {todays.length} done
              </span>
            </div>
          ) : undefined
        }
      />

      <div className="today-layout">
        <div className="today-main">
          {overdue.length > 0 && (
            <section aria-labelledby="overdue-heading">
              <h2 id="overdue-heading" className="group-label">
                Overdue
              </h2>
              <div className="task-list">
                {overdue.map((task) => (
                  <TaskCard key={task.id} task={task} />
                ))}
              </div>
            </section>
          )}

          <section aria-labelledby="today-heading">
            {overdue.length > 0 && (
              <h2 id="today-heading" className="group-label">
                Today
              </h2>
            )}
            {todays.length > 0 ? (
              <div className="task-list">
                {todays.map((task) => (
                  <TaskCard key={task.id} task={task} />
                ))}
              </div>
            ) : (
              <EmptyState
                title={overdue.length > 0 ? 'Nothing else due today.' : 'A clear day.'}
                text={
                  overdue.length > 0
                    ? 'You have caught up on today’s list.'
                    : 'Add a task and give the day a little shape.'
                }
                action={
                  <Link href="/new" className="btn btn-small">
                    <Plus size={16} strokeWidth={1.6} aria-hidden="true" />
                    Add a task
                  </Link>
                }
              />
            )}
          </section>
        </div>

        <aside className="today-side">
          <MiniCalendar tasks={tasks} todayKey={todayKey} />

          <section className="side-section" aria-labelledby="upnext-heading">
            <div className="side-heading-row">
              <h2 id="upnext-heading" className="side-title">
                Coming up
              </h2>
              <Link href="/tasks" className="text-link">
                All tasks
              </Link>
            </div>
            {upcoming.length > 0 ? (
              <div className="upnext-list">
                {upcoming.map((task) => (
                  <Link key={task.id} href={`/tasks/${task.id}/edit`} className="upnext-item">
                    <span className="upnext-date">
                      {task.dueAt ? formatDueLabel(task.dueAt, todayKey).split(' · ')[0] : ''}
                    </span>
                    <span className="upnext-title">{task.title}</span>
                  </Link>
                ))}
              </div>
            ) : (
              <p className="side-empty">Nothing on the horizon yet.</p>
            )}
          </section>
        </aside>
      </div>

      <Link href="/new" className="fab" aria-label="Add a new task">
        <Plus size={28} strokeWidth={1.6} aria-hidden="true" />
      </Link>
    </>
  );
}
