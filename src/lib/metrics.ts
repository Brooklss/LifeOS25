import { addDays } from 'date-fns';
import type { FocusSession, Habit, HabitLog, JournalEntry, Metric, Mood, SleepLog, Task, Workout } from './types';
import type { Settings } from './settings';
import { isDoneOn, isScheduled, logMap } from './habits';
import { avg, clamp, dstr, round } from './utils';

export interface DayMetrics {
  date: string;
  tasksDone: number;
  habitsPct: number | null;
  focusMin: number;
  mood: number | null;
  energy: number | null;
  sleep: number | null;
  exercised: boolean;
  journaled: boolean;
  water: number;
  steps: number;
  score: number;
}

export interface MetricSources {
  tasks: Task[];
  habits: Habit[];
  habitLogs: HabitLog[];
  focus: FocusSession[];
  moods: Mood[];
  sleep: SleepLog[];
  metrics: Metric[];
  journal: JournalEntry[];
  workouts: Workout[];
}

export function buildDays(src: MetricSources, days: number, s: Settings, end = new Date()): DayMetrics[] {
  const builds = src.habits.filter((h) => h.kind === 'build' && !h.archived);
  const maps = Object.fromEntries(builds.map((h) => [h.id, logMap(h.id, src.habitLogs)]));
  const tasksByDay: Record<string, number> = {};
  for (const t of src.tasks) {
    if (t.completedAt) {
      const k = dstr(new Date(t.completedAt));
      tasksByDay[k] = (tasksByDay[k] ?? 0) + 1;
    }
  }
  const focusByDay: Record<string, number> = {};
  for (const f of src.focus) if (f.completed) {
    const k = dstr(new Date(f.start));
    focusByDay[k] = (focusByDay[k] ?? 0) + f.minutes;
  }
  const moodByDay: Record<string, Mood[]> = {};
  for (const m of src.moods) (moodByDay[m.date] ??= []).push(m);
  const sleepByDay = Object.fromEntries(src.sleep.map((x) => [x.date, x.hours]));
  const metricBy = (type: string) => Object.fromEntries(src.metrics.filter((m) => m.type === type).map((m) => [m.date, m.value]));
  const water = metricBy('water');
  const steps = metricBy('steps');
  const journalDays = new Set(src.journal.map((j) => j.date));
  const workoutDays = new Set(src.workouts.map((w) => w.date));

  const out: DayMetrics[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = addDays(end, -i);
    const ds = dstr(d);
    const sched = builds.filter((h) => h.frequency !== 'weekly' && isScheduled(h, d) && dstr(new Date(h.createdAt)) <= ds);
    const done = sched.filter((h) => isDoneOn(h, maps[h.id], ds)).length;
    const moods = moodByDay[ds] ?? [];
    const m: DayMetrics = {
      date: ds,
      tasksDone: tasksByDay[ds] ?? 0,
      habitsPct: sched.length ? done / sched.length : null,
      focusMin: focusByDay[ds] ?? 0,
      mood: moods.length ? round(avg(moods.map((x) => x.mood))) : null,
      energy: moods.length ? round(avg(moods.map((x) => x.energy))) : null,
      sleep: sleepByDay[ds] ?? null,
      exercised: workoutDays.has(ds) || (steps[ds] ?? 0) >= s.stepsGoal,
      journaled: journalDays.has(ds),
      water: water[ds] ?? 0,
      steps: steps[ds] ?? 0,
      score: 0,
    };
    m.score = lifeScore(m, s);
    out.push(m);
  }
  return out;
}

/** 0–100 daily Life Score. */
export function lifeScore(m: DayMetrics, s: Settings) {
  const parts = [
    [20, clamp(m.tasksDone / 3, 0, 1)],
    [25, m.habitsPct ?? 0],
    [20, clamp(m.focusMin / Math.max(1, s.focusGoal), 0, 1)],
    [10, m.journaled || m.mood != null ? 1 : 0],
    [10, m.sleep != null ? clamp(m.sleep / s.sleepGoal, 0, 1) : 0],
    [10, m.exercised ? 1 : clamp(m.steps / s.stepsGoal, 0, 1)],
    [5, clamp(m.water / Math.max(1, s.waterGoal), 0, 1)],
  ] as const;
  return Math.round(parts.reduce((n, [w, v]) => n + w * v, 0));
}

export interface Insight {
  text: string;
  delta: number;
  positive: boolean;
  emoji: string;
}

/** Correlation engine: compares outcomes on days with vs. without each driver. */
export function insights(days: DayMetrics[]): Insight[] {
  const drivers: [string, string, (d: DayMetrics) => boolean | null][] = [
    ['you sleep 7h+', '😴', (d) => (d.sleep == null ? null : d.sleep >= 7)],
    ['you exercise', '💪', (d) => d.exercised],
    ['you journal', '✍️', (d) => d.journaled],
    ['you do 1h+ deep work', '🎯', (d) => d.focusMin >= 60],
    ['you hit 80%+ of habits', '🔥', (d) => (d.habitsPct == null ? null : d.habitsPct >= 0.8)],
    ['you drink enough water', '💧', (d) => d.water >= 6],
  ];
  const outcomes: [string, (d: DayMetrics) => number | null, string][] = [
    ['mood', (d) => d.mood, 'Your mood'],
    ['energy', (d) => d.energy, 'Your energy'],
    ['focus', (d) => (d.focusMin || null), 'Your focus time'],
    ['tasks', (d) => d.tasksDone, 'The number of tasks you finish'],
    ['score', (d) => d.score, 'Your Life Score'],
  ];
  const res: Insight[] = [];
  for (const [dl, emoji, dfn] of drivers) {
    for (const [ok, ofn, olabel] of outcomes) {
      if ((dl.includes('deep work') && ok === 'focus') || (dl.includes('habits') && ok === 'score')) continue;
      const yes: number[] = [];
      const no: number[] = [];
      for (const d of days) {
        const dv = dfn(d);
        const ov = ofn(d);
        if (dv == null || ov == null) continue;
        (dv ? yes : no).push(ov);
      }
      if (yes.length < 10 || no.length < 10) continue; // fewer days than this is chance, not a pattern
      const a = avg(yes);
      const b = avg(no);
      if (b <= 0) continue;
      const delta = (a - b) / b;
      if (Math.abs(delta) < 0.1) continue;
      res.push({
        text: `${olabel} is ${Math.round(Math.abs(delta) * 100)}% ${delta > 0 ? 'higher' : 'lower'} on days ${dl}.`,
        delta,
        positive: delta > 0,
        emoji,
      });
    }
  }
  return res.sort((x, y) => Math.abs(y.delta) - Math.abs(x.delta)).slice(0, 8);
}

export function pearson(xs: number[], ys: number[]) {
  const n = xs.length;
  if (n < 3) return 0;
  const mx = avg(xs);
  const my = avg(ys);
  let num = 0, dx = 0, dy = 0;
  for (let i = 0; i < n; i++) {
    num += (xs[i] - mx) * (ys[i] - my);
    dx += (xs[i] - mx) ** 2;
    dy += (ys[i] - my) ** 2;
  }
  return dx && dy ? num / Math.sqrt(dx * dy) : 0;
}
