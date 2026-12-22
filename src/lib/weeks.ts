// Weeks and quarters. A week runs Monday to Sunday and is named by its Monday (yyyy-MM-dd).
import { addDays, differenceInCalendarDays, format, isSameMonth } from 'date-fns';
import { quarterBounds, quarterKey } from './trackers';
import { dstr, mondayOf, pd } from './utils';

export interface Week {
  start: string; // Monday
  end: string; // Sunday
  month?: string; // set on the first week of each month, for labels
}

export const weekOf = (d: Date) => dstr(mondayOf(d));
export const weekEnd = (week: string) => dstr(addDays(pd(week), 6));
export const shiftWeek = (week: string, n: number) => dstr(addDays(pd(week), n * 7));

/** Every calendar week that touches the quarter. The first and last can be shared with a neighbour. */
export function quarterWeeks(qKey: string): Week[] {
  const q = quarterBounds(qKey);
  const out: Week[] = [];
  let last = '';
  for (let d = mondayOf(q.start); dstr(d) <= q.endStr; d = addDays(d, 7)) {
    // a week belongs to the month most of it is in, but never to a month outside the quarter
    const mid = addDays(d, 3);
    const month = format(mid < q.start ? q.start : mid > q.end ? q.end : mid, 'MMM');
    out.push({ start: dstr(d), end: dstr(addDays(d, 6)), month: month !== last ? month : undefined });
    last = month;
  }
  return out;
}

export function shiftQuarter(qKey: string, n: number): string {
  const { start } = quarterBounds(qKey);
  return quarterKey(new Date(start.getFullYear(), start.getMonth() + n * 3, 1));
}

/** A week shared by two quarters belongs to the one most of it is in. */
export const quarterOfWeek = (week: string) => quarterKey(addDays(pd(week), 3));

export const daysLeftIn = (qKey: string, now = new Date()) => differenceInCalendarDays(quarterBounds(qKey).end, now);

/** The quarter new goals belong to: in the last two weeks that is the next one. */
export function planningQuarter(now = new Date()): string {
  const cur = quarterKey(now);
  return daysLeftIn(cur, now) < 14 ? shiftQuarter(cur, 1) : cur;
}

/** "October to December" */
export function quarterMonths(qKey: string): string {
  const { start, end } = quarterBounds(qKey);
  return `${format(start, 'MMMM')} to ${format(end, 'MMMM')}`;
}

/** "Dec 21 to 27", "Dec 28 to Jan 3" */
export function weekLabel(week: string): string {
  const a = pd(week);
  const b = addDays(a, 6);
  return `${format(a, 'MMM d')} to ${format(b, isSameMonth(a, b) ? 'd' : 'MMM d')}`;
}

/** "Sunday" when it is close, "Sunday, Jan 3" when it is not. */
export function dayLabel(day: string, now = new Date()): string {
  const d = pd(day);
  const n = differenceInCalendarDays(d, now);
  if (n === 0) return 'today';
  if (n === 1) return 'tomorrow';
  return format(d, n > 0 && n < 7 ? 'EEEE' : 'EEEE, MMM d');
}

/* ───────────── When the weekly check-in asks ───────────── */

/** The day a week gets asked about: its own check-in day, or early the week after for Mon to Wed. */
export function askDay(week: string, day: number): string {
  const i = (day + 6) % 7; // Monday first
  return dstr(addDays(pd(week), i <= 2 ? i + 7 : i));
}

export interface CheckinState {
  ask: boolean; // time to show it, for the chosen day and three days after
  week: string; // the week it is about
  done: boolean; // that week is already checked in
  next: string; // the day it will ask again
}

export function checkinState(now: Date, day: number, isDone: (week: string) => boolean, hasGoals: (week: string) => boolean): CheckinState {
  const today = dstr(now);
  const cur = weekOf(now);
  const weeks = [shiftWeek(cur, -1), cur, shiftWeek(cur, 1)];
  const next = weeks.map((w) => ({ w, d: askDay(w, day) })).find((x) => !isDone(x.w) && x.d > today)?.d ?? askDay(shiftWeek(cur, 2), day);
  for (const week of weeks.slice(0, 2)) {
    const from = askDay(week, day);
    if (!isDone(week) && hasGoals(week) && today >= from && today <= dstr(addDays(pd(from), 3))) return { ask: true, week, done: false, next };
  }
  return { ask: false, week: cur, done: isDone(cur), next };
}
