export const CATEGORY_IDS = [
  'personal',
  'work',
  'fitness',
  'shopping',
  'reading',
  'errands',
  'writing',
  'travel',
] as const;

export type CategoryId = (typeof CATEGORY_IDS)[number];

export const CATEGORY_LABELS: Record<CategoryId, string> = {
  personal: 'Personal',
  work: 'Work',
  fitness: 'Fitness',
  shopping: 'Shopping',
  reading: 'Reading',
  errands: 'Errands',
  writing: 'Writing',
  travel: 'Travel',
};

export const PRIORITY_IDS = ['low', 'medium', 'high'] as const;
export type Priority = (typeof PRIORITY_IDS)[number];

export const PRIORITY_LABELS: Record<Priority, string> = {
  low: 'Low',
  medium: 'Medium',
  high: 'High',
};

export const TITLE_MAX_LENGTH = 160;
export const DESCRIPTION_MAX_LENGTH = 2000;

export interface Task {
  id: string;
  title: string;
  description: string;
  category: CategoryId;
  priority: Priority;
  dueAt: string | null;
  reminderAt: string | null;
  remindedAt: string | null;
  completed: boolean;
  completedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface NewTaskData {
  title: string;
  description: string;
  category: CategoryId;
  priority: Priority;
  dueAt: string | null;
  reminderAt: string | null;
}

export interface TaskPatch {
  title?: string;
  description?: string;
  category?: CategoryId;
  priority?: Priority;
  dueAt?: string | null;
  reminderAt?: string | null;
  remindedAt?: string | null;
  completed?: boolean;
}
