import { clamp, dstr, pd, round, uid } from './utils';
import { isDoneOn, logMap } from './habits';
import { quarterBounds, quarterKey, trackerMetricType } from './trackers';
import { quarterWeeks, weekEnd, weekOf } from './weeks';
import type { Checkin, FocusSession, Goal, GoalMethod, Habit, HabitLog, KeyResult, KeyResultSource, Metric, Task, TrackerDef, Workout } from './types';

/** Everything a goal's progress can be read from. */
export interface GoalCtx {
  tasks: Task[];
  focus: FocusSession[];
  workouts: Workout[];
  metrics: Metric[];
  habits: Habit[];
  habitLogs: HabitLog[];
  trackers: TrackerDef[];
  checkins?: Checkin[];
}

/* ───────────── What kind of goal is it ───────────── */

const PROGRESS = 'progress'; // target id for goals that only ever had a percentage

/** Older goals never chose a method: read it from how they were set up. */
export function goalMethod(g: Goal): GoalMethod {
  if (g.method) return g.method;
  return g.keyResults?.length || g.progress ? 'number' : 'steps';
}

export const isLifeGoal = (g: Goal) => g.horizon !== 'quarter' && g.horizon !== 'month';

/** The quarter a goal belongs to, or null for life goals. */
export function goalQuarter(g: Goal): string | null {
  if (isLifeGoal(g)) return null;
  if (/^\d{4}-Q[1-4]$/.test(g.period ?? '')) return g.period!;
  return quarterKey(g.horizon === 'month' && g.deadline ? pd(g.deadline) : new Date(g.createdAt));
}
export const isGoalInQuarter = (g: Goal, qKey: string) => goalQuarter(g) === qKey;

export function goalTargets(g: Goal): KeyResult[] {
  if (g.keyResults?.length) return g.keyResults;
  return [{ id: PROGRESS, title: 'Progress', start: 0, current: g.progress ?? 0, target: 100, unit: '%', source: 'manual' }];
}
export const isPercentTarget = (id: string) => id === PROGRESS;
export const isCounted = (k: { source?: string }) => !!k.source && k.source !== 'manual';

/** Goals measured by ticking things off, wholly or in part. */
export const usesSteps = (g: Goal) => goalMethod(g) === 'steps' || (goalMethod(g) === 'number' && !!g.keyResults?.some((k) => k.source === 'tasks'));

/** The one-off tasks linked to a goal, in the order they were written down. */
export const goalSteps = (goalId: string, tasks: Task[]) =>
  tasks.filter((t) => t.goalId === goalId && !t.parentId && !t.recurrence).sort((a, b) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt));

/* ───────────── Values ───────────── */

export function goalWindow(goal: Goal): { startStr: string; endStr: string } {
  const qKey = goalQuarter(goal);
  if (qKey) {
    const q = quarterBounds(qKey);
    return { startStr: q.startStr, endStr: goal.deadline && goal.deadline > q.endStr ? goal.deadline : q.endStr };
  }
  return { startStr: dstr(new Date(goal.createdAt)), endStr: goal.deadline || '9999-12-31' };
}

const FOREVER = '9999-12-31';
const dayDone = (t: Task) => (t.completedAt ? dstr(new Date(t.completedAt)) : '');

