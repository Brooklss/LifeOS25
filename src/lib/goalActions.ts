// Everything that writes goals and check-ins.
import { useMemo } from 'react';
import { db } from './db';
import { getOne, patch, remove, upsert, useCol, useColMaybe } from './store';
import { award } from './xp';
import { OWN_TRACKER, goalMethod, goalProgress, goalSteps, isCounted, makeKRs, readGoal, resolveKeyResultValue, type GoalCtx, type GoalTemplate } from './goals';
import { addDailyMetric, quarterBounds, saveTracker, setDailyMetric, useTrackers } from './trackers';
import { weekEnd, weekOf } from './weeks';
import { avg, round, sum, todayStr, uid } from './utils';
import type { Checkin, Goal, KeyResult, LifeMark, Metric, WeekLog } from './types';

/** All the records a goal's progress is read from, live. */
export function useGoalCtx(): GoalCtx & { ready: boolean } {
  const tasks = useColMaybe('tasks');
  const focus = useColMaybe('focusSessions');
  const workouts = useColMaybe('workouts');
  const metrics = useColMaybe('metrics');
  const habits = useColMaybe('habits');
  const habitLogs = useColMaybe('habitLogs');
  const docs = useColMaybe('docs');
  const trackers = useTrackers(true);
  return useMemo(
    () => ({
      tasks: tasks ?? [],
      focus: focus ?? [],
      workouts: workouts ?? [],
      metrics: metrics ?? [],
      habits: habits ?? [],
      habitLogs: habitLogs ?? [],
      trackers,
      checkins: ((docs ?? []) as unknown as Checkin[]).filter((d) => d.docType === 'checkin'),
      ready: !!(tasks && focus && workouts && metrics && habits && habitLogs && docs),
    }),
    [tasks, focus, workouts, metrics, habits, habitLogs, docs, trackers],
  );
}

/* ───────────── Check-ins ───────────── */

/** Answers about one goal in one week. Clearing everything removes the record. */
export async function saveCheckin(goalId: string, week: string, a: { value?: number; values?: Record<string, number>; note?: string }) {
  const id = `ci_${goalId}_${week}`;
  const cur = (await getOne('docs', id)) as unknown as Checkin | undefined;
  const next = {
    value: 'value' in a ? a.value : cur?.value,
    values: a.values ? { ...cur?.values, ...a.values } : cur?.values,
    note: ('note' in a ? a.note?.trim() : cur?.note) || undefined,
  };
  if (next.value == null && !next.values && !next.note) return void (cur && (await remove('docs', id)));
  await upsert('docs', { id, docType: 'checkin', goalId, week, ...next } as never);
}

/** Records a number for a week. The goal itself always holds the latest one. */
export async function setTarget(goalId: string, targetId: string, value: number, week = weekOf(new Date())) {
  await saveCheckin(goalId, week, { values: { [targetId]: value } });
  const all = (await db.table('docs').toArray()) as Checkin[];
  if (all.some((c) => c.docType === 'checkin' && !c.deleted && c.goalId === goalId && c.week > week && c.values?.[targetId] != null)) return;
  const g = await getOne('goals', goalId);
  if (!g) return;
  if (g.keyResults?.length) await patch('goals', goalId, { keyResults: g.keyResults.map((k) => (k.id === targetId ? { ...k, current: value } : k)) });
  else await patch('goals', goalId, { progress: value });
}

export function useWeekLogs(): Record<string, WeekLog> {
  const docs = useCol('docs');
  return useMemo(() => Object.fromEntries((docs as unknown as WeekLog[]).filter((d) => d.docType === 'week').map((d) => [d.week, d])), [docs]);
}

export const saveWeek = (week: string, data: Partial<WeekLog>) => upsert('docs', { ...data, id: `wk_${week}`, docType: 'week', week } as never);

export interface WeekFacts {
  mood?: number; // 1..5
  energy?: number; // 1..5
  sleep?: number; // hours a night
  note?: string;
  counted: { mood: boolean; energy: boolean; sleep: boolean }; // worked out from daily logs, nobody typed it for the week
}

/** What is known about a week: what was said at the check-in, or else the average of the days that were logged. */
export function useWeekFacts(): (week: string) => WeekFacts {
  const logs = useWeekLogs();
  const moods = useCol('moods');
  const sleep = useCol('sleep');
  return useMemo(
    () => (week: string) => {
      const end = weekEnd(week);
      const inWeek = <T extends { date: string }>(rows: T[]) => rows.filter((r) => r.date >= week && r.date <= end);
      const mean = (n: number[]) => (n.length ? round(avg(n), 1) : undefined);
      const said = logs[week];
      const days = inWeek(moods);
      const mood = said?.mood ?? mean(days.map((m) => m.mood));
      const energy = said?.energy ?? mean(days.map((m) => m.energy));
      const slept = said?.sleep ?? mean(inWeek(sleep).map((x) => x.hours));
      return {
        mood,
        energy,
        sleep: slept,
        note: said?.note,
        counted: { mood: said?.mood == null && mood != null, energy: said?.energy == null && energy != null, sleep: said?.sleep == null && slept != null },
      };
    },
    [logs, moods, sleep],
  );
}

/* ───────────── A tracker, a week at a time ───────────── */

