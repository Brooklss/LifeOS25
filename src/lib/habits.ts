import { addDays, differenceInCalendarDays, getDay } from 'date-fns';
import type { Habit, HabitLog } from './types';
import { dstr, pd, mondayOf, todayStr } from './utils';

export type LogMap = Record<string, number>; // date -> value

export function logMap(habitId: string, logs: HabitLog[]): LogMap {
  const m: LogMap = {};
  for (const l of logs) if (l.habitId === habitId) m[l.date] = l.value;
  return m;
}

export const target = (h: Habit) => Math.max(1, h.target ?? 1);
export const isDoneOn = (h: Habit, m: LogMap, date: string) => (m[date] ?? 0) >= target(h);

export function isScheduled(h: Habit, d: Date) {
  if (h.frequency === 'days') return (h.days ?? []).includes(getDay(d));
  return true;
}

export function weekCount(h: Habit, m: LogMap, anyDay: Date) {
  const mon = mondayOf(anyDay);
  let n = 0;
  for (let i = 0; i < 7; i++) if (isDoneOn(h, m, dstr(addDays(mon, i)))) n++;
  return n;
}

const created = (h: Habit) => dstr(new Date(h.createdAt));

export function currentStreak(h: Habit, m: LogMap): number {
  if (h.kind === 'quit') return quitDays(h, m);
  const today = new Date();
  if (h.frequency === 'weekly') {
    const times = h.timesPerWeek ?? 3;
    let streak = 0;
    let wk = mondayOf(today);
    if (weekCount(h, m, wk) >= times) streak++;
    wk = addDays(wk, -7);
    while (weekCount(h, m, wk) >= times) {
      streak++;
      wk = addDays(wk, -7);
      if (streak > 520) break;
    }
    return streak;
  }
  let d = today;
  const start = created(h);
  if (isScheduled(h, d) && !isDoneOn(h, m, dstr(d))) d = addDays(d, -1);
  let streak = 0;
  for (let i = 0; i < 3650; i++) {
    const ds = dstr(d);
    if (isScheduled(h, d)) {
      if (isDoneOn(h, m, ds)) streak++;
      else break;
    }
    if (ds <= start && !isDoneOn(h, m, ds)) break;
    d = addDays(d, -1);
  }
  return streak;
}

export function bestStreak(h: Habit, m: LogMap): number {
  if (h.kind === 'quit') return quitDays(h, m);
  const dates = Object.keys(m).filter((k) => isDoneOn(h, m, k)).sort();
  if (!dates.length) return 0;
  let best = 0;
  let cur = 0;
  let d = pd(dates[0]);
  const end = new Date();
  while (d <= end) {
    const ds = dstr(d);
    if (isScheduled(h, d)) {
      if (isDoneOn(h, m, ds)) best = Math.max(best, ++cur);
      else if (ds !== todayStr()) cur = 0;
    }
    d = addDays(d, 1);
  }
  return best;
}

export function completionRate(h: Habit, m: LogMap, days = 30) {
  let sched = 0;
  let done = 0;
  const start = created(h);
  for (let i = 0; i < days; i++) {
    const d = addDays(new Date(), -i);
    const ds = dstr(d);
    if (ds < start) break;
    if (!isScheduled(h, d)) continue;
    sched++;
    if (isDoneOn(h, m, ds)) done++;
  }
  if (h.frequency === 'weekly') return Math.min(1, done / Math.max(1, ((h.timesPerWeek ?? 3) * Math.min(days, Math.max(1, sched))) / 7));
  return sched ? done / sched : 0;
}

/** "Never miss twice" — missed yesterday and not done yet today. */
export function missedYesterday(h: Habit, m: LogMap) {
  if (h.kind === 'quit' || h.frequency === 'weekly') return false;
  const y = addDays(new Date(), -1);
  if (dstr(y) < created(h)) return false;
  return isScheduled(h, y) && !isDoneOn(h, m, dstr(y)) && !isDoneOn(h, m, todayStr());
}

export function lastSlip(h: Habit, m: LogMap): Date {
  const slips = Object.keys(m).filter((k) => m[k] > 0).sort();
  return slips.length ? pd(slips[slips.length - 1]) : pd(h.startDate ?? created(h));
}
export const quitDays = (h: Habit, m: LogMap) => Math.max(0, differenceInCalendarDays(new Date(), lastSlip(h, m)));

export const HABIT_ICONS = ['💧', '🏃', '📚', '🧘', '💪', '🥗', '😴', '✍️', '🎯', '🧠', '🌅', '🚶', '🎸', '💊', '🧹', '📵', '🚭', '🍺', '🍬', '☕', '🙏', '💰', '🗣️', '🌱', '❄️', '🦷', '📝', '🎨'];
export const HABIT_COLORS = ['#8b5cf6', '#3b82f6', '#06b6d4', '#10b981', '#84cc16', '#f59e0b', '#f97316', '#f43f5e', '#d946ef'];

export const HABIT_TEMPLATES: Partial<Habit>[] = [
  { name: 'Drink water', icon: '💧', color: '#06b6d4', target: 8, unit: 'glasses', identity: 'I take care of my body', stat: 'strength', timeOfDay: 'anytime' },
  { name: 'Read', icon: '📚', color: '#8b5cf6', target: 20, unit: 'pages', identity: 'I am a reader', twoMinute: 'Read one page', stat: 'intellect', timeOfDay: 'evening' },
  { name: 'Exercise', icon: '💪', color: '#10b981', identity: 'I am an athlete', twoMinute: 'Put on workout clothes', stat: 'strength', timeOfDay: 'morning' },
  { name: 'Meditate', icon: '🧘', color: '#06b6d4', identity: 'I am calm and present', twoMinute: 'Take 3 deep breaths', stat: 'wisdom', timeOfDay: 'morning' },
  { name: 'Journal', icon: '✍️', color: '#f59e0b', identity: 'I am reflective', twoMinute: 'Write one sentence', stat: 'wisdom', timeOfDay: 'evening' },
  { name: 'Deep work block', icon: '🎯', color: '#3b82f6', identity: 'I do work that matters', stat: 'focus', timeOfDay: 'morning' },
  { name: 'Walk 10k steps', icon: '🚶', color: '#84cc16', stat: 'strength', timeOfDay: 'anytime' },
  { name: 'No phone first hour', icon: '📵', color: '#f43f5e', identity: 'I own my attention', stat: 'discipline', timeOfDay: 'morning' },
  { name: 'Sleep by 11pm', icon: '😴', color: '#8b5cf6', stat: 'strength', timeOfDay: 'evening' },
  { name: 'Gratitude', icon: '🙏', color: '#d946ef', identity: 'I am grateful', stat: 'wisdom', timeOfDay: 'evening' },
  { name: 'Cold shower', icon: '❄️', color: '#06b6d4', identity: 'I do hard things', stat: 'discipline', timeOfDay: 'morning' },
  { name: 'Reach out to a friend', icon: '🗣️', color: '#f97316', frequency: 'weekly', timesPerWeek: 2, stat: 'charisma', timeOfDay: 'anytime' },
];
