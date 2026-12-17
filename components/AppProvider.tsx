'use client';

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import { dateKey } from '@/lib/dates';
import type { NewTaskData, Task, TaskPatch } from '@/lib/task-meta';

export interface ToastMessage {
  id: number;
  message: string;
  tone: 'info' | 'error';
}

interface AppContextValue {
  tasks: Task[];
  loading: boolean;
  loadError: string | null;
  today: Date | null;
  todayKey: string;
  refresh: () => Promise<void>;
  createTask: (input: NewTaskData) => Promise<Task>;
  updateTask: (id: string, patch: TaskPatch) => Promise<Task>;
  deleteTask: (id: string) => Promise<void>;
  notify: (message: string, tone?: 'info' | 'error') => void;
  toast: ToastMessage | null;
}

const AppContext = createContext<AppContextValue | null>(null);

const UNAUTHORIZED_EVENT = 'todo-unauthorized';

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, { cache: 'no-store', ...init });
  if (response.status === 401) {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(UNAUTHORIZED_EVENT));
    throw new Error('Your session ended. Please sign in again.');
  }

  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    payload = null;
  }

  if (!response.ok) {
    const message =
      payload &&
      typeof payload === 'object' &&
      'error' in payload &&
      typeof (payload as { error?: unknown }).error === 'string'
        ? (payload as { error: string }).error
        : 'Something went wrong.';
    throw new Error(message);
  }

  return payload as T;
}

function sortTasks(tasks: Task[]): Task[] {
  return [...tasks].sort((a, b) => {
    if (a.completed !== b.completed) return a.completed ? 1 : -1;
    const aDue = a.dueAt ? Date.parse(a.dueAt) : Number.POSITIVE_INFINITY;
    const bDue = b.dueAt ? Date.parse(b.dueAt) : Number.POSITIVE_INFINITY;
    if (aDue !== bDue) return aDue - bDue;
    return Date.parse(b.createdAt) - Date.parse(a.createdAt);
  });
}

export function AppProvider({
  children,
  authEnabled = false,
  signInKind = 'freebuff',
}: {
  children: ReactNode;
  authEnabled?: boolean;
  signInKind?: 'freebuff' | 'github' | 'local';
}) {
  const [tasks, setTasks] = useState<Task[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [today, setToday] = useState<Date | null>(null);
  const [toast, setToast] = useState<ToastMessage | null>(null);
  const toastTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const refresh = useCallback(async () => {
    try {
      const data = await requestJson<{ tasks: Task[] }>('/api/tasks');
      setTasks(sortTasks(data.tasks));
      setLoadError(null);
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Could not load your tasks.');
      throw error;
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh().catch(() => {
      /* The error state offers a retry. */
    });
  }, [refresh]);

  // When the sign-in session ends, send the visitor back through sign-in.
  useEffect(() => {
    if (!authEnabled) return;
    const onUnauthorized = () => {
      const target = `${window.location.pathname}${window.location.search}`;
      const signInUrl =
        signInKind === 'github'
          ? `/auth/github/login?returnTo=${encodeURIComponent(target)}`
          : `/auth/freebuff/signin?returnTo=${encodeURIComponent(target)}`;
      window.location.assign(signInUrl);
    };
    window.addEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
    return () => window.removeEventListener(UNAUTHORIZED_EVENT, onUnauthorized);
  }, [authEnabled, signInKind]);

  useEffect(() => {
    const update = () => setToday(new Date());
    update();
    const timer = window.setInterval(update, 30000);
    const onFocus = () => update();
    window.addEventListener('focus', onFocus);
    document.addEventListener('visibilitychange', onFocus);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener('focus', onFocus);
      document.removeEventListener('visibilitychange', onFocus);
    };
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimer.current) clearTimeout(toastTimer.current);
    };
  }, []);

  const notify = useCallback((message: string, tone: 'info' | 'error' = 'info') => {
    setToast({ id: Date.now(), message, tone });
    if (toastTimer.current) clearTimeout(toastTimer.current);
    toastTimer.current = setTimeout(() => setToast(null), 3400);
  }, []);

  const createTask = useCallback(async (input: NewTaskData) => {
    const data = await requestJson<{ task: Task }>('/api/tasks', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(input),
    });
    setTasks((previous) => sortTasks([...previous, data.task]));
    return data.task;
  }, []);

  const updateTask = useCallback(async (id: string, patch: TaskPatch) => {
    const data = await requestJson<{ task: Task }>(`/api/tasks/${encodeURIComponent(id)}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(patch),
    });
    setTasks((previous) => sortTasks(previous.map((task) => (task.id === data.task.id ? data.task : task))));
    return data.task;
  }, []);

  const deleteTask = useCallback(async (id: string) => {
    await requestJson<{ ok: boolean }>(`/api/tasks/${encodeURIComponent(id)}`, { method: 'DELETE' });
    setTasks((previous) => previous.filter((task) => task.id !== id));
  }, []);

  const value = useMemo<AppContextValue>(
    () => ({
      tasks,
      loading,
      loadError,
      today,
      todayKey: today ? dateKey(today) : '',
      refresh,
      createTask,
      updateTask,
      deleteTask,
      notify,
      toast,
    }),
    [tasks, loading, loadError, today, refresh, createTask, updateTask, deleteTask, notify, toast],
  );

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const context = useContext(AppContext);
  if (!context) throw new Error('useApp must be used inside AppProvider.');
  return context;
}
