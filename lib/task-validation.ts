import {
  CATEGORY_IDS,
  DESCRIPTION_MAX_LENGTH,
  PRIORITY_IDS,
  TITLE_MAX_LENGTH,
  type CategoryId,
  type NewTaskData,
  type Priority,
  type TaskPatch,
} from './task-meta';

export class InputError extends Error {}

type Body = Record<string, unknown>;

function isRecord(value: unknown): value is Body {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function has(body: Body, key: string): boolean {
  return Object.prototype.hasOwnProperty.call(body, key);
}

function readTitle(value: unknown): string {
  if (typeof value !== 'string') throw new InputError('Title is required.');
  const title = value.trim().replace(/\s+/g, ' ');
  if (!title) throw new InputError('Title is required.');
  if (title.length > TITLE_MAX_LENGTH) {
    throw new InputError(`Title must be ${TITLE_MAX_LENGTH} characters or fewer.`);
  }
  return title;
}

function readDescription(value: unknown): string {
  if (typeof value !== 'string') throw new InputError('Description must be text.');
  const description = value.trim();
  if (description.length > DESCRIPTION_MAX_LENGTH) {
    throw new InputError(`Description must be ${DESCRIPTION_MAX_LENGTH} characters or fewer.`);
  }
  return description;
}

function readCategory(value: unknown): CategoryId {
  if (typeof value !== 'string' || !(CATEGORY_IDS as readonly string[]).includes(value)) {
    throw new InputError('Choose a valid category.');
  }
  return value as CategoryId;
}

function readPriority(value: unknown): Priority {
  if (typeof value !== 'string' || !(PRIORITY_IDS as readonly string[]).includes(value)) {
    throw new InputError('Choose a valid priority.');
  }
  return value as Priority;
}

function readDate(value: unknown, label: string): string | null {
  if (value === null || value === undefined || value === '') return null;
  if (typeof value !== 'string') throw new InputError(`${label} must be a date or empty.`);
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) throw new InputError(`${label} is not a valid date.`);
  return date.toISOString();
}

export function parseNewTask(body: unknown): NewTaskData {
  if (!isRecord(body)) throw new InputError('Task data is required.');

  const dueAt = has(body, 'dueAt') ? readDate(body.dueAt, 'Due date') : null;
  const reminderAt = has(body, 'reminderAt') ? readDate(body.reminderAt, 'Reminder') : null;

  if (reminderAt && new Date(reminderAt).getTime() <= Date.now()) {
    throw new InputError('Reminder time must be in the future.');
  }

  return {
    title: readTitle(body.title),
    description: has(body, 'description') ? readDescription(body.description) : '',
    category: has(body, 'category') ? readCategory(body.category) : 'personal',
    priority: has(body, 'priority') ? readPriority(body.priority) : 'medium',
    dueAt,
    reminderAt,
  };
}

export function parseTaskPatch(body: unknown): TaskPatch {
  if (!isRecord(body)) throw new InputError('Task data is required.');

  const patch: TaskPatch = {};

  if (has(body, 'title')) patch.title = readTitle(body.title);
  if (has(body, 'description')) patch.description = readDescription(body.description);
  if (has(body, 'category')) patch.category = readCategory(body.category);
  if (has(body, 'priority')) patch.priority = readPriority(body.priority);
  if (has(body, 'dueAt')) patch.dueAt = readDate(body.dueAt, 'Due date');
  if (has(body, 'reminderAt')) patch.reminderAt = readDate(body.reminderAt, 'Reminder');
  if (has(body, 'remindedAt')) patch.remindedAt = readDate(body.remindedAt, 'Reminder status');

  if (has(body, 'completed')) {
    if (typeof body.completed !== 'boolean') throw new InputError('Completed must be true or false.');
    patch.completed = body.completed;
  }

  if (Object.keys(patch).length === 0) throw new InputError('No task changes were sent.');
  return patch;
}

export async function readJsonBody(request: Request): Promise<unknown> {
  try {
    return await request.json();
  } catch {
    throw new InputError('Request body must be valid JSON.');
  }
}
