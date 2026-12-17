'use client';

import Link from 'next/link';
import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { useApp } from './AppProvider';
import { PageHeader } from './PageHeader';
import { TaskCard } from './TaskCard';
import { EmptyState, ErrorState, LoadingState } from './States';
import {
  dateKey,
  formatDayHeading,
  formatMonthYear,
  monthGrid,
  parseDateKey,
  WEEKDAYS_SHORT,
} from '@/lib/dates';
import type { Task } from '@/lib/task-meta';

interface CalendarViewProps {
  initialDate?: string;
}

function sortDayTasks(a: Task, b: Task): number {
  if (a.completed !== b.completed) return a.completed ? 1 : -1;
  return (a.dueAt ?? '').localeCompare(b.dueAt ?? '');
}

export function CalendarView({ initialDate }: CalendarViewProps) {
  const { tasks, loading, loadError, refresh, today, todayKey } = useApp();
  const [cursor, setCursor] = useState<{ year: number; month: number } | null>(null);
  const [selectedKey, setSelectedKey] = useState('');

  useEffect(() => {
    if (!today) return;
    const requested = parseDateKey(initialDate ?? '');
    const start = requested ?? today;
    setCursor((current) => current ?? { year: start.getFullYear(), month: start.getMonth() });
    setSelectedKey((current) => current || dateKey(start));
  }, [today, initialDate]);

  const tasksByDay = useMemo(() => {
    const map = new Map<string, Task[]>();
    tasks.forEach((task) => {
      if (!task.dueAt) return;
      const key = dateKey(task.dueAt);
      const list = map.get(key) ?? [];
      list.push(task);
      map.set(key, list);
    });
    map.forEach((list) => list.sort(sortDayTasks));
    return map;
  }, [tasks]);

  if (loading || !today || !cursor) {
    return (
      <>
        <PageHeader title="Calendar" subtitle="See the month at a glance." />
        <LoadingState />
      </>
    );
  }

  if (loadError && tasks.length === 0) {
    return (
      <>
        <PageHeader title="Calendar" subtitle="See the month at a glance." />
        <ErrorState message={loadError} onRetry={() => void refresh().catch(() => undefined)} />
      </>
    );
  }

  const cells = monthGrid(cursor.year, cursor.month);
  const selectedTasks = tasksByDay.get(selectedKey) ?? [];
  const monthLabel = formatMonthYear(new Date(cursor.year, cursor.month, 1));

  function moveMonth(delta: number) {
    if (!cursor) return;
    const next = new Date(cursor.year, cursor.month + delta, 1);
    setCursor({ year: next.getFullYear(), month: next.getMonth() });
    const selectedDate = parseDateKey(selectedKey);
    if (
      !selectedDate ||
      selectedDate.getMonth() !== next.getMonth() ||
      selectedDate.getFullYear() !== next.getFullYear()
    ) {
      setSelectedKey(dateKey(next));
    }
  }

  function goToday() {
    if (!today) return;
    setCursor({ year: today.getFullYear(), month: today.getMonth() });
    setSelectedKey(todayKey);
  }

  return (
    <>
      <PageHeader title="Calendar" subtitle="See the month at a glance." />

      <div className="calendar-layout">
        <section className="calendar-panel" aria-label="Monthly calendar">
          <div className="cal-toolbar">
            <h2 className="cal-month">{monthLabel}</h2>
            <div className="cal-controls">
              <button type="button" className="cal-today-btn" onClick={goToday}>
                Today
              </button>
              <button type="button" className="cal-nav-btn" aria-label="Previous month" onClick={() => moveMonth(-1)}>
                <ChevronLeft size={18} strokeWidth={1.6} aria-hidden="true" />
              </button>
              <button type="button" className="cal-nav-btn" aria-label="Next month" onClick={() => moveMonth(1)}>
                <ChevronRight size={18} strokeWidth={1.6} aria-hidden="true" />
              </button>
            </div>
          </div>

          <div className="cal-weekdays" aria-hidden="true">
            {WEEKDAYS_SHORT.map((day) => (
              <span key={day} className="cal-weekday">
                {day}
              </span>
            ))}
          </div>

          <div className="cal-grid" role="group" aria-label={monthLabel}>
            {cells.map((cell) => {
              const dayTasks = tasksByDay.get(cell.key) ?? [];
              const count = dayTasks.length;
              const isSelected = cell.key === selectedKey;
              const isToday = cell.key === todayKey;
              return (
                <button
                  key={cell.key}
                  type="button"
                  className={`cal-cell${cell.inMonth ? '' : ' is-outside'}${isSelected ? ' is-selected' : ''}${isToday ? ' is-today' : ''}`}
                  aria-pressed={isSelected}
                  aria-label={`${formatDayHeading(cell.key)}${count ? `, ${count} task${count === 1 ? '' : 's'}` : ''}`}
                  onClick={() => setSelectedKey(cell.key)}
                >
                  <span className="cal-date">{cell.day}</span>
                  {count > 0 && (
                    <span className="cal-chips" aria-hidden="true">
                      {dayTasks.slice(0, 2).map((task) => (
                        <span key={task.id} className={`cal-chip${task.completed ? ' is-done' : ''}`}>
                          {task.title}
                        </span>
                      ))}
                      {count > 2 && <span className="cal-more">+{count - 2} more</span>}
                    </span>
                  )}
                  {count > 0 && (
                    <span className="cal-dots" aria-hidden="true">
                      {dayTasks.slice(0, 3).map((task) => (
                        <span key={task.id} className={`cal-dot${task.completed ? ' is-done' : ''}`} />
                      ))}
                      {count > 3 && <span className="cal-more">+{count - 3}</span>}
                    </span>
                  )}
                </button>
              );
            })}
          </div>
        </section>

        <aside className="agenda-panel" aria-labelledby="agenda-heading">
          <div className="agenda-head">
            <div>
              <p className="eyebrow">Selected day</p>
              <h2 id="agenda-heading" className="agenda-date">
                {formatDayHeading(selectedKey)}
              </h2>
            </div>
            <span className="agenda-count">
              {selectedTasks.length} {selectedTasks.length === 1 ? 'task' : 'tasks'}
            </span>
          </div>

          {selectedTasks.length > 0 ? (
            <div className="task-list agenda-list">
              {selectedTasks.map((task) => (
                <TaskCard key={task.id} task={task} />
              ))}
            </div>
          ) : (
            <EmptyState
              compact
              title="Nothing planned."
              text="This day is open."
              action={
                <Link href={`/new?date=${selectedKey}`} className="btn btn-small">
                  <Plus size={16} strokeWidth={1.6} aria-hidden="true" />
                  Add a task
                </Link>
              }
            />
          )}

          {selectedTasks.length > 0 && (
            <Link href={`/new?date=${selectedKey}`} className="btn btn-block agenda-add">
              <Plus size={16} strokeWidth={1.6} aria-hidden="true" />
              Add a task on this day
            </Link>
          )}
        </aside>
      </div>
    </>
  );
}