/** Where a self-counting target stood at the end of `until`. null = nothing logged by then. */
function countedValue(kr: KeyResult, goal: Goal, ctx: GoalCtx, until = FOREVER): number | null {
  const src: KeyResultSource = kr.source ?? 'manual';
  const base = kr.base ?? 0;
  const { startStr, endStr } = goalWindow(goal);
  const to = until < endStr ? until : endStr;
  const inWindow = (d: string) => d >= startStr && d <= to;
  const latest = (type: string) => {
    let best: Metric | undefined;
    for (const m of ctx.metrics) if (m.type === type && m.date <= to && (!best || m.date > best.date)) best = m;
    return best?.value ?? null;
  };

  if (src === 'tasks') return base + ctx.tasks.filter((t) => t.goalId === goal.id && !t.parentId && t.status === 'done' && dayDone(t) <= until).length;

  if (src === 'focusHours') {
    const mins = goalFocus(goal.id, ctx)
      .filter((f) => dstr(new Date(f.start)) <= until && (!kr.base || f.start >= goal.createdAt)) // `base` already holds the earlier ones
      .reduce((s, f) => s + f.minutes, 0);
    return round(base + mins / 60, 1);
  }

  if (src === 'workouts') return base + ctx.workouts.filter((w) => inWindow(w.date)).length;

  if (src === 'metric:weight') return latest('weight');

  if (src === 'metric:calories' || src === 'metric:protein') {
    const type = src.slice('metric:'.length);
    const rows = ctx.metrics.filter((m) => m.type === type && inWindow(m.date));
    if (!rows.length) return null;
    if (kr.unit?.toLowerCase().includes('day')) return base + rows.filter((r) => r.value >= kr.target).length;
    return round(rows.reduce((s, r) => s + r.value, 0) / rows.length, 0);
  }

  if (src.startsWith('habit:')) {
    const habit = ctx.habits.find((h) => h.id === src.slice('habit:'.length));
    if (!habit) return null;
    const map = logMap(habit.id, ctx.habitLogs);
    return base + Object.keys(map).filter((d) => inWindow(d) && isDoneOn(habit, map, d)).length;
  }

  if (src.startsWith('tracker:')) {
    const tid = src.slice('tracker:'.length);
    const kind = ctx.trackers.find((t) => t.id === tid)?.kind;
    const type = trackerMetricType(tid);
    if (kind === 'number' || kind === 'rating') return latest(type);
    return round(
      ctx.metrics.filter((m) => m.type === type && inWindow(m.date)).reduce((s, r) => s + r.value, base),
      1,
    );
  }

  return null;
}

export function resolveKeyResultValue(kr: KeyResult, goal: Goal, ctx: GoalCtx): number {
  if (!isCounted(kr)) return kr.current;
  return countedValue(kr, goal, ctx) ?? kr.start ?? kr.current;
}

export function krProgress(kr: KeyResult, currentVal = kr.current): number {
  const start = kr.start ?? 0;
  if (kr.target === start) return currentVal >= kr.target ? 1 : 0;
  return clamp((currentVal - start) / (kr.target - start), 0, 1);
}

const goalFocus = (goalId: string, ctx: GoalCtx) => {
  const linked = new Set(ctx.tasks.filter((t) => t.goalId === goalId).map((t) => t.id));
  return ctx.focus.filter((f) => f.completed && (f.goalId === goalId || (!!f.taskId && linked.has(f.taskId))));
};

/** How many times it happened in one week. null = nobody said. */
export function rhythmCount(goal: Goal, week: string, ctx: GoalCtx): number | null {
  const src = goal.rhythm?.source ?? 'manual';
  const end = weekEnd(week);
  const inWeek = (d: string) => d >= week && d <= end;
  if (src === 'focus') return goalFocus(goal.id, ctx).filter((f) => inWeek(dstr(new Date(f.start)))).length;
  if (src.startsWith('habit:')) {
    const habit = ctx.habits.find((h) => h.id === src.slice('habit:'.length));
    if (!habit) return null;
    const map = logMap(habit.id, ctx.habitLogs);
    return Object.keys(map).filter((d) => inWeek(d) && isDoneOn(habit, map, d)).length;
  }
  if (src.startsWith('tracker:')) {
    const tid = src.slice('tracker:'.length);
    const rows = ctx.metrics.filter((m) => m.type === trackerMetricType(tid) && inWeek(m.date) && m.value > 0);
    // a yes/no tracker can hold a whole week's count in one entry, anything else counts as one day
    return ctx.trackers.find((t) => t.id === tid)?.kind === 'check' ? rows.reduce((s, r) => s + r.value, 0) : rows.length;
  }
  return findCheckin(goal.id, week, ctx)?.value ?? null;
}

export const findCheckin = (goalId: string, week: string, ctx: GoalCtx) => ctx.checkins?.find((c) => c.goalId === goalId && c.week === week);

/* ───────────── Words ───────────── */

