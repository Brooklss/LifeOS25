import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { format } from 'date-fns';
import { Plus, Timer, ArrowRight, Check, Sunrise, Moon } from 'lucide-react';
import { useCol, upsert, patch } from '../lib/store';
import { useSettings } from '../lib/settings';
import { useNow } from '../lib/hooks';
import { parseTask } from '../lib/nlp';
import { logMap, isScheduled, isDoneOn } from '../lib/habits';
import { completeTask } from '../lib/actions';
import {
  BUILTIN_METRICS,
  addDailyMetric,
  latestMetric,
  metricMap,
  quarterBounds,
  quarterKey,
  setDailyMetric,
  trackerMetricType,
  useTrackers,
} from '../lib/trackers';
import { goalProgress, isGoalInQuarter, krProgress, resolveKeyResultValue, type GoalCtx } from '../lib/goals';
import { timer } from '../lib/timer';
import { emit, toast } from '../lib/bus';
import { dstr, greeting, todayStr, cn } from '../lib/utils';
import { Card, Button, Input, ProgressBar, Empty, Modal, Textarea, CheckCircle, Select } from '../components/ui';
import { TaskItem } from '../components/TaskItem';
import { TaskEditor } from '../components/TaskEditor';
import { HabitRow } from '../components/HabitRow';
import { MOODS } from '../components/Mood';
import { addDays } from 'date-fns';
import type { Goal, Task, TrackerDef } from '../lib/types';

