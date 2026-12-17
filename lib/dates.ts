export const MONTHS = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export const MONTHS_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const WEEKDAYS_SHORT = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export const WEEKDAYS_FULL = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

export interface CalendarCell {
  key: string;
  date: Date;
  day: number;
  inMonth: boolean;
}

export function pad2(value: number): string {
  return String(value).padStart(2, '0');
}

export function dateKey(input: Date | string): string {
  const date = typeof input === 'string' ? new Date(input) : input;
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`;
}

export function parseDateKey(key: string | null | undefined): Date | null {
  if (!key) return null;
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(key);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const date = new Date(year, month, day);
  if (date.getFullYear() !== year || date.getMonth() !== month || date.getDate() !== day) return null;
  return date;
}

export function addDays(date: Date, days: number): Date {
  return new Date(date.getFullYear(), date.getMonth(), date.getDate() + days);
}

/** Six weeks of dates, starting on Monday. */
export function monthGrid(year: number, month: number): CalendarCell[] {
  const first = new Date(year, month, 1);
  const offset = (first.getDay() + 6) % 7;
  const cells: CalendarCell[] = [];
  for (let index = 0; index < 42; index += 1) {
    const date = new Date(year, month, 1 - offset + index);
    cells.push({
      key: dateKey(date),
      date,
      day: date.getDate(),
      inMonth: date.getMonth() === month,
    });
  }
  return cells;
}

export function formatLongDate(date: Date): string {
  return `${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

export function formatMonthYear(date: Date): string {
  return `${MONTHS[date.getMonth()]} ${date.getFullYear()}`;
}

export function formatDayHeading(key: string): string {
  const date = parseDateKey(key);
  if (!date) return '';
  const weekday = WEEKDAYS_FULL[(date.getDay() + 6) % 7];
  return `${weekday}, ${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

export function formatTime(iso: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const hours = date.getHours();
  const minutes = date.getMinutes();
  const hour12 = hours % 12 === 0 ? 12 : hours % 12;
  return `${hour12}:${pad2(minutes)} ${hours >= 12 ? 'pm' : 'am'}`;
}

export function formatDateOnly(key: string): string {
  const date = parseDateKey(key);
  if (!date) return '';
  return `${MONTHS_SHORT[date.getMonth()]} ${date.getDate()}`;
}

/** "Today · 5:00 pm", "Tomorrow · 9:00 am", "Dec 22 · 2:30 pm" or with a year when needed. */
export function formatDueLabel(iso: string, todayKey: string): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return '';
  const key = dateKey(date);
  const time = formatTime(iso);
  const today = parseDateKey(todayKey);

  if (key === todayKey) return `Today · ${time}`;
  if (today && key === dateKey(addDays(today, 1))) return `Tomorrow · ${time}`;

  const short = `${MONTHS_SHORT[date.getMonth()]} ${date.getDate()}`;
  const sameYear = today ? date.getFullYear() === today.getFullYear() : true;
  return `${short}${sameYear ? '' : `, ${date.getFullYear()}`} · ${time}`;
}

/** Converts a local date input value and a local time input value to a UTC ISO string. */
export function combineLocalDateTime(dateStr: string, timeStr: string): string | null {
  if (!dateStr || !timeStr) return null;
  const date = parseDateKey(dateStr);
  const match = /^(\d{2}):(\d{2})(?::\d{2})?$/.exec(timeStr);
  if (!date || !match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours > 23 || minutes > 59) return null;
  const combined = new Date(date.getFullYear(), date.getMonth(), date.getDate(), hours, minutes, 0, 0);
  return Number.isNaN(combined.getTime()) ? null : combined.toISOString();
}

export function splitLocalDateTime(iso: string | null): { date: string; time: string } {
  if (!iso) return { date: '', time: '' };
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return { date: '', time: '' };
  return {
    date: dateKey(date),
    time: `${pad2(date.getHours())}:${pad2(date.getMinutes())}`,
  };
}

/** A sensible default due time for a new task: the next full hour, or 23:59 late at night. */
export function defaultDueTime(todayKey: string, now: Date): string {
  const next = new Date(now.getTime() + 60 * 60 * 1000);
  next.setMinutes(0, 0, 0);
  if (dateKey(next) !== todayKey) return '23:59';
  return `${pad2(next.getHours())}:${pad2(next.getMinutes())}`;
}

export function subtractMinutes(iso: string, minutes: number): string {
  return new Date(new Date(iso).getTime() - minutes * 60 * 1000).toISOString();
}
