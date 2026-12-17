import { randomUUID } from 'node:crypto';
import { createClient, type Client, type InValue } from '@libsql/client/web';
import {
  CATEGORY_IDS,
  PRIORITY_IDS,
  type CategoryId,
  type NewTaskData,
  type Priority,
  type Task,
  type TaskPatch,
} from './task-meta';

interface TaskRow {
  id: string;
  owner_id: string;
  title: string;
  description: string;
  category: string;
  priority: string;
  due_at: string | null;
  reminder_at: string | null;
  reminded_at: string | null;
  completed: number;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface PushSubscriptionRow {
  endpoint: string;
  owner_id: string;
  p256dh: string;
  auth: string;
  created_at: string;
}

interface RateLimitRow {
  owner_id: string;
  window_start: number;
  window_count: number;
  day_start: number;
  day_count: number;
}

export interface WriteAllowance {
  allowed: boolean;
  /** Seconds until the user may try again when allowed is false. */
  retryAfter: number;
}

/** Owner id used by local runs (no sign-in) and by sample data. */
export const LOCAL_OWNER_ID = 'local';

/**
 * Small async query layer shared by the three backends:
 * - Cloudflare D1 when the app runs live on Freebuff Sites (Cloudflare Workers).
 * - Turso (libSQL) when TURSO_DATABASE_URL is set (the Vercel setup).
 * - A local SQLite file (better-sqlite3) when the app runs on a normal computer.
 *
 * Every task and push subscription row belongs to an owner (the signed-in user's id).
 */
interface PreparedStatement {
  bind(...values: unknown[]): PreparedStatement;
  all<T>(): Promise<T[]>;
  first<T>(): Promise<T | null>;
  run(): Promise<number>;
}

interface SqlDatabase {
  prepare(sql: string): PreparedStatement;
}

interface D1PreparedStatementLike {
  bind(...values: unknown[]): D1PreparedStatementLike;
  all<T = unknown>(): Promise<{ results: T[] }>;
  first<T = unknown>(): Promise<T | null>;
  run(): Promise<{ meta?: { changes?: number } }>;
}

interface D1DatabaseLike {
  prepare(sql: string): D1PreparedStatementLike;
}

interface SqliteStatementLike {
  all(...params: unknown[]): unknown[];
  get(...params: unknown[]): unknown;
  run(...params: unknown[]): { changes: number };
}

interface SqliteDatabaseLike {
  prepare(sql: string): SqliteStatementLike;
  pragma(source: string): unknown;
}

declare global {
  // Keeps one local SQLite connection across hot reloads in development.
  var __minimalTodoLocalDb: Promise<SqlDatabase> | undefined;
  // Runs the schema setup once per worker isolate (or dev server process).
  var __minimalTodoCloudflareReady: Promise<unknown> | undefined;
  // One Turso client per server instance, with its schema setup.
  var __minimalTodoTurso: { client: Client; ready: Promise<unknown> } | undefined;
}

const TABLE_STATEMENTS = [
  `CREATE TABLE IF NOT EXISTS tasks (
    id TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL DEFAULT 'local',
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    category TEXT NOT NULL DEFAULT 'personal',
    priority TEXT NOT NULL DEFAULT 'medium',
    due_at TEXT,
    reminder_at TEXT,
    reminded_at TEXT,
    completed INTEGER NOT NULL DEFAULT 0,
    completed_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS push_subscriptions (
    endpoint TEXT PRIMARY KEY,
    owner_id TEXT NOT NULL DEFAULT 'local',
    p256dh TEXT NOT NULL,
    auth TEXT NOT NULL,
    created_at TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS meta (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  )`,
  `CREATE TABLE IF NOT EXISTS rate_limits (
    owner_id TEXT PRIMARY KEY,
    window_start INTEGER NOT NULL,
    window_count INTEGER NOT NULL,
    day_start INTEGER NOT NULL,
    day_count INTEGER NOT NULL
  )`,
];

// Added after the tables exist so databases created before sign-in keep their data.
const COLUMN_MIGRATIONS = [
  { table: 'tasks', column: 'owner_id', definition: "TEXT NOT NULL DEFAULT 'local'" },
  { table: 'push_subscriptions', column: 'owner_id', definition: "TEXT NOT NULL DEFAULT 'local'" },
];

const INDEX_STATEMENTS = [
  'CREATE INDEX IF NOT EXISTS idx_tasks_due_at ON tasks(due_at)',
  'CREATE INDEX IF NOT EXISTS idx_tasks_reminder_at ON tasks(reminder_at)',
  'CREATE INDEX IF NOT EXISTS idx_tasks_completed ON tasks(completed)',
  'CREATE INDEX IF NOT EXISTS idx_tasks_owner ON tasks(owner_id)',
  'CREATE INDEX IF NOT EXISTS idx_push_owner ON push_subscriptions(owner_id)',
];

const SORT_SQL = `
  ORDER BY completed ASC,
           CASE WHEN due_at IS NULL THEN 1 ELSE 0 END ASC,
           due_at ASC,
           created_at DESC
`;

const CLOUDFLARE_CONTEXT_SYMBOL = Symbol.for('__cloudflare-context__');

function toTask(row: TaskRow): Task {
  const category = (CATEGORY_IDS as readonly string[]).includes(row.category)
    ? (row.category as CategoryId)
    : 'personal';
  const priority = (PRIORITY_IDS as readonly string[]).includes(row.priority)
    ? (row.priority as Priority)
    : 'medium';

  return {
    id: row.id,
    title: row.title,
    description: row.description,
    category,
    priority,
    dueAt: row.due_at,
    reminderAt: row.reminder_at,
    remindedAt: row.reminded_at,
    completed: row.completed === 1,
    completedAt: row.completed_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function fromD1(d1: D1DatabaseLike): SqlDatabase {
  const wrap = (statement: D1PreparedStatementLike): PreparedStatement => ({
    bind: (...values) => wrap(statement.bind(...values)),
    all: async <T>() => (await statement.all<T>()).results,
    first: async <T>() => (await statement.first<T>()) ?? null,
    run: async () => (await statement.run()).meta?.changes ?? 0,
  });

  return {
    prepare: (sql) => wrap(d1.prepare(sql)),
  };
}

function fromLibsql(client: Client): SqlDatabase {
  const run = (sql: string, params: unknown[]) => client.execute({ sql, args: params as InValue[] });

  const wrap = (sql: string, params: unknown[]): PreparedStatement => ({
    bind: (...values) => wrap(sql, [...params, ...values]),
    all: async <T>() => (await run(sql, params)).rows as unknown as T[],
    first: async <T>() => ((await run(sql, params)).rows[0] as unknown as T | undefined) ?? null,
    run: async () => (await run(sql, params)).rowsAffected,
  });

  return {
    prepare: (sql) => wrap(sql, []),
  };
}

function fromSqlite(db: SqliteDatabaseLike): SqlDatabase {
  const wrap = (statement: SqliteStatementLike, params: unknown[]): PreparedStatement => ({
    bind: (...values) => wrap(statement, values),
    all: async <T>() => statement.all(...params) as T[],
    first: async <T>() => ((statement.get(...params) as T | undefined) ?? null),
    run: async () => statement.run(...params).changes,
  });

  return {
    prepare: (sql) => wrap(db.prepare(sql), []),
  };
}

function cloudflareD1(): D1DatabaseLike | null {
  const context = (globalThis as Record<symbol, unknown>)[CLOUDFLARE_CONTEXT_SYMBOL] as
    | { env?: { DB?: D1DatabaseLike } }
    | undefined;
  const db = context?.env?.DB;
  return db && typeof db.prepare === 'function' ? db : null;
}

async function ensureColumn(
  db: SqlDatabase,
  migration: { table: string; column: string; definition: string },
): Promise<void> {
  const columns = await db.prepare(`PRAGMA table_info(${migration.table})`).all<{ name: string }>();
  if (columns.some((row) => row.name === migration.column)) return;

  try {
    await db
      .prepare(`ALTER TABLE ${migration.table} ADD COLUMN ${migration.column} ${migration.definition}`)
      .run();
  } catch (error) {
    // Another worker may have added the column at the same moment.
    const again = await db.prepare(`PRAGMA table_info(${migration.table})`).all<{ name: string }>();
    if (!again.some((row) => row.name === migration.column)) throw error;
  }
}

async function seedIfNeeded(db: SqlDatabase): Promise<void> {
  // Claim the seed atomically so two workers never insert the samples twice.
  const claimed = await db
    .prepare('INSERT OR IGNORE INTO meta (key, value) VALUES (?, ?)')
    .bind('seeded', new Date().toISOString())
    .run();
  if (claimed === 0) return;

  const count = await db.prepare('SELECT COUNT(*) AS count FROM tasks').first<{ count: number }>();
  if ((count?.count ?? 0) > 0) return;

  const now = new Date();
  const at = (minutesFromNow: number) =>
    new Date(now.getTime() + minutesFromNow * 60 * 1000).toISOString();

  const samples = [
    {
      title: 'Call Ali',
      description: 'Catch up and ask how the new apartment is going.',
      category: 'personal',
      priority: 'medium',
      dueOffset: 45,
      reminderOffset: 35,
      completed: false,
    },
    {
      title: 'Check my work emails',
      description: '',
      category: 'work',
      priority: 'medium',
      dueOffset: 120,
      reminderOffset: null,
      completed: false,
    },
    {
      title: 'Morning yoga',
      description: '',
      category: 'fitness',
      priority: 'low',
      dueOffset: -120,
      reminderOffset: null,
      completed: true,
    },
    {
      title: 'Book flights to Canada',
      description: 'Compare direct flights for the first week of next month.',
      category: 'travel',
      priority: 'high',
      dueOffset: 210,
      reminderOffset: 150,
      completed: false,
    },
    {
      title: 'Buy groceries for the week',
      description: 'Oats, coffee, lemons, spinach, pasta and tomatoes.',
      category: 'shopping',
      priority: 'medium',
      dueOffset: 26 * 60,
      reminderOffset: null,
      completed: false,
    },
    {
      title: 'Finish reading chapter four',
      description: '',
      category: 'reading',
      priority: 'low',
      dueOffset: 3 * 24 * 60,
      reminderOffset: null,
      completed: false,
    },
    {
      title: 'Draft the project proposal',
      description: 'Outline the scope, milestones and budget.',
      category: 'work',
      priority: 'high',
      dueOffset: 5 * 24 * 60,
      reminderOffset: 4 * 24 * 60,
      completed: false,
    },
  ];

  // Sample tasks belong to LOCAL_OWNER_ID (the default), so signed-in users start with an empty list.
  const insert = db.prepare(
    `INSERT INTO tasks (
      id, title, description, category, priority, due_at, reminder_at, reminded_at,
      completed, completed_at, created_at, updated_at
    ) VALUES (?, ?, ?, ?, ?, ?, ?, NULL, ?, ?, ?, ?)`,
  );

  for (const [index, sample] of samples.entries()) {
    const createdAt = new Date(now.getTime() - (samples.length - index) * 60000).toISOString();
    await insert
      .bind(
        randomUUID(),
        sample.title,
        sample.description,
        sample.category,
        sample.priority,
        at(sample.dueOffset),
        sample.reminderOffset === null ? null : at(sample.reminderOffset),
        sample.completed ? 1 : 0,
        sample.completed ? at(-60) : null,
        createdAt,
        createdAt,
      )
      .run();
  }
}

async function prepareDatabase(db: SqlDatabase): Promise<SqlDatabase> {
  for (const statement of TABLE_STATEMENTS) {
    // D1 runs exec() line by line, so each statement goes through prepare() instead.
    await db.prepare(statement).run();
  }
  for (const migration of COLUMN_MIGRATIONS) {
    await ensureColumn(db, migration);
  }
  for (const statement of INDEX_STATEMENTS) {
    await db.prepare(statement).run();
  }
  await seedIfNeeded(db);
  return db;
}

async function openLocalDatabase(): Promise<SqlDatabase> {
  const { default: Database } = await import('better-sqlite3');
  const fs = await import('node:fs');
  const path = await import('node:path');

  const configuredPath = process.env.DATABASE_PATH;
  const dbPath = configuredPath
    ? path.resolve(/* turbopackIgnore: true */ process.cwd(), configuredPath)
    : path.join(process.cwd(), 'data', 'tasks.db');
  fs.mkdirSync(path.dirname(dbPath), { recursive: true });

  const db = new Database(dbPath);
  db.pragma('journal_mode = WAL');
  db.pragma('busy_timeout = 5000');
  return prepareDatabase(fromSqlite(db));
}

function tursoClient(): { client: Client; ready: Promise<unknown> } | null {
  const url = process.env.TURSO_DATABASE_URL;
  if (!url) return null;

  if (!globalThis.__minimalTodoTurso) {
    const client = createClient({ url, authToken: process.env.TURSO_AUTH_TOKEN });
    const ready = prepareDatabase(fromLibsql(client));
    const entry = { client, ready };
    globalThis.__minimalTodoTurso = entry;
    ready.catch(() => {
      if (globalThis.__minimalTodoTurso === entry) globalThis.__minimalTodoTurso = undefined;
    });
  }
  return globalThis.__minimalTodoTurso;
}

async function getDatabase(): Promise<SqlDatabase> {
  const d1 = cloudflareD1();
  if (d1) {
    if (!globalThis.__minimalTodoCloudflareReady) {
      const ready = prepareDatabase(fromD1(d1));
      globalThis.__minimalTodoCloudflareReady = ready;
      ready.catch(() => {
        globalThis.__minimalTodoCloudflareReady = undefined;
      });
    }
    await globalThis.__minimalTodoCloudflareReady;
    return fromD1(d1);
  }

  const turso = tursoClient();
  if (turso) {
    await turso.ready;
    return fromLibsql(turso.client);
  }

  if (!globalThis.__minimalTodoLocalDb) {
    const ready = openLocalDatabase();
    globalThis.__minimalTodoLocalDb = ready;
    ready.catch(() => {
      globalThis.__minimalTodoLocalDb = undefined;
    });
  }
  return globalThis.__minimalTodoLocalDb;
}

export async function listTasks(ownerId: string): Promise<Task[]> {
  const db = await getDatabase();
  const rows = await db
    .prepare(`SELECT * FROM tasks WHERE owner_id = ? ${SORT_SQL}`)
    .bind(ownerId)
    .all<TaskRow>();
  return rows.map(toTask);
}

export async function getTask(ownerId: string, id: string): Promise<Task | null> {
  const db = await getDatabase();
  const row = await db
    .prepare('SELECT * FROM tasks WHERE id = ? AND owner_id = ?')
    .bind(id, ownerId)
    .first<TaskRow>();
  return row ? toTask(row) : null;
}

export async function createTask(ownerId: string, data: NewTaskData): Promise<Task> {
  const now = new Date().toISOString();
  const id = randomUUID();
  const db = await getDatabase();

  await db
    .prepare(
      `INSERT INTO tasks (
        id, owner_id, title, description, category, priority, due_at, reminder_at, reminded_at,
        completed, completed_at, created_at, updated_at
      ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, NULL, 0, NULL, ?, ?)`,
    )
    .bind(id, ownerId, data.title, data.description, data.category, data.priority, data.dueAt, data.reminderAt, now, now)
    .run();

  return (await getTask(ownerId, id)) as Task;
}

export async function patchTask(ownerId: string, id: string, patch: TaskPatch): Promise<Task | null> {
  const current = await getTask(ownerId, id);
  if (!current) return null;

  const now = new Date().toISOString();
  const reminderAt = patch.reminderAt !== undefined ? patch.reminderAt : current.reminderAt;
  const reminderChanged = patch.reminderAt !== undefined && patch.reminderAt !== current.reminderAt;

  let remindedAt = current.remindedAt;
  if (patch.remindedAt !== undefined) remindedAt = patch.remindedAt;
  else if (reminderChanged) remindedAt = null;

  let completedAt = current.completedAt;
  if (patch.completed !== undefined) {
    completedAt = patch.completed ? current.completedAt || now : null;
  }

  const db = await getDatabase();
  await db
    .prepare(
      `UPDATE tasks SET
        title = ?,
        description = ?,
        category = ?,
        priority = ?,
        due_at = ?,
        reminder_at = ?,
        reminded_at = ?,
        completed = ?,
        completed_at = ?,
        updated_at = ?
      WHERE id = ? AND owner_id = ?`,
    )
    .bind(
      patch.title ?? current.title,
      patch.description ?? current.description,
      patch.category ?? current.category,
      patch.priority ?? current.priority,
      patch.dueAt !== undefined ? patch.dueAt : current.dueAt,
      reminderAt,
      remindedAt,
      (patch.completed ?? current.completed) ? 1 : 0,
      completedAt,
      now,
      id,
      ownerId,
    )
    .run();

  return getTask(ownerId, id);
}

export async function deleteTask(ownerId: string, id: string): Promise<boolean> {
  const db = await getDatabase();
  const changes = await db
    .prepare('DELETE FROM tasks WHERE id = ? AND owner_id = ?')
    .bind(id, ownerId)
    .run();
  return changes > 0;
}

/** Atomically marks one owner's due reminders as sent and returns them, so two tabs never fire the same one. */
export async function claimDueReminders(
  ownerId: string,
  limit = 10,
  now: Date = new Date(),
): Promise<Task[]> {
  const db = await getDatabase();
  const nowIso = now.toISOString();

  const rows = await db
    .prepare(
      `UPDATE tasks SET reminded_at = ?, updated_at = ?
       WHERE id IN (
         SELECT id FROM tasks
         WHERE owner_id = ?
           AND completed = 0
           AND reminder_at IS NOT NULL
           AND reminder_at <= ?
           AND reminded_at IS NULL
         ORDER BY reminder_at ASC
         LIMIT ?
       )
       RETURNING *`,
    )
    .bind(nowIso, nowIso, ownerId, nowIso, limit)
    .all<TaskRow>();

  return rows.map(toTask);
}

export async function savePushSubscription(
  ownerId: string,
  endpoint: string,
  p256dh: string,
  auth: string,
): Promise<void> {
  const db = await getDatabase();
  await db
    .prepare(
      `INSERT INTO push_subscriptions (endpoint, owner_id, p256dh, auth, created_at)
       VALUES (?, ?, ?, ?, ?)
       ON CONFLICT(endpoint) DO UPDATE SET
         owner_id = excluded.owner_id,
         p256dh = excluded.p256dh,
         auth = excluded.auth`,
    )
    .bind(endpoint, ownerId, p256dh, auth, new Date().toISOString())
    .run();
}

export async function deletePushSubscription(ownerId: string, endpoint: string): Promise<void> {
  const db = await getDatabase();
  await db
    .prepare('DELETE FROM push_subscriptions WHERE endpoint = ? AND owner_id = ?')
    .bind(endpoint, ownerId)
    .run();
}

export async function listPushSubscriptions(ownerId: string): Promise<PushSubscriptionRow[]> {
  const db = await getDatabase();
  return db
    .prepare('SELECT * FROM push_subscriptions WHERE owner_id = ?')
    .bind(ownerId)
    .all<PushSubscriptionRow>();
}

/** Owners that have at least one push subscription, for the background reminder sender. */
export async function listPushOwners(): Promise<string[]> {
  const db = await getDatabase();
  const rows = await db
    .prepare('SELECT DISTINCT owner_id FROM push_subscriptions')
    .all<{ owner_id: string }>();
  return rows.map((row) => row.owner_id);
}

/**
 * Counts one change for the owner and says whether it is allowed.
 * Each user has a fixed one-minute window and a fixed UTC day window. Blocked calls do not write.
 */
export async function consumeWriteAllowance(
  ownerId: string,
  minuteLimit: number,
  dayLimit: number,
  now: number = Date.now(),
): Promise<WriteAllowance> {
  const db = await getDatabase();
  const minuteMs = 60 * 1000;
  const dayMs = 24 * 60 * minuteMs;
  const windowStart = Math.floor(now / minuteMs) * minuteMs;
  const dayStart = Math.floor(now / dayMs) * dayMs;

  const row = await db
    .prepare('SELECT * FROM rate_limits WHERE owner_id = ?')
    .bind(ownerId)
    .first<RateLimitRow>();

  const windowCount = row && row.window_start === windowStart ? row.window_count : 0;
  const dayCount = row && row.day_start === dayStart ? row.day_count : 0;

  if (windowCount >= minuteLimit) {
    return { allowed: false, retryAfter: Math.max(1, Math.ceil((windowStart + minuteMs - now) / 1000)) };
  }
  if (dayCount >= dayLimit) {
    return { allowed: false, retryAfter: Math.max(1, Math.ceil((dayStart + dayMs - now) / 1000)) };
  }

  await db
    .prepare(
      `INSERT INTO rate_limits (owner_id, window_start, window_count, day_start, day_count)
       VALUES (?, ?, 1, ?, 1)
       ON CONFLICT(owner_id) DO UPDATE SET
         window_count = CASE WHEN rate_limits.window_start = excluded.window_start
           THEN rate_limits.window_count + 1 ELSE 1 END,
         day_count = CASE WHEN rate_limits.day_start = excluded.day_start
           THEN rate_limits.day_count + 1 ELSE 1 END,
         window_start = excluded.window_start,
         day_start = excluded.day_start`,
    )
    .bind(ownerId, windowStart, dayStart)
    .run();

  return { allowed: true, retryAfter: 0 };
}

export async function countPushSubscriptions(ownerId: string): Promise<number> {
  const db = await getDatabase();
  const row = await db
    .prepare('SELECT COUNT(*) AS count FROM push_subscriptions WHERE owner_id = ?')
    .bind(ownerId)
    .first<{ count: number }>();
  return row?.count ?? 0;
}