export default function Today() {
  const [s] = useSettings();
  const now = useNow();
  const nav = useNavigate();
  const today = todayStr();

  const tasks = useCol('tasks');
  const projects = useCol('projects');
  const goals = useCol('goals');
  const habits = useCol('habits');
  const habitLogs = useCol('habitLogs');
  const focus = useCol('focusSessions');
  const moods = useCol('moods');
  const metrics = useCol('metrics');
  const workouts = useCol('workouts');
  const trackers = useTrackers();

  const [quickText, setQuickText] = useState('');
  const [quickGoalId, setQuickGoalId] = useState('');
  const [editing, setEditing] = useState<Task | null>(null);
  const [shutdown, setShutdown] = useState(false);

  const curQ = quarterKey(now);
  const qb = quarterBounds(curQ);

  const goalCtx: GoalCtx = useMemo(
    () => ({ tasks, focus, workouts, metrics, habits, habitLogs, trackers }),
    [tasks, focus, workouts, metrics, habits, habitLogs, trackers],
  );

  const activeGoals = useMemo(() => {
    const qGoals = goals.filter((g) => g.status === 'active' && isGoalInQuarter(g, curQ));
    return qGoals.length ? qGoals : goals.filter((g) => g.status === 'active').slice(0, 4);
  }, [goals, curQ]);

  const todayTasks = useMemo(
    () =>
      tasks
        .filter((t) => !t.parentId && t.status !== 'done' && ((t.due && t.due <= today) || t.mit === today))
        .sort((a, b) => Number(!!b.frog) - Number(!!a.frog) || a.priority - b.priority || (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99')),
    [tasks, today],
  );
  const inboxNext = useMemo(
    () =>
      tasks
        .filter((t) => !t.parentId && t.status !== 'done' && !(t.due && t.due <= today) && t.mit !== today)
        .sort((a, b) => a.priority - b.priority)
        .slice(0, 5),
    [tasks, today],
  );
  const doneToday = tasks.filter((t) => t.completedAt && dstr(new Date(t.completedAt)) === today);

  const activeHabits = habits
    .filter((h) => h.kind === 'build' && !h.archived && (h.frequency === 'weekly' || isScheduled(h, now)))
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const habitsDone = activeHabits.filter((h) => isDoneOn(h, logMap(h.id, habitLogs), today)).length;

  const pinnedBuiltins = BUILTIN_METRICS.filter((b) => (s.pinnedMetrics ?? ['weight', 'calories', 'protein']).includes(b.type));
  const pinnedCustom = trackers.filter((t) => t.pinnedToday !== false);
  const loggedMood = moods.filter((x) => x.date === today).sort((a, b) => b.time - a.time)[0];
  const todayFocusMin = focus
    .filter((f) => f.completed && dstr(new Date(f.start)) === today)
    .reduce((acc, f) => acc + f.minutes, 0);

  const addQuick = async (e: React.FormEvent) => {
    e.preventDefault();
    const parsed = parseTask(quickText);
    if (!parsed.title) return;
    await upsert('tasks', {
      title: parsed.title,
      status: 'todo',
      priority: parsed.priority,
      due: parsed.due ?? today,
      dueTime: parsed.dueTime,
      tags: parsed.tags,
      context: parsed.context,
      estimate: parsed.estimate,
      recurrence: parsed.recurrence,
      frog: parsed.frog,
      goalId: quickGoalId || undefined,
      list: 'next',
      order: Date.now(),
    });
    setQuickText('');
  };

  return (
    <div className="space-y-6">
      {/* Calm Header */}
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <div className="text-xs uppercase tracking-widest text-muted">{format(now, 'EEEE, MMMM d')}</div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-0.5">
            {greeting(now)}
            {s.name ? `, ${s.name}` : ''}
          </h1>
        </div>
        <div className="flex items-center gap-2">
          {todayFocusMin > 0 && <span className="text-xs text-muted px-2.5 py-1.5 rounded-xl bg-surface border border-line tabular-nums">{todayFocusMin}m focused</span>}
          <Button size="sm" icon={<Timer size={14} />} onClick={() => nav('/focus')}>
            Focus
          </Button>
          {now.getHours() >= 16 && (
            <Button size="sm" variant="ghost" icon={<Moon size={14} />} onClick={() => setShutdown(true)}>
              Wrap up
            </Button>
          )}
        </div>
      </div>

      {/* Inline Quick Capture */}
      <form onSubmit={(e) => void addQuick(e)} className="card !p-2.5 flex flex-wrap sm:flex-nowrap items-center gap-2">
        <Input
          value={quickText}
          onChange={(e) => setQuickText(e.target.value)}
          placeholder="Add a task for today (e.g. Review essay 4pm !1 45m)…"
          className="!bg-transparent !border-0 focus:!shadow-none flex-1 min-w-[200px]"
        />
        {activeGoals.length > 0 && (
          <Select value={quickGoalId} onChange={(e) => setQuickGoalId(e.target.value)} className="!w-auto text-xs !py-1.5">
            <option value="">No goal</option>
            {activeGoals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </Select>
        )}
        <Button type="submit" variant="primary" size="sm" disabled={!quickText.trim()} icon={<Plus size={15} />}>
          Add
        </Button>
      </form>

      {/* Quarterly Goals Strip */}
      <section className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">{qb.label} Goals</h2>
          <Link to="/goals" className="text-xs text-muted hover:text-fg flex items-center gap-1">
            Manage <ArrowRight size={12} />
          </Link>
        </div>
        {activeGoals.length ? (
          <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
            {activeGoals.slice(0, 6).map((g) => {
              const p = goalProgress(g, goals, goalCtx);
              const firstKr = g.keyResults?.[0];
              const firstVal = firstKr ? resolveKeyResultValue(firstKr, g, goalCtx) : null;
              const openCount = tasks.filter((t) => t.goalId === g.id && !t.parentId && t.status !== 'done').length;
              return (
                <Card key={g.id} hover onClick={() => nav(`/goals?open=${g.id}`)} className="!p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm truncate">{g.title}</span>
                    <span className="text-xs font-bold tabular-nums text-muted">{Math.round(p * 100)}%</span>
                  </div>
                  <ProgressBar value={p} height={5} />
                  <div className="flex items-center justify-between text-[11px] text-muted">
                    <span className="truncate">
                      {firstKr ? `${firstKr.title}: ${firstVal}/${firstKr.target} ${firstKr.unit ?? ''}` : `${Math.round(p * 100)}% complete`}
                    </span>
                    <span className="shrink-0 ml-2">{openCount} left</span>
                  </div>
                </Card>
              );
            })}
          </div>
        ) : (
          <Card className="!p-4 flex items-center justify-between gap-3">
            <span className="text-sm text-muted">No quarterly goals yet — set your Gym, School, or other goals in seconds.</span>
            <Button size="sm" variant="primary" onClick={() => nav('/goals')}>
              Add goals
            </Button>
          </Card>
        )}
      </section>

      {/* Main 2-column Execution Grid */}
      <div className="grid lg:grid-cols-[1.5fr_1fr] gap-6">
        {/* Left: Tasks */}
        <div className="space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">Today&apos;s tasks · {todayTasks.length}</h2>
            <Link to="/tasks" className="text-xs text-muted hover:text-fg flex items-center gap-1">
              All tasks <ArrowRight size={12} />
            </Link>
          </div>
          <Card className="!p-2">
            <AnimatePresence initial={false}>
              {todayTasks.map((t) => (
                <TaskItem
                  key={t.id}
                  task={t}
                  project={projects.find((p) => p.id === t.projectId)}
                  onOpen={setEditing}
                  subCount={tasks.filter((x) => x.parentId === t.id && x.status !== 'done').length}
                />
              ))}
            </AnimatePresence>
            {!todayTasks.length && (
              <Empty
                icon={<Sunrise size={26} className="mx-auto text-muted" />}
                title="Nothing due today"
                body={doneToday.length ? `${doneToday.length} completed today.` : 'Add something above or pick from your goal tasks.'}
                action={
                  <Button size="sm" onClick={() => emit('openQuickAdd', {})}>
                    Add task
                  </Button>
                }
              />
            )}
            {doneToday.length > 0 && (
              <details className="px-3 py-2 border-t border-line/60 mt-1">
                <summary className="text-xs text-muted cursor-pointer">Completed today ({doneToday.length})</summary>
                <div className="mt-1">
                  {doneToday.map((t) => (
                    <TaskItem key={t.id} task={{ ...t, status: t.recurrence ? 'done' : t.status }} compact onOpen={setEditing} />
                  ))}
                </div>
              </details>
            )}
          </Card>

          {!todayTasks.length && inboxNext.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-semibold uppercase tracking-widest text-muted">Up next (unscheduled)</div>
              <Card className="!p-2">
                {inboxNext.map((t) => (
                  <TaskItem key={t.id} task={t} onOpen={setEditing} compact />
                ))}
              </Card>
            </div>
          )}
        </div>

        {/* Right: Quick Daily Log + Habits */}
        <div className="space-y-5">
          {/* Quick Daily Trackers */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">Daily log</h2>
              <Link to="/track" className="text-xs text-muted hover:text-fg flex items-center gap-1">
                All trackers <ArrowRight size={12} />
              </Link>
            </div>
            <Card className="!p-3 space-y-2.5">
              {pinnedBuiltins.map((b) => (
                <BuiltinQuickRow
                  key={b.type}
                  meta={b}
                  today={today}
                  goalVal={b.goalOf(s)}
                  map={metricMap(metrics, b.type)}
                  latest={latestMetric(metrics, b.type)}
                />
              ))}
              {pinnedCustom.map((tr) => (
                <CustomQuickRow key={tr.id} tracker={tr} today={today} map={metricMap(metrics, trackerMetricType(tr.id))} />
              ))}
              {!pinnedBuiltins.length && !pinnedCustom.length && (
                <div className="text-xs text-muted py-2 text-center">
                  No metrics pinned. <Link to="/track" className="underline">Configure trackers</Link>
                </div>
              )}
            </Card>
          </section>

          {/* Habits */}
          <section className="space-y-2.5">
            <div className="flex items-center justify-between">
              <h2 className="text-xs font-semibold uppercase tracking-widest text-muted">
                Habits · {habitsDone}/{activeHabits.length}
              </h2>
              <Link to="/track" className="text-xs text-muted hover:text-fg flex items-center gap-1">
                Manage <ArrowRight size={12} />
              </Link>
            </div>
            {activeHabits.length ? (
              <div className="space-y-1.5">
                {activeHabits.map((h) => (
                  <HabitRow key={h.id} habit={h} logs={logMap(h.id, habitLogs)} />
                ))}
              </div>
            ) : (
              <Card className="!p-4 text-center text-xs text-muted">
                No habits yet. <Link to="/track" className="underline text-fg">Add one</Link>
              </Card>
            )}
          </section>

          {/* Minimal 1-line Mood Check-in */}
          <Card className="!p-3.5">
            <div className="flex items-center justify-between mb-2">
              <span className="text-xs font-semibold uppercase tracking-widest text-muted">Check-in</span>
              {loggedMood && <span className="text-xs text-muted">{MOODS.find((m) => m.v === loggedMood.mood)?.label}</span>}
            </div>
            <div className="flex gap-1.5">
              {MOODS.map((m) => {
                const active = loggedMood?.mood === m.v;
                return (
                  <button
                    key={m.v}
                    onClick={async () => {
                      await upsert('moods', {
                        date: today,
                        time: Date.now(),
                        mood: m.v,
                        energy: loggedMood?.energy ?? m.v,
                        emotions: [],
                        activities: [],
                      });
                      toast('Logged', m.label, 'success');
                    }}
                    title={m.label}
                    className={cn(
                      'flex-1 py-1.5 rounded-xl text-lg border transition',
                      active ? 'border-fg bg-surface-3' : 'border-line bg-surface-2 hover:bg-surface-3',
                    )}
                  >
                    {m.emoji}
                  </button>
                );
              })}
            </div>
          </Card>
        </div>
      </div>

      <Shutdown open={shutdown} onClose={() => setShutdown(false)} />
      <TaskEditor task={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function BuiltinQuickRow({
  meta,
  today,
  goalVal,
  map,
  latest,
}: {
  meta: (typeof BUILTIN_METRICS)[number];
  today: string;
  goalVal?: number;
  map: Record<string, number>;
  latest: { date: string; value: number } | null;
}) {
  const [val, setVal] = useState('');
  const todayVal = map[today];

  const submit = async () => {
    const n = Number(val);
    if (Number.isNaN(n) || !val.trim()) return;
    if (meta.kind === 'delta') await addDailyMetric(meta.type, n, today);
    else await setDailyMetric(meta.type, n, today);
    setVal('');
  };

  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-base">{meta.icon}</span>
      <div className="flex-1 min-w-0">
        <div className="font-medium text-xs">{meta.label}</div>
        <div className="text-[11px] text-muted tabular-nums">
          {meta.kind === 'delta'
            ? `${todayVal ?? 0}${goalVal ? ` / ${goalVal}` : ''} ${meta.unit}`
            : todayVal != null
              ? `${todayVal} ${meta.unit}`
              : latest
                ? `Last: ${latest.value} ${meta.unit}`
                : 'Not logged'}
        </div>
      </div>
      {meta.presets?.map((p) => (
        <button
          key={p}
          onClick={() => void addDailyMetric(meta.type, p, today)}
          className="px-2 py-1 rounded-lg bg-surface-2 hover:bg-surface-3 text-[11px] font-medium tabular-nums"
        >
          +{p}
        </button>
      ))}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
        className="flex items-center gap-1"
      >
        <Input
          type="number"
          step={meta.step ?? 'any'}
          value={val}
          onChange={(e) => setVal(e.target.value)}
          placeholder={meta.kind === 'delta' ? '+' : meta.unit}
          className="!w-16 !py-1 !px-2 text-xs text-right tabular-nums"
        />
      </form>
    </div>
  );
}

function CustomQuickRow({
  tracker,
  today,
  map,
}: {
  tracker: TrackerDef;
  today: string;
  map: Record<string, number>;
}) {
  const [val, setVal] = useState('');
  const type = trackerMetricType(tracker.id);
  const todayVal = map[today];

  const submit = async () => {
    const n = Number(val);
    if (Number.isNaN(n) || !val.trim()) return;
    if (tracker.kind === 'delta') await addDailyMetric(type, n, today);
    else await setDailyMetric(type, n, today);
    setVal('');
  };

  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="text-base">{tracker.icon || '📊'}</span>
      <div className="flex-1 min-w-0">
        <div className="font-medium text-xs truncate">{tracker.name}</div>
        <div className="text-[11px] text-muted tabular-nums">
          {tracker.kind === 'check'
            ? todayVal
              ? 'Done today'
              : 'Not yet'
            : `${todayVal ?? 0}${tracker.target ? ` / ${tracker.target}` : ''} ${tracker.unit ?? ''}`}
        </div>
      </div>
      {tracker.kind === 'check' ? (
        <CheckCircle checked={!!todayVal} size={24} onClick={() => void setDailyMetric(type, todayVal ? 0 : 1, today)} />
      ) : tracker.kind === 'rating' ? (
        <div className="flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              onClick={() => void setDailyMetric(type, n, today)}
              className={cn('w-6 h-6 rounded-lg text-xs font-medium', todayVal === n ? 'grad-bg' : 'bg-surface-2 text-muted')}
            >
              {n}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex items-center gap-1">
          {tracker.kind === 'delta' && (
            <button
              onClick={() => void addDailyMetric(type, 1, today)}
              className="px-2 py-1 rounded-lg bg-surface-2 hover:bg-surface-3 text-[11px] font-medium"
            >
              +1
            </button>
          )}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void submit();
            }}
          >
            <Input
              type="number"
              step="any"
              value={val}
              onChange={(e) => setVal(e.target.value)}
              placeholder={tracker.unit || '#'}
              className="!w-16 !py-1 !px-2 text-xs text-right tabular-nums"
            />
          </form>
        </div>
      )}
    </div>
  );
}

function Shutdown({ open, onClose }: { open: boolean; onClose: () => void }) {
  const today = todayStr();
  const tomorrow = dstr(addDays(new Date(), 1));
  const tasks = useCol('tasks');
  const [wins, setWins] = useState('');
  const [tomorrowTop, setTomorrowTop] = useState('');
  const done = tasks.filter((t) => t.completedAt && dstr(new Date(t.completedAt)) === today);
  const openTasks = tasks.filter((t) => t.status !== 'done' && !t.parentId && t.due && t.due <= today);

  const finish = async () => {
    for (const t of openTasks) await patch('tasks', t.id, { due: tomorrow });
    if (tomorrowTop.trim()) await upsert('tasks', { title: tomorrowTop.trim(), due: tomorrow, mit: tomorrow, priority: 1, status: 'todo', list: 'next' });
    await upsert('reviews', { id: `daily_${today}`, type: 'daily', period: today, answers: { wins, tomorrow: tomorrowTop, completed: String(done.length) } });
    toast('Wrapped up', `${done.length} completed today`, 'success');
    setWins('');
    setTomorrowTop('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Daily wrap-up"
      size="md"
      footer={
        <Button variant="primary" icon={<Check size={15} />} onClick={() => void finish()}>
          Done for today
        </Button>
      }
    >
      <div className="space-y-4">
        <div className="text-sm text-muted">
          <b className="text-fg">{done.length}</b> tasks completed today.
          {openTasks.length > 0 && ` ${openTasks.length} unfinished task${openTasks.length > 1 ? 's' : ''} will roll over to tomorrow.`}
        </div>
        <div>
          <div className="text-xs font-medium text-muted uppercase tracking-wide mb-1">Notes / wins</div>
          <Textarea value={wins} onChange={(e) => setWins(e.target.value)} placeholder="What went well today?" rows={3} />
        </div>
        <div>
          <div className="text-xs font-medium text-muted uppercase tracking-wide mb-1">Tomorrow&apos;s top priority</div>
          <Input value={tomorrowTop} onChange={(e) => setTomorrowTop(e.target.value)} placeholder="One thing to tackle first tomorrow" />
        </div>
      </div>
    </Modal>
  );
}
