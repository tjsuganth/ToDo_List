'use client';

import Link from 'next/link';
import { useMemo, useState } from 'react';
import { Plus, Search, X } from 'lucide-react';
import { useApp } from './AppProvider';
import { PageHeader } from './PageHeader';
import { TaskCard } from './TaskCard';
import { ConfirmDialog } from './ConfirmDialog';
import { EmptyState, ErrorState, LoadingState } from './States';
import {
  CATEGORY_IDS,
  CATEGORY_LABELS,
  PRIORITY_IDS,
  PRIORITY_LABELS,
  type Task,
} from '@/lib/task-meta';

type Tab = 'all' | 'pending' | 'completed';

const TABS: { id: Tab; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'pending', label: 'Pending' },
  { id: 'completed', label: 'Completed' },
];

function sortForList(a: Task, b: Task): number {
  if (a.completed !== b.completed) return a.completed ? 1 : -1;
  const aDue = a.dueAt ? Date.parse(a.dueAt) : Number.POSITIVE_INFINITY;
  const bDue = b.dueAt ? Date.parse(b.dueAt) : Number.POSITIVE_INFINITY;
  if (aDue !== bDue) return aDue - bDue;
  return Date.parse(b.createdAt) - Date.parse(a.createdAt);
}

export function TasksView() {
  const { tasks, loading, loadError, refresh, deleteTask, notify } = useApp();
  const [tab, setTab] = useState<Tab>('all');
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState('all');
  const [priority, setPriority] = useState('all');
  const [deleting, setDeleting] = useState<Task | null>(null);
  const [deleteBusy, setDeleteBusy] = useState(false);

  const counts = useMemo(
    () => ({
      all: tasks.length,
      pending: tasks.filter((task) => !task.completed).length,
      completed: tasks.filter((task) => task.completed).length,
    }),
    [tasks],
  );

  const filtered = useMemo(() => {
    const search = query.trim().toLowerCase();
    return tasks
      .filter((task) => {
        if (tab === 'pending' && task.completed) return false;
        if (tab === 'completed' && !task.completed) return false;
        if (category !== 'all' && task.category !== category) return false;
        if (priority !== 'all' && task.priority !== priority) return false;
        if (
          search &&
          !task.title.toLowerCase().includes(search) &&
          !task.description.toLowerCase().includes(search)
        ) {
          return false;
        }
        return true;
      })
      .sort(sortForList);
  }, [tasks, tab, query, category, priority]);

  const hasFilters = Boolean(query.trim() || category !== 'all' || priority !== 'all' || tab !== 'all');
  const pending = filtered.filter((task) => !task.completed);
  const completed = filtered.filter((task) => task.completed);

  function clearFilters() {
    setTab('all');
    setQuery('');
    setCategory('all');
    setPriority('all');
  }

  async function confirmDelete() {
    if (!deleting) return;
    setDeleteBusy(true);
    try {
      await deleteTask(deleting.id);
      notify('Task deleted.');
      setDeleting(null);
    } catch (error) {
      notify(error instanceof Error ? error.message : 'Could not delete the task.', 'error');
    } finally {
      setDeleteBusy(false);
    }
  }

  if (loading) {
    return (
      <>
        <PageHeader title="All Tasks" subtitle="Everything in one quiet place." />
        <LoadingState />
      </>
    );
  }

  if (loadError && tasks.length === 0) {
    return (
      <>
        <PageHeader title="All Tasks" subtitle="Everything in one quiet place." />
        <ErrorState message={loadError} onRetry={() => void refresh().catch(() => undefined)} />
      </>
    );
  }

  return (
    <>
      <PageHeader
        title="All Tasks"
        subtitle="Everything in one quiet place."
        right={
          <Link href="/new" className="btn btn-small">
            <Plus size={16} strokeWidth={1.6} aria-hidden="true" />
            New task
          </Link>
        }
      />

      <div className="tasks-toolbar">
        <div className="tabs" role="group" aria-label="Filter by status">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              className="tab-btn"
              aria-pressed={tab === item.id}
              onClick={() => setTab(item.id)}
            >
              {item.label}
              <span className="tab-count">{counts[item.id]}</span>
            </button>
          ))}
        </div>

        <div className="filter-row">
          <div className="search-wrap">
            <Search size={18} strokeWidth={1.6} aria-hidden="true" />
            <label className="sr-only" htmlFor="task-search">
              Search tasks
            </label>
            <input
              id="task-search"
              className="input search-input"
              type="search"
              placeholder="Search tasks..."
              value={query}
              onChange={(event) => setQuery(event.target.value)}
            />
            {query && (
              <button type="button" className="search-clear" aria-label="Clear search" onClick={() => setQuery('')}>
                <X size={17} strokeWidth={1.6} aria-hidden="true" />
              </button>
            )}
          </div>

          <div>
            <label className="sr-only" htmlFor="category-filter">
              Filter by category
            </label>
            <select
              id="category-filter"
              className="input select"
              value={category}
              onChange={(event) => setCategory(event.target.value)}
            >
              <option value="all">All categories</option>
              {CATEGORY_IDS.map((id) => (
                <option key={id} value={id}>
                  {CATEGORY_LABELS[id]}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="sr-only" htmlFor="priority-filter">
              Filter by priority
            </label>
            <select
              id="priority-filter"
              className="input select"
              value={priority}
              onChange={(event) => setPriority(event.target.value)}
            >
              <option value="all">All priorities</option>
              {PRIORITY_IDS.map((id) => (
                <option key={id} value={id}>
                  {PRIORITY_LABELS[id]}
                </option>
              ))}
            </select>
          </div>
        </div>
      </div>

      <div className="results-meta">
        <span>
          {filtered.length} {filtered.length === 1 ? 'task' : 'tasks'}
          {tab !== 'all' ? ` · ${tab}` : ''}
        </span>
        {hasFilters && (
          <button type="button" className="text-link-btn" onClick={clearFilters}>
            Clear filters
          </button>
        )}
      </div>

      {filtered.length === 0 ? (
        <EmptyState
          title={tasks.length === 0 ? 'Your list is empty.' : 'No tasks match.'}
          text={
            tasks.length === 0
              ? 'Start with one small thing.'
              : 'Try a different search or clear the filters.'
          }
          action={
            tasks.length === 0 ? (
              <Link href="/new" className="btn btn-small">
                <Plus size={16} strokeWidth={1.6} aria-hidden="true" />
                Add a task
              </Link>
            ) : (
              <button type="button" className="btn btn-small" onClick={clearFilters}>
                Clear filters
              </button>
            )
          }
        />
      ) : (
        <>
          {pending.length > 0 && (
            <section aria-labelledby="pending-heading">
              <h2 id="pending-heading" className="group-label">
                Pending <span className="group-count">{pending.length}</span>
              </h2>
              <div className="task-list">
                {pending.map((task) => (
                  <TaskCard key={task.id} task={task} manage showDescription onDelete={setDeleting} />
                ))}
              </div>
            </section>
          )}

          {completed.length > 0 && (
            <section aria-labelledby="completed-heading" className={pending.length > 0 ? 'section-gap' : ''}>
              <h2 id="completed-heading" className="group-label">
                Completed <span className="group-count">{completed.length}</span>
              </h2>
              <div className="task-list">
                {completed.map((task) => (
                  <TaskCard key={task.id} task={task} manage showDescription onDelete={setDeleting} />
                ))}
              </div>
            </section>
          )}
        </>
      )}

      <ConfirmDialog
        open={Boolean(deleting)}
        title="Delete this task?"
        message={deleting ? `“${deleting.title}” will be removed for good.` : 'This task will be removed for good.'}
        confirmLabel="Delete task"
        busy={deleteBusy}
        onConfirm={() => void confirmDelete()}
        onCancel={() => {
          if (!deleteBusy) setDeleting(null);
        }}
      />
    </>
  );
}