export const FEELINGS = ['rough', 'shaky', 'okay', 'good', 'great'];
const NOTHING = 'nothing yet';

export const fmtNum = (n: number) => n.toLocaleString(undefined, { maximumFractionDigits: Math.abs(n) < 100 ? 2 : Math.abs(n) < 10000 ? 1 : 0 });

/** "$800", "40%", "7.5 hrs" */
export function withUnit(n: number, unit?: string): string {
  const u = unit?.trim();
  if (!u) return fmtNum(n);
  if (/^[$€£¥₹₦]$/.test(u)) return n < 0 ? `−${u}${fmtNum(-n)}` : `${u}${fmtNum(n)}`;
  return u === '%' ? `${fmtNum(n)}%` : `${fmtNum(n)} ${u}`;
}

/** "$800 of $2,000" when counting up from zero, "76 kg, goal 72 kg" otherwise. */
export function targetWords(kr: KeyResult, value: number): string {
  const u = kr.unit?.trim();
  if (u === '%' && !kr.start && kr.target === 100) return withUnit(value, u);
  if (kr.start) return `${withUnit(value, u)}, goal ${withUnit(kr.target, u)}`;
  const sign = !!u && /^[$€£¥₹₦%]$/.test(u);
  return `${withUnit(value, sign ? u : undefined)} of ${withUnit(kr.target, u)}`;
}

export const timesAWeek = (n: number) => (n === 1 ? 'once a week' : n === 2 ? 'twice a week' : `${n} times a week`);

/* ───────────── How a goal stands now ───────────── */

export interface TargetReading {
  id: string;
  title: string;
  value: number;
  pct: number;
  words: string;
  counted: boolean;
}

export interface Reading {
  method: GoalMethod;
  pct: number | null; // null = nothing to show yet
  words: string;
  done?: number; // steps finished, or weeks the rhythm held
  total?: number;
  rating?: number; // feeling, 1..5
  targets?: TargetReading[];
}

/** Weeks the rhythm held, out of the weeks we know about. Skipped weeks are left out, not counted against you. */
export function rhythmSummary(goal: Goal, ctx: GoalCtx, now = new Date()) {
  const per = Math.max(1, goal.rhythm?.perWeek ?? 1);
  const cur = weekOf(now);
  const began = weekOf(new Date(goal.createdAt));
  let met = 0;
  let known = 0;
  let seen = false;
  for (const { start: w } of quarterWeeks(goalQuarter(goal) ?? quarterKey(now))) {
    if (w > cur) break;
    const n = rhythmCount(goal, w, ctx);
    if (n == null) continue;
    if (n > 0) seen = true;
    if (isCounted(goal.rhythm ?? {}) && !seen && w < began) continue; // before there was anything to count
    if (n >= per) met++;
    if (n >= per || w < cur) known++; // the running week only counts once it is met
  }
  return { per, met, known, thisWeek: rhythmCount(goal, cur, ctx) };
}

export function readGoal(goal: Goal, ctx: GoalCtx, now = new Date()): Reading {
  const method = goalMethod(goal);

  if (method === 'steps') {
    const steps = goalSteps(goal.id, ctx.tasks);
    const done = steps.filter((t) => t.status === 'done').length;
    const total = goal.final?.total ?? steps.length;
    return { method, done, total, pct: total ? done / total : null, words: total ? `${done} of ${total}` : 'no steps yet' };
  }

  if (method === 'rhythm') {
    const { per, met, known, thisWeek } = rhythmSummary(goal, ctx, now);
    const words = known ? `${met} of ${known} ${known === 1 ? 'week' : 'weeks'}` : thisWeek ? `${thisWeek} of ${per} this week` : NOTHING;
    return { method, done: met, total: known, pct: known ? met / known : null, words };
  }

  if (method === 'feeling') {
    const cur = weekOf(now);
    let last: Checkin | undefined;
    for (const c of ctx.checkins ?? []) if (c.goalId === goal.id && c.value && c.week <= cur && (!last || c.week > last.week)) last = c;
    const v = last?.value;
    return { method, rating: v, pct: v ? v / 5 : null, words: v ? `feels ${FEELINGS[v - 1]}` : NOTHING };
  }

  const targets = goalTargets(goal).map((k) => {
    const value = resolveKeyResultValue(k, goal, ctx);
    return { id: k.id, title: k.title, value, pct: krProgress(k, value), words: targetWords(k, value), counted: isCounted(k) };
  });
  const pct = targets.reduce((s, t) => s + t.pct, 0) / targets.length;
  return { method, targets, pct, words: targets.length === 1 ? targets[0].words : `${Math.round(pct * 100)}%` };
}

