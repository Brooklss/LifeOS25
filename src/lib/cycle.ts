import { addDays, differenceInCalendarDays } from 'date-fns';
import type { Cycle, Tactic } from './types';
import { pd } from './utils';

export const cycleWeek = (c: Cycle, d = new Date()) => Math.floor(differenceInCalendarDays(d, pd(c.startDate)) / 7) + 1;
export const cycleEnd = (c: Cycle) => addDays(pd(c.startDate), 12 * 7 - 1);
export const daysLeft = (c: Cycle) => Math.max(0, differenceInCalendarDays(cycleEnd(c), new Date()) + 1);

export function weekScore(tactics: Tactic[], week: number) {
  const sched = tactics.filter((t) => t.weeks.includes(week));
  if (!sched.length) return null;
  return sched.filter((t) => t.doneWeeks.includes(week)).length / sched.length;
}

export function cycleScore(tactics: Tactic[], upTo: number) {
  const scores: number[] = [];
  for (let w = 1; w <= Math.min(12, upTo); w++) {
    const s = weekScore(tactics, w);
    if (s != null) scores.push(s);
  }
  return scores.length ? scores.reduce((a, b) => a + b, 0) / scores.length : null;
}

export const scoreColor = (s: number | null) => (s == null ? 'var(--faint)' : s >= 0.85 ? '#10b981' : s >= 0.65 ? '#f59e0b' : '#f43f5e');
