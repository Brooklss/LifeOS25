import { clamp, dstr, round, uid } from './utils';
import { isDoneOn, logMap } from './habits';
import { latestMetric, quarterBounds, quarterKey, trackerMetricType } from './trackers';
import type { FocusSession, Goal, Habit, HabitLog, KeyResult, KeyResultSource, Metric, Task, TrackerDef, Workout } from './types';

export interface GoalCtx {
  tasks: Task[];
  focus: FocusSession[];
  workouts: Workout[];
  metrics: Metric[];
  habits: Habit[];
  habitLogs: HabitLog[];
  trackers: TrackerDef[];
}

export function goalWindow(goal: Goal): { startStr: string; endStr: string } {
  if (goal.horizon === 'quarter') {
    const q = quarterBounds(goal.period || quarterKey(new Date(goal.createdAt)));
    return { startStr: q.startStr, endStr: goal.deadline && goal.deadline > q.endStr ? goal.deadline : q.endStr };
  }
  const startStr = dstr(new Date(goal.createdAt));
  const endStr = goal.deadline || '9999-12-31';
  return { startStr, endStr };
}

export function resolveKeyResultValue(kr: KeyResult, goal: Goal, ctx: GoalCtx): number {
  const src: KeyResultSource = kr.source ?? 'manual';
  if (src === 'manual') return kr.current;

  const { startStr, endStr } = goalWindow(goal);
  const goalTaskIds = new Set(ctx.tasks.filter((t) => t.goalId === goal.id).map((t) => t.id));

  if (src === 'tasks') {
    return ctx.tasks.filter((t) => t.goalId === goal.id && !t.parentId && t.status === 'done').length;
  }

  if (src === 'focusHours') {
    const mins = ctx.focus
      .filter((f) => f.completed && (f.goalId === goal.id || (f.taskId && goalTaskIds.has(f.taskId))))
      .reduce((s, f) => s + f.minutes, 0);
    return round(mins / 60, 1);
  }

  if (src === 'workouts') {
    return ctx.workouts.filter((w) => w.date >= startStr && w.date <= endStr).length;
  }

  if (src === 'metric:weight') {
    return latestMetric(ctx.metrics, 'weight')?.value ?? kr.start ?? kr.current;
  }

  if (src === 'metric:calories' || src === 'metric:protein') {
    const type = src.slice('metric:'.length);
    const rows = ctx.metrics.filter((m) => m.type === type && m.date >= startStr && m.date <= endStr);
    if (!rows.length) return kr.start ?? kr.current;
    if (kr.unit?.toLowerCase().includes('day')) {
      return rows.filter((r) => r.value >= kr.target).length;
    }
    return round(rows.reduce((s, r) => s + r.value, 0) / rows.length, 0);
  }

  if (src.startsWith('habit:')) {
    const hid = src.slice('habit:'.length);
    const habit = ctx.habits.find((h) => h.id === hid);
    if (!habit) return kr.current;
    const map = logMap(hid, ctx.habitLogs);
    return Object.keys(map).filter((d) => d >= startStr && d <= endStr && isDoneOn(habit, map, d)).length;
  }

  if (src.startsWith('tracker:')) {
    const tid = src.slice('tracker:'.length);
    const tr = ctx.trackers.find((t) => t.id === tid);
    const type = trackerMetricType(tid);
    const rows = ctx.metrics.filter((m) => m.type === type && m.date >= startStr && m.date <= endStr);
    if (tr?.kind === 'number' || tr?.kind === 'rating') {
      return latestMetric(ctx.metrics, type)?.value ?? kr.start ?? kr.current;
    }
    return round(rows.reduce((s, r) => s + r.value, 0), 1);
  }

  return kr.current;
}

export function krProgress(kr: KeyResult, currentVal = kr.current): number {
  const start = kr.start ?? 0;
  if (kr.target === start) return currentVal >= kr.target ? 1 : 0;
  return clamp((currentVal - start) / (kr.target - start), 0, 1);
}

export function goalProgress(goal: Goal, allGoals: Goal[], ctx?: GoalCtx): number {
  if (goal.status === 'done') return 1;
  if (goal.keyResults?.length) {
    const sum = goal.keyResults.reduce((acc, kr) => {
      const val = ctx ? resolveKeyResultValue(kr, goal, ctx) : kr.current;
      return acc + krProgress(kr, val);
    }, 0);
    return sum / goal.keyResults.length;
  }
  const kids = allGoals.filter((x) => x.parentId === goal.id && x.status !== 'dropped');
  if (kids.length) {
    return kids.reduce((acc, k) => acc + goalProgress(k, allGoals, ctx), 0) / kids.length;
  }
  if (ctx) {
    const linked = ctx.tasks.filter((t) => t.goalId === goal.id && !t.parentId);
    if (linked.length) {
      return linked.filter((t) => t.status === 'done').length / linked.length;
    }
  }
  return clamp((goal.progress ?? 0) / 100, 0, 1);
}

export function isGoalInQuarter(g: Goal, qKey: string): boolean {
  if (g.horizon !== 'quarter') return false;
  return (g.period || quarterKey(new Date(g.createdAt))) === qKey;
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

export const GOAL_TEMPLATES: GoalTemplate[] = [
  {
    key: 'bulking',
    label: 'Gym & Bulking',
    emoji: '🏋️',
    title: 'Gym & Lean Bulk',
    why: 'Build strength, muscle mass, and consistent training habits.',
    area: 'health',
    horizon: 'quarter',
    notes: 'Training split:\n- Push / Pull / Legs or Upper / Lower\n- Target calorie surplus + daily protein goal',
    keyResults: [
      { title: 'Body weight target', start: 70, current: 70, target: 75, unit: 'kg', source: 'metric:weight' },
      { title: 'Workouts completed', start: 0, current: 0, target: 48, unit: 'sessions', source: 'workouts' },
    ],
    tasks: ['Set up training split & starting lifts', 'Plan high-protein staple meals', 'Track morning body weight 3x/week'],
  },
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
      { title: 'Deep study hours', start: 0, current: 0, target: 100, unit: 'hrs', source: 'focusHours' },
      { title: 'Assignments & exams done', start: 0, current: 0, target: 12, unit: 'tasks', source: 'tasks' },
    ],
    tasks: ['Add all exam & assignment deadlines', 'Set daily study block'],
    tracker: { name: 'Study hours', icon: '📚', unit: 'hrs', kind: 'delta', target: 2 },
  },
  {
    key: 'custom',
    label: 'Custom Goal',
    emoji: '🎯',
    title: '',
    why: '',
    area: 'growth',
    horizon: 'quarter',
    keyResults: [{ title: 'Target outcome', start: 0, current: 0, target: 10, unit: '', source: 'manual' }],
    tasks: [],
  },
];

export const makeKRs = (krs: Omit<KeyResult, 'id'>[]): KeyResult[] => krs.map((k) => ({ ...k, id: uid() }));