/* ───────────── The same goal, week by week ───────────── */

export interface WeekPoint {
  week: string;
  when: 'past' | 'now' | 'future';
  level: number | null; // how full the week is drawn, 0..1. null = nothing known
  words: string;
  note?: string;
}

/** Steps and numbers show how far along things were. Rhythm and feeling show that week on its own. */
export function goalWeeks(goal: Goal, qKey: string, ctx: GoalCtx, now = new Date()): WeekPoint[] {
  const method = goalMethod(goal);
  const cur = weekOf(now);
  const began = weekOf(new Date(goal.createdAt));
  const steps = method === 'steps' ? goalSteps(goal.id, ctx.tasks) : [];
  const targets = method === 'number' ? goalTargets(goal) : [];
  let seen = false;
  let before: number | null = null; // last week's figure, to say what changed

  return quarterWeeks(qKey).map(({ start: week }) => {
    const note = findCheckin(goal.id, week, ctx)?.note;
    if (week > cur) return { week, when: 'future', level: null, words: 'still to come' };
    const when = week === cur ? 'now' : 'past';
    const point = (level: number | null, words: string): WeekPoint => ({ week, when, level, words, note });
    const change = (n: number, unit?: string) => {
      const d = before == null ? 0 : round(n - before, 2);
      before = n;
      return d ? `, ${d > 0 ? '+' : '−'}${withUnit(Math.abs(d), unit)} that week` : '';
    };

    if (method === 'steps') {
      const total = goal.final?.total ?? steps.length;
      const done = steps.filter((t) => t.status === 'done' && dayDone(t) <= weekEnd(week)).length;
      if (!total || (!done && week < began)) return point(null, 'nothing recorded');
      return point(done / total, `${done} of ${total}${change(done)}`);
    }

    if (method === 'rhythm') {
      const n = rhythmCount(goal, week, ctx);
      if (n) seen = true;
      if (n == null || (!seen && week < began)) return point(null, 'nothing recorded');
      return point(Math.min(1, n / Math.max(1, goal.rhythm?.perWeek ?? 1)), n === 1 ? 'once' : `${n} times`);
    }

    if (method === 'feeling') {
      const v = findCheckin(goal.id, week, ctx)?.value;
      return v ? point(v / 5, `felt ${FEELINGS[v - 1]}`) : point(null, 'nothing recorded');
    }

    const known = targets.flatMap((k) => {
      const v = when === 'now' ? resolveKeyResultValue(k, goal, ctx) : isCounted(k) ? countedValue(k, goal, ctx, weekEnd(week)) : saidBy(goal.id, k.id, week, ctx);
      return v == null || (week < began && !krProgress(k, v)) ? [] : [{ k, v }];
    });
    if (!known.length) return point(null, 'nothing recorded');
    const level = known.reduce((s, x) => s + krProgress(x.k, x.v), 0) / targets.length;
    const words = known.map((x) => targetWords(x.k, x.v)).join(', ');
    return point(level, targets.length === 1 ? words + change(known[0].v, known[0].k.unit) : words);
  });
}

/** The latest number given for a target in or before a week. */
function saidBy(goalId: string, targetId: string, week: string, ctx: GoalCtx): number | null {
  let best: Checkin | undefined;
  for (const c of ctx.checkins ?? []) if (c.goalId === goalId && c.week <= week && c.values?.[targetId] != null && (!best || c.week > best.week)) best = c;
  return best?.values?.[targetId] ?? null;
}

