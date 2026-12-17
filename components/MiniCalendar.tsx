'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import {
  dateKey,
  formatMonthYear,
  monthGrid,
  parseDateKey,
  WEEKDAYS_SHORT,
} from '@/lib/dates';
import type { Task } from '@/lib/task-meta';

interface MiniCalendarProps {
  tasks: Task[];
  todayKey: string;
}

export function MiniCalendar({ tasks, todayKey }: MiniCalendarProps) {
  const today = parseDateKey(todayKey) ?? new Date();
  const [view, setView] = useState({ year: today.getFullYear(), month: today.getMonth() });

  const cells = monthGrid(view.year, view.month);
  const counts = new Map<string, number>();
  tasks.forEach((task) => {
    if (!task.dueAt) return;
    const key = dateKey(task.dueAt);
    counts.set(key, (counts.get(key) ?? 0) + 1);
  });

  const ahead = tasks.filter(
    (task) => task.dueAt && !task.completed && dateKey(task.dueAt) >= todayKey,
  ).length;

  function moveMonth(delta: number) {
    setView((current) => {
      const next = new Date(current.year, current.month + delta, 1);
      return { year: next.getFullYear(), month: next.getMonth() };
    });
  }

  return (
    <section className="mini-cal" aria-label="Mini calendar">
      <div className="mini-head">
        <h2 className="mini-title">{formatMonthYear(new Date(view.year, view.month, 1))}</h2>
        <div className="mini-nav">
          <button type="button" aria-label="Previous month" onClick={() => moveMonth(-1)}>
            <ChevronLeft size={16} strokeWidth={1.6} />
          </button>
          <button type="button" aria-label="Next month" onClick={() => moveMonth(1)}>
            <ChevronRight size={16} strokeWidth={1.6} />
          </button>
        </div>
      </div>

      <div className="mini-weekdays" aria-hidden="true">
        {WEEKDAYS_SHORT.map((day, index) => (
          <span key={index} className="mini-weekday">
            {day.slice(0, 1)}
          </span>
        ))}
      </div>

      <div className="mini-grid">
        {cells.map((cell) => {
          const count = counts.get(cell.key) ?? 0;
          const isToday = cell.key === todayKey;
          return (
            <Link
              key={cell.key}
              href={`/calendar?date=${cell.key}`}
              className={`mini-day${cell.inMonth ? '' : ' is-outside'}${isToday ? ' is-today' : ''}`}
              aria-label={`${cell.key}${count ? `, ${count} task${count === 1 ? '' : 's'}` : ''}`}
            >
              <span className="mini-num">{cell.day}</span>
              {count > 0 && (
                <span className="mini-dots" aria-hidden="true">
                  {Array.from({ length: Math.min(count, 3) }).map((_, index) => (
                    <span key={index} className="mini-dot" />
                  ))}
                </span>
              )}
            </Link>
          );
        })}
      </div>

      <div className="mini-foot">
        <Link href="/calendar" className="text-link">
          Open calendar
        </Link>
        <span className="mini-hint">{ahead} ahead</span>
      </div>
    </section>
  );
}