export const weekTotal = (type: string, week: string, metrics: Metric[]) =>
  round(sum(metrics.filter((m) => m.type === type && m.date >= week && m.date <= weekEnd(week)).map((m) => m.value)), 2);

/** The day a whole week's figure is written on: its last one, or today while it is still running. */
export const weekDay = (week: string) => (weekEnd(week) < todayStr() ? weekEnd(week) : todayStr());

/** Makes a week add up to `total` without touching more days than it has to. */
export async function setWeekTotal(type: Metric['type'], week: string, total: number, metrics: Metric[]) {
  let diff = round(total - weekTotal(type, week, metrics), 2);
  if (diff > 0) return addDailyMetric(type, diff, weekDay(week));
  const days = metrics.filter((m) => m.type === type && m.date >= week && m.date <= weekEnd(week)).sort((a, b) => b.date.localeCompare(a.date));
  for (const d of days) {
    if (diff >= 0) return;
    const take = Math.min(d.value, -diff);
    if (take >= d.value) await remove('metrics', d.id);
    else await setDailyMetric(type, round(d.value - take, 2), d.date);
    diff = round(diff + take, 2);
  }
}

export function useLifeMarks(): LifeMark[] {
  const docs = useCol('docs');
  return useMemo(() => (docs as unknown as LifeMark[]).filter((d) => d.docType === 'lifemark'), [docs]);
}

export async function setLifeMark(goalId: string, quarter: string, value: LifeMark['value'] | undefined) {
  const id = `lm_${goalId}_${quarter}`;
  if (value === undefined) await remove('docs', id);
  else await upsert('docs', { id, docType: 'lifemark', goalId, quarter, value } as never);
}

/* ───────────── Goals ───────────── */

export const addStep = (goalId: string, title: string, order = Date.now()) => upsert('tasks', { title, goalId, status: 'todo', priority: 4, list: 'next', order });

export async function finishGoal(goal: Goal) {
  await patch('goals', goal.id, { status: 'done', closedAt: Date.now() });
  await award(100, `Goal achieved: ${goal.title}`, 'wisdom');
}
export const letGoalGo = (goal: Goal) => patch('goals', goal.id, { status: 'dropped', closedAt: Date.now() });
export const reopenGoal = (goal: Goal) => patch('goals', goal.id, { status: 'active', closedAt: undefined });

/** Targets that add up over time keep what they already had. The rest pick up where they are. */
function carryTarget(k: KeyResult, goal: Goal, ctx: GoalCtx): KeyResult {
  const kind = k.source?.startsWith('tracker:') ? ctx.trackers.find((t) => t.id === k.source!.slice('tracker:'.length))?.kind : undefined;
  const addsUp =
    k.source === 'tasks' || k.source === 'focusHours' || k.source === 'workouts' || k.source?.startsWith('habit:') || kind === 'delta' || kind === 'check';
  const now = resolveKeyResultValue(k, goal, ctx);
  return { ...k, id: uid(), current: now, base: isCounted(k) && addsUp ? now : undefined };
}

/** Continues an unfinished goal in another quarter. The old one stays where it is, as it stood. */
export async function carryGoalOver(goal: Goal, toQuarter: string, ctx: GoalCtx): Promise<Goal> {
  const r = readGoal(goal, ctx);
  const next = await upsert('goals', {
    title: goal.title,
    why: goal.why,
    notes: goal.notes,
    area: goal.area,
    horizon: 'quarter',
    period: toQuarter,
    deadline: quarterBounds(toQuarter).endStr,
    parentId: goal.parentId,
    status: 'active',
    method: goalMethod(goal),
    rhythm: goal.rhythm,
    progress: goal.progress,
    keyResults: goal.keyResults?.map((k) => carryTarget(k, goal, ctx)),
    carriedFrom: goal.id,
  });
  // steps still open move along, finished ones stay with the quarter they were finished in
  for (const t of ctx.tasks.filter((x) => x.goalId === goal.id && x.status !== 'done')) await patch('tasks', t.id, { goalId: next.id });
  for (const t of ctx.trackers.filter((x) => x.goalId === goal.id)) await patch('docs', t.id, { goalId: next.id });
  await patch('goals', goal.id, {
    status: 'carried',
    closedAt: Date.now(),
    final: { pct: goalProgress(goal, [], ctx), words: r.words, total: r.method === 'steps' ? goalSteps(goal.id, ctx.tasks).length : undefined },
  });
  return next;
}

export async function createFromTemplate(tpl: GoalTemplate, qKey: string): Promise<Goal> {
  const id = uid();
  const own = tpl.tracker && (await saveTracker({ ...tpl.tracker, goalId: id, pinnedToday: true }));
  const goal = await upsert('goals', {
    id,
    title: tpl.title,
    why: tpl.why,
    notes: tpl.notes,
    area: tpl.area,
    horizon: 'quarter',
    period: qKey,
    deadline: quarterBounds(qKey).endStr,
    status: 'active',
    method: 'number',
    keyResults: makeKRs(tpl.keyResults).map((k) => (k.source === OWN_TRACKER && own ? { ...k, source: `tracker:${own.id}` as const } : k)),
  });
  let order = Date.now();
  for (const title of tpl.tasks) await addStep(id, title, order++);
  return goal;
}