/** Where a goal's number stood at the end of a quarter, for goals that run longer than one. */
export function valueAt(goal: Goal, k: KeyResult, qKey: string, ctx: GoalCtx): number | null {
  const end = quarterBounds(qKey).endStr;
  if (end >= dstr(new Date())) return resolveKeyResultValue(k, goal, ctx);
  return isCounted(k) ? countedValue(k, goal, ctx, end) : saidBy(goal.id, k.id, weekOf(pd(end)), ctx);
}

/* ───────────── One number, for lists and exports ───────────── */

export function goalProgress(goal: Goal, allGoals: Goal[], ctx?: GoalCtx): number {
  if (goal.status === 'done') return 1;
  if (goal.final) return goal.final.pct;
  if (ctx && goal.method && goal.method !== 'number') return readGoal(goal, ctx).pct ?? 0;
  if (goal.keyResults?.length) {
    const sum = goal.keyResults.reduce((acc, kr) => acc + krProgress(kr, ctx ? resolveKeyResultValue(kr, goal, ctx) : kr.current), 0);
    return sum / goal.keyResults.length;
  }
  const kids = allGoals.filter((x) => x.parentId === goal.id && x.status !== 'dropped');
  if (kids.length) return kids.reduce((acc, k) => acc + goalProgress(k, allGoals, ctx), 0) / kids.length;
  const steps = ctx ? goalSteps(goal.id, ctx.tasks) : [];
  if (steps.length) return steps.filter((t) => t.status === 'done').length / steps.length;
  return clamp((goal.progress ?? 0) / 100, 0, 1);
}

export interface GoalTemplate {
  key: string;
  label: string;
  emoji: string;
  title: string;
  why: string;
  area: string;
  horizon: Goal['horizon'];
  notes?: string;
  keyResults: Omit<KeyResult, 'id'>[];
  tasks: string[];
  tracker?: { name: string; icon: string; unit: string; kind: 'number' | 'delta' | 'check'; target?: number };
}

/** Stands for the tracker a template brings along, until it exists. */
export const OWN_TRACKER: KeyResultSource = 'tracker:own';

export const GOAL_TEMPLATES: GoalTemplate[] = [
  {
    key: 'scholarship',
    label: 'Scholarship Application',
    emoji: '🎓',
    title: 'Submit Scholarship Applications',
    why: 'Fund tuition and unlock next academic opportunities.',
    area: 'career',
    horizon: 'quarter',
    notes: 'Deadlines & links:\n- Keep recommendation letters, transcripts, and essay drafts organized here.',
    keyResults: [
      { title: 'Checklist milestones done', start: 0, current: 0, target: 5, unit: 'tasks', source: 'tasks' },
      { title: 'Applications submitted', start: 0, current: 0, target: 5, unit: 'apps', source: 'manual' },
    ],
    tasks: [
      'Shortlist target scholarships & deadlines',
      'Request recommendation letters',
      'Gather official transcripts & CV',
      'Draft personal statement',
      'Proofread & submit primary application',
    ],
    tracker: { name: 'Scholarship prep hrs', icon: '📝', unit: 'hrs', kind: 'delta', target: 1 },
  },
  {
    key: 'school',
    label: 'School / Semester',
    emoji: '📚',
    title: 'Ace This Semester',
    why: 'Stay ahead of coursework, exams, and deep study hours without cramming.',
    area: 'growth',
    horizon: 'quarter',
    notes: 'Courses & exam dates:\n- Course 1:\n- Course 2:\n- Course 3:',
    keyResults: [
      { title: 'Study hours', start: 0, current: 0, target: 100, unit: 'hrs', source: OWN_TRACKER },
      { title: 'Assignments & exams done', start: 0, current: 0, target: 12, unit: 'tasks', source: 'tasks' },
    ],
    tasks: ['Add all exam & assignment deadlines', 'Set daily study block'],
    tracker: { name: 'Study hours', icon: '📚', unit: 'hrs', kind: 'delta', target: 2 },
  },
];

export const makeKRs = (krs: Omit<KeyResult, 'id'>[]): KeyResult[] => krs.map((k) => ({ ...k, id: uid() }));
