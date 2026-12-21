import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { addDays, format } from 'date-fns';
import {
  SlidersHorizontal, Plus, Trash2, Dumbbell, Flame, FileText, Pin, PinOff,
  Minus, Moon, Check, ArrowUpRight,
} from 'lucide-react';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, ReferenceLine,
} from 'recharts';
import { useCol, upsert, patch, remove } from '../lib/store';
import { useSettings } from '../lib/settings';
import { removeWithUndo } from '../lib/actions';
import { award } from '../lib/xp';
import { toast } from '../lib/bus';
import {
  HABIT_COLORS, HABIT_ICONS, bestStreak, completionRate, currentStreak, isDoneOn, isScheduled, logMap,
} from '../lib/habits';
import {
  BUILTIN_METRICS, addDailyMetric, latestMetric, metricMap, recentDateSeries, saveTracker, setDailyMetric, trackerMetricType, useTrackers,
} from '../lib/trackers';
import { cn, dstr, pd, round, sum, timeToMin, todayStr, uid } from '../lib/utils';
import {
  Card, PageHeader, Tabs, Button, Input, Textarea, Select, Field, Modal, Empty,
  CheckCircle, Chip, ColorPicker, EmojiPicker, Stat, Stars,
} from '../components/ui';
import { HabitRow } from '../components/HabitRow';
import type { Habit, TrackerDef, Workout } from '../lib/types';

type Tab = 'trackers' | 'body' | 'habits' | 'notes';
const tip = { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12 };
const axis = { fill: 'var(--muted)', fontSize: 11 };

export default function Track() {
  const [tab, setTab] = useState<Tab>('trackers');
  return (
    <div className="space-y-5">
      <PageHeader
        icon={<SlidersHorizontal size={20} />}
        title="Track"
        subtitle="Track anything — gym, bulking macros, study hours, habits, or quick notes."
        actions={
          <div className="hidden sm:flex items-center gap-1.5 text-xs text-muted">
            <Link to="/finance" className="px-2.5 py-1.5 rounded-xl bg-surface border border-line hover:text-fg flex items-center gap-1">
              Finance <ArrowUpRight size={12} />
            </Link>
            <Link to="/learn" className="px-2.5 py-1.5 rounded-xl bg-surface border border-line hover:text-fg flex items-center gap-1">
              Learning <ArrowUpRight size={12} />
            </Link>
          </div>
        }
      />

      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'trackers', label: 'Trackers', icon: <SlidersHorizontal size={14} /> },
          { key: 'body', label: 'Gym & Body', icon: <Dumbbell size={14} /> },
          { key: 'habits', label: 'Habits', icon: <Flame size={14} /> },
          { key: 'notes', label: 'Notes & Log', icon: <FileText size={14} /> },
        ]}
      />

      {tab === 'trackers' && <TrackersTab />}
      {tab === 'body' && <BodyGymTab />}
      {tab === 'habits' && <HabitsTab />}
      {tab === 'notes' && <NotesLogTab />}
    </div>
  );
}

/* ───────────── Custom & Built-in Trackers ───────────── */
function TrackersTab() {
  const [s, updateSettings] = useSettings();
  const metrics = useCol('metrics');
  const goals = useCol('goals').filter((g) => g.status === 'active');
  const trackers = useTrackers();
  const [editing, setEditing] = useState<Partial<TrackerDef> | null>(null);
  const today = todayStr();
  const last14 = useMemo(() => recentDateSeries(14), []);
  const pinnedBuiltins = s.pinnedMetrics ?? ['weight', 'calories', 'protein'];

  const toggleBuiltinPin = (type: string) => {
    const next = pinnedBuiltins.includes(type)
      ? pinnedBuiltins.filter((x) => x !== type)
      : [...pinnedBuiltins, type];
    void updateSettings({ pinnedMetrics: next });
  };

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="text-sm text-muted">Pin metrics to Today for 1-tap logging, or create custom trackers for any goal.</div>
        <Button
          variant="primary"
          size="sm"
          icon={<Plus size={15} />}
          onClick={() => setEditing({ kind: 'delta', icon: '📊', pinnedToday: true })}
        >
          New custom tracker
        </Button>
      </div>

      {/* Custom Trackers */}
      {trackers.length > 0 && (
        <div className="grid md:grid-cols-2 gap-3">
          {trackers.map((tr) => {
            const mType = trackerMetricType(tr.id);
            const map = metricMap(metrics, mType);
            const todayVal = map[today];
            const goal = goals.find((g) => g.id === tr.goalId);
            const total14 = round(sum(last14.map((d) => map[d] ?? 0)), 1);
            return (
              <TrackerCard
                key={tr.id}
                tracker={tr}
                today={today}
                todayVal={todayVal}
                goalTitle={goal?.title}
                last14={last14}
                map={map}
                total14={total14}
                onEdit={() => setEditing(tr)}
                onTogglePin={() => void saveTracker({ ...tr, pinnedToday: !tr.pinnedToday })}
              />
            );
          })}
        </div>
      )}

      {/* Built-in Daily Metrics */}
      <div>
        <div className="text-xs font-semibold uppercase tracking-widest text-muted mb-2.5">Core body & health metrics</div>
        <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {BUILTIN_METRICS.map((b) => {
            const map = metricMap(metrics, b.type);
            const todayVal = map[today];
            const latest = latestMetric(metrics, b.type);
            const goalVal = b.goalOf(s);
            const pinned = pinnedBuiltins.includes(b.type);
            return (
              <Card key={b.type} className="!p-4 space-y-3">
                <div className="flex items-center gap-2">
                  <span className="text-xl">{b.icon}</span>
                  <div className="flex-1">
                    <div className="font-semibold text-sm">{b.label}</div>
                    <div className="text-xs text-muted tabular-nums">
                      {todayVal != null
                        ? `${todayVal}${goalVal ? ` / ${goalVal}` : ''} ${b.unit}`
                        : latest
                          ? `Last (${latest.date}): ${latest.value} ${b.unit}`
                          : 'No data yet'}
                    </div>
                  </div>
                  <button
                    onClick={() => toggleBuiltinPin(b.type)}
                    title={pinned ? 'Pinned on Today' : 'Pin to Today'}
                    className={cn('p-1.5 rounded-lg text-xs', pinned ? 'text-fg bg-surface-3' : 'text-faint hover:text-muted')}
                  >
                    {pinned ? <Pin size={14} /> : <PinOff size={14} />}
                  </button>
                </div>
                <QuickLogBar
                  kind={b.kind}
                  unit={b.unit}
                  presets={b.presets}
                  onLog={(n) => void (b.kind === 'delta' ? addDailyMetric(b.type, n, today) : setDailyMetric(b.type, n, today))}
                />
                <MiniStrip dates={last14} map={map} target={goalVal} />
              </Card>
            );
          })}
        </div>
      </div>

      {!trackers.length && (
        <Card className="!p-6">
          <Empty
            icon="📊"
            title="Track anything else"
            body="Need to track study hours, scholarship applications, pages read, budget spent, or daily check-ins? Create a custom tracker and link it to any goal."
            action={
              <Button variant="primary" size="sm" icon={<Plus size={14} />} onClick={() => setEditing({ kind: 'delta', icon: '📚', pinnedToday: true })}>
                Create custom tracker
              </Button>
            }
          />
        </Card>
      )}

      <TrackerEditor tracker={editing} goals={goals} onClose={() => setEditing(null)} />
    </div>
  );
}

function TrackerCard({
  tracker,
  today,
  todayVal,
  goalTitle,
  last14,
  map,
  total14,
  onEdit,
  onTogglePin,
}: {
  tracker: TrackerDef;
  today: string;
  todayVal: number | undefined;
  goalTitle?: string;
  last14: string[];
  map: Record<string, number>;
  total14: number;
  onEdit: () => void;
  onTogglePin: () => void;
}) {
  const mType = trackerMetricType(tracker.id);
  return (
    <Card className="!p-4 space-y-3">
      <div className="flex items-start gap-2.5">
        <span className="text-2xl">{tracker.icon || '📊'}</span>
        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="font-semibold text-sm truncate">{tracker.name}</span>
            {goalTitle && <Chip>{goalTitle}</Chip>}
          </div>
          <div className="text-xs text-muted tabular-nums mt-0.5">
            Today:{' '}
            <b className="text-fg">
              {tracker.kind === 'check'
                ? todayVal
                  ? 'Done'
                  : 'Not yet'
                : `${todayVal ?? 0}${tracker.target ? ` / ${tracker.target}` : ''} ${tracker.unit ?? ''}`}
            </b>
            {' · '}14d: {tracker.kind === 'check' ? `${last14.filter((d) => map[d]).length}/14d` : `${total14} ${tracker.unit ?? ''}`}
          </div>
        </div>
        <button
          onClick={onTogglePin}
          title={tracker.pinnedToday ? 'Pinned on Today' : 'Pin to Today'}
          className={cn('p-1.5 rounded-lg', tracker.pinnedToday ? 'text-fg bg-surface-3' : 'text-faint hover:text-muted')}
        >
          {tracker.pinnedToday ? <Pin size={14} /> : <PinOff size={14} />}
        </button>
        <Button size="sm" variant="ghost" onClick={onEdit}>
          Edit
        </Button>
      </div>

      {tracker.kind === 'check' ? (
        <div className="flex items-center justify-between bg-surface-2 rounded-xl px-3 py-2">
          <span className="text-xs text-muted">Mark today complete</span>
          <CheckCircle checked={!!todayVal} size={24} onClick={() => void setDailyMetric(mType, todayVal ? 0 : 1, today)} />
        </div>
      ) : tracker.kind === 'rating' ? (
        <div className="flex gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <button
              key={n}
              onClick={() => void setDailyMetric(mType, n, today)}
              className={cn('flex-1 py-1.5 rounded-xl text-sm font-semibold', todayVal === n ? 'grad-bg' : 'bg-surface-2 text-muted')}
            >
              {n}
            </button>
          ))}
        </div>
      ) : (
        <QuickLogBar
          kind={tracker.kind}
          unit={tracker.unit}
          presets={tracker.kind === 'delta' ? [1] : undefined}
          onLog={(n) => void (tracker.kind === 'delta' ? addDailyMetric(mType, n, today) : setDailyMetric(mType, n, today))}
        />
      )}

      <MiniStrip dates={last14} map={map} target={tracker.target} />
    </Card>
  );
}

function QuickLogBar({
  kind,
  unit,
  presets,
  onLog,
}: {
  kind: 'number' | 'delta';
  unit?: string;
  presets?: number[];
  onLog: (n: number) => void;
}) {
  const [val, setVal] = useState('');
  return (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        const n = Number(val);
        if (!val.trim() || Number.isNaN(n)) return;
        onLog(n);
        setVal('');
      }}
      className="flex items-center gap-1.5"
    >
      {presets?.map((p) => (
        <Button key={p} type="button" size="sm" variant="soft" onClick={() => onLog(p)}>
          +{p}
        </Button>
      ))}
      <Input
        type="number"
        step="any"
        value={val}
        onChange={(e) => setVal(e.target.value)}
        placeholder={kind === 'delta' ? `Add ${unit || 'value'}` : `Set ${unit || 'value'}`}
        className="!py-1.5 text-xs flex-1"
      />
      <Button type="submit" size="sm" variant="primary" disabled={!val.trim()}>
        Log
      </Button>
    </form>
  );
}

function MiniStrip({ dates, map, target }: { dates: string[]; map: Record<string, number>; target?: number }) {
  const max = Math.max(target ?? 0, ...dates.map((d) => map[d] ?? 0), 1);
  return (
    <div className="flex items-end gap-1 h-7">
      {dates.map((d) => {
        const v = map[d] ?? 0;
        const pct = v > 0 ? Math.max(18, Math.min(100, Math.round((v / max) * 100))) : 10;
        const hit = target ? v >= target : v > 0;
        return (
          <div
            key={d}
            title={`${d}: ${v}`}
            className={cn('flex-1 rounded-sm transition-all', v === 0 ? 'bg-surface-3' : hit ? 'bg-win/80' : 'bg-fg/60')}
            style={{ height: `${pct}%` }}
          />
        );
      })}
    </div>
  );
}

function TrackerEditor({
  tracker,
  goals,
  onClose,
}: {
  tracker: Partial<TrackerDef> | null;
  goals: { id: string; title: string }[];
  onClose: () => void;
}) {
  const [t, setT] = useState<Partial<TrackerDef>>({});
  const [lastId, setLastId] = useState('__none');
  const k = tracker ? tracker.id ?? 'new' : '__none';
  if (k !== lastId) {
    setLastId(k);
    if (tracker) setT(tracker);
  }

  const save = async () => {
    if (!t.name?.trim()) return;
    await saveTracker({ ...t, name: t.name.trim() });
    toast(t.id ? 'Tracker updated' : 'Tracker created', undefined, 'success');
    onClose();
  };

  return (
    <Modal
      open={!!tracker}
      onClose={onClose}
      title={tracker?.id ? 'Edit tracker' : 'New custom tracker'}
      footer={
        <>
          {tracker?.id && (
            <Button
              variant="danger"
              icon={<Trash2 size={15} />}
              onClick={() => {
                void remove('docs', tracker.id!);
                onClose();
              }}
            >
              Delete
            </Button>
          )}
          <div className="flex-1" />
          <Button variant="primary" onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex gap-2">
          <Input value={t.icon ?? '📊'} onChange={(e) => setT({ ...t, icon: e.target.value })} className="!w-14 text-center text-lg" />
          <Input autoFocus value={t.name ?? ''} onChange={(e) => setT({ ...t, name: e.target.value })} placeholder="e.g. Study hours, Pushups, Applications" className="font-semibold" />
        </div>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Field label="Type">
            <Select value={t.kind ?? 'delta'} onChange={(e) => setT({ ...t, kind: e.target.value as TrackerDef['kind'] })}>
              <option value="delta">Daily counter (+)</option>
              <option value="number">Daily number (=)</option>
              <option value="check">Yes / No check</option>
              <option value="rating">1–5 rating</option>
            </Select>
          </Field>
          <Field label="Unit">
            <Input value={t.unit ?? ''} onChange={(e) => setT({ ...t, unit: e.target.value })} placeholder="hrs, pages, kg" />
          </Field>
          <Field label="Daily target">
            <Input type="number" step="any" value={t.target ?? ''} onChange={(e) => setT({ ...t, target: e.target.value ? Number(e.target.value) : undefined })} placeholder="Optional" />
          </Field>
        </div>
        <Field label="Link to goal (optional)">
          <Select value={t.goalId ?? ''} onChange={(e) => setT({ ...t, goalId: e.target.value || undefined })}>
            <option value="">None</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </Select>
        </Field>
        <label className="flex items-center gap-2 text-sm cursor-pointer">
          <input type="checkbox" checked={t.pinnedToday !== false} onChange={(e) => setT({ ...t, pinnedToday: e.target.checked })} />
          <span>Pin to Today quick-log</span>
        </label>
      </div>
    </Modal>
  );
}

/* ───────────── Gym, Bulking & Body Tab ───────────── */
function BodyGymTab() {
  const [s] = useSettings();
  const metrics = useCol('metrics');
  const workouts = useCol('workouts');
  const sleep = useCol('sleep');
  const today = todayStr();

  const weightMap = metricMap(metrics, 'weight');
  const calMap = metricMap(metrics, 'calories');
  const proMap = metricMap(metrics, 'protein');
  const weights = Object.entries(weightMap).sort(([a], [b]) => a.localeCompare(b));
  const latestW = weights[weights.length - 1];

  const [wInput, setWInput] = useState('');
  const [calInput, setCalInput] = useState('');
  const [proInput, setProInput] = useState('');
  const [bed, setBed] = useState('23:00');
  const [wake, setWake] = useState('07:00');
  const [quality, setQuality] = useState(4);
  const [editingWorkout, setEditingWorkout] = useState<Partial<Workout> | null>(null);
  const [selEx, setSelEx] = useState('');

  const sortedWorkouts = [...workouts].sort((a, b) => b.date.localeCompare(a.date));
  const exercises = Array.from(new Set(workouts.flatMap((w) => w.exercises.map((e) => e.name)))).sort();
  const activeEx = selEx || exercises[0] || '';
  const overload = sortedWorkouts
    .filter((w) => w.exercises.some((e) => e.name === activeEx))
    .reverse()
    .map((w) => {
      const ex = w.exercises.find((x) => x.name === activeEx)!;
      const e1rm = Math.max(0, ...ex.sets.map((st) => st.weight * (1 + st.reps / 30)));
      return { day: format(pd(w.date), 'MMM d'), e1rm: Math.round(e1rm) };
    });

  const last14 = Array.from({ length: 14 }, (_, i) => {
    const d = dstr(addDays(new Date(), i - 13));
    return {
      day: format(pd(d), 'MMM d'),
      calories: calMap[d] ?? null,
      protein: proMap[d] ?? null,
      weight: weightMap[d] ?? null,
    };
  });

  const sleepHours = round((((timeToMin(wake) - timeToMin(bed)) % 1440) + 1440) % 1440 / 60, 1);

  return (
    <div className="space-y-5">
      {/* Quick Body & Bulking Inputs */}
      <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <Card className="!p-4 space-y-2">
          <div className="text-xs text-muted uppercase tracking-wide">Weight</div>
          <div className="text-2xl font-bold tabular-nums">{latestW ? `${latestW[1]} kg` : '—'}</div>
          <form
            className="flex gap-1.5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!Number(wInput)) return;
              await setDailyMetric('weight', Number(wInput), today);
              setWInput('');
            }}
          >
            <Input type="number" step="0.1" value={wInput} onChange={(e) => setWInput(e.target.value)} placeholder="Today kg" className="!py-1 text-xs" />
            <Button type="submit" size="sm" variant="primary">
              Save
            </Button>
          </form>
        </Card>

        <Card className="!p-4 space-y-2">
          <div className="text-xs text-muted uppercase tracking-wide">Calories today</div>
          <div className="text-2xl font-bold tabular-nums">
            {calMap[today] ?? 0} <span className="text-xs text-muted font-normal">/ {s.calorieGoal}</span>
          </div>
          <form
            className="flex gap-1.5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!Number(calInput)) return;
              await addDailyMetric('calories', Number(calInput), today);
              setCalInput('');
            }}
          >
            <Input type="number" value={calInput} onChange={(e) => setCalInput(e.target.value)} placeholder="+ kcal" className="!py-1 text-xs" />
            <Button type="submit" size="sm" variant="primary">
              Add
            </Button>
          </form>
        </Card>

        <Card className="!p-4 space-y-2">
          <div className="text-xs text-muted uppercase tracking-wide">Protein today</div>
          <div className="text-2xl font-bold tabular-nums">
            {proMap[today] ?? 0}g <span className="text-xs text-muted font-normal">/ {s.proteinGoal}g</span>
          </div>
          <form
            className="flex gap-1.5"
            onSubmit={async (e) => {
              e.preventDefault();
              if (!Number(proInput)) return;
              await addDailyMetric('protein', Number(proInput), today);
              setProInput('');
            }}
          >
            <Input type="number" value={proInput} onChange={(e) => setProInput(e.target.value)} placeholder="+ g" className="!py-1 text-xs" />
            <Button type="submit" size="sm" variant="primary">
              Add
            </Button>
          </form>
        </Card>

        <Card className="!p-4 space-y-2">
          <div className="text-xs text-muted uppercase tracking-wide flex justify-between">
            <span>Sleep</span>
            <span>{sleepHours}h</span>
          </div>
          <div className="grid grid-cols-2 gap-1.5">
            <Input type="time" value={bed} onChange={(e) => setBed(e.target.value)} className="!py-1 text-xs" />
            <Input type="time" value={wake} onChange={(e) => setWake(e.target.value)} className="!py-1 text-xs" />
          </div>
          <div className="flex items-center justify-between">
            <Stars value={quality} onChange={setQuality} size={14} />
            <Button
              size="sm"
              variant="soft"
              onClick={async () => {
                await upsert('sleep', { id: `sleep_${today}`, date: today, bed, wake, hours: sleepHours, quality });
                toast('Sleep logged', `${sleepHours}h`, 'success');
              }}
            >
              Log ({sleep.find((x) => x.date === today)?.hours ?? '—'}h)
            </Button>
          </div>
        </Card>
      </div>

      {/* Trends */}
      <div className="grid lg:grid-cols-2 gap-4">
        <Card>
          <div className="font-semibold text-sm mb-3">Weight trend</div>
          {weights.length > 1 ? (
            <div className="h-44">
              <ResponsiveContainer>
                <LineChart data={weights.slice(-30).map(([d, v]) => ({ day: format(pd(d), 'MMM d'), value: v }))}>
                  <XAxis dataKey="day" tick={axis} axisLine={false} tickLine={false} />
                  <YAxis domain={['dataMin - 1', 'dataMax + 1']} tick={axis} axisLine={false} tickLine={false} width={36} />
                  <Tooltip contentStyle={tip} />
                  <Line dataKey="value" stroke="var(--fg)" strokeWidth={2} dot={{ r: 2.5 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          ) : (
            <p className="text-xs text-muted py-8 text-center">Log weight at least twice to see your trend.</p>
          )}
        </Card>

        <Card>
          <div className="font-semibold text-sm mb-3">Calories · 14 days</div>
          <div className="h-44">
            <ResponsiveContainer>
              <BarChart data={last14}>
                <XAxis dataKey="day" tick={axis} axisLine={false} tickLine={false} minTickGap={16} />
                <YAxis tick={axis} axisLine={false} tickLine={false} width={38} />
                <Tooltip contentStyle={tip} cursor={{ fill: 'var(--surface-2)' }} />
                <ReferenceLine y={s.calorieGoal} stroke="var(--win)" strokeDasharray="4 4" />
                <Bar dataKey="calories" fill="var(--muted)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Card>
      </div>

      {/* Workouts */}
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-3">
            <h3 className="font-semibold">Workouts</h3>
            <span className="text-xs text-muted">{workouts.filter((w) => w.date > dstr(addDays(new Date(), -7))).length} this week · {workouts.length} total</span>
          </div>
          <Button
            variant="primary"
            size="sm"
            icon={<Plus size={15} />}
            onClick={() => {
              const last = sortedWorkouts[0];
              setEditingWorkout({
                date: today,
                name: last?.name ?? 'Workout',
                exercises: last
                  ? last.exercises.map((e) => ({ ...e, id: uid(), sets: e.sets.map((st) => ({ ...st })) }))
                  : [{ id: uid(), name: '', sets: [{ reps: 8, weight: 0 }] }],
              });
            }}
          >
            Log workout
          </Button>
        </div>

        {exercises.length > 0 && overload.length > 1 && (
          <Card>
            <div className="flex items-center justify-between mb-2">
              <div className="text-sm font-semibold">Progressive overload (Est. 1RM)</div>
              <Select value={activeEx} onChange={(e) => setSelEx(e.target.value)} className="!w-44 text-xs">
                {exercises.map((x) => (
                  <option key={x}>{x}</option>
                ))}
              </Select>
            </div>
            <div className="h-44">
              <ResponsiveContainer>
                <LineChart data={overload}>
                  <XAxis dataKey="day" tick={axis} axisLine={false} tickLine={false} />
                  <YAxis tick={axis} axisLine={false} tickLine={false} width={36} />
                  <Tooltip contentStyle={tip} />
                  <Line dataKey="e1rm" stroke="var(--fg)" strokeWidth={2} dot={{ r: 3 }} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Card>
        )}

        <div className="space-y-2">
          {sortedWorkouts.slice(0, 12).map((w) => (
            <Card key={w.id} hover onClick={() => setEditingWorkout(w)} className="!p-3.5">
              <div className="flex items-center gap-3">
                <Dumbbell size={17} className="text-muted shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="font-medium text-sm">{w.name}</div>
                  <div className="text-xs text-muted">
                    {format(pd(w.date), 'EEE, MMM d')} · {w.exercises.map((e) => e.name).filter(Boolean).join(', ')}
                  </div>
                </div>
                <div className="text-xs text-muted tabular-nums">
                  {sum(w.exercises.map((e) => sum(e.sets.map((st) => st.weight * st.reps)))).toLocaleString()} vol
                </div>
              </div>
            </Card>
          ))}
          {!sortedWorkouts.length && (
            <Card>
              <Empty icon="🏋️" title="No workouts logged" body="Log sets, reps, and weights. Each new workout pre-fills from your previous session." />
            </Card>
          )}
        </div>
      </div>

      <WorkoutEditor w={editingWorkout} onClose={() => setEditingWorkout(null)} known={exercises} />
    </div>
  );
}

function WorkoutEditor({ w: init, onClose, known }: { w: Partial<Workout> | null; onClose: () => void; known: string[] }) {
  const [w, setW] = useState<Partial<Workout>>({});
  const [key, setKey] = useState('');
  const k = init ? init.id ?? `new-${init.date}` : '';
  if (k !== key) {
    setKey(k);
    if (init) setW(init);
  }
  const exs = w.exercises ?? [];
  const setEx = (i: number, p: Partial<Workout['exercises'][number]>) =>
    setW({ ...w, exercises: exs.map((e, j) => (j === i ? { ...e, ...p } : e)) });

  return (
    <Modal
      open={!!init}
      onClose={onClose}
      title={init?.id ? 'Edit workout' : 'Log workout'}
      size="lg"
      footer={
        <>
          {init?.id && (
            <Button
              variant="danger"
              icon={<Trash2 size={15} />}
              onClick={() => {
                void remove('workouts', init.id!);
                onClose();
              }}
            />
          )}
          <div className="flex-1" />
          <Button
            variant="primary"
            onClick={async () => {
              const clean = { ...w, exercises: exs.filter((e) => e.name.trim()) } as Workout;
              await upsert('workouts', clean);
              if (!init?.id) {
                await award(25, 'Workout', 'strength');
                toast('Workout saved', undefined, 'success');
              }
              onClose();
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-3 gap-2">
          <Input value={w.name ?? ''} onChange={(e) => setW({ ...w, name: e.target.value })} placeholder="Push day" className="col-span-3 sm:col-span-1 font-semibold" />
          <Input type="date" value={w.date ?? ''} onChange={(e) => setW({ ...w, date: e.target.value })} />
          <Input type="number" value={w.minutes ?? ''} onChange={(e) => setW({ ...w, minutes: Number(e.target.value) || undefined })} placeholder="Minutes" />
        </div>
        <datalist id="exlist-track">
          {known.map((x) => (
            <option key={x} value={x} />
          ))}
        </datalist>
        {exs.map((e, i) => (
          <div key={e.id} className="p-3 rounded-2xl bg-surface-2 space-y-2">
            <div className="flex gap-2">
              <Input list="exlist-track" value={e.name} onChange={(x) => setEx(i, { name: x.target.value })} placeholder="Exercise (e.g. Bench press)" className="font-medium" />
              <button className="text-muted hover:text-rose-400 px-2" onClick={() => setW({ ...w, exercises: exs.filter((_, j) => j !== i) })} aria-label="Remove exercise">
                <Trash2 size={15} />
              </button>
            </div>
            {e.sets.map((st, si) => (
              <div key={si} className="flex items-center gap-2 text-sm">
                <span className="w-12 text-muted text-xs">Set {si + 1}</span>
                <Input type="number" step="any" value={st.weight} onChange={(x) => setEx(i, { sets: e.sets.map((y, j) => (j === si ? { ...y, weight: Number(x.target.value) } : y)) })} className="!w-24 !py-1 text-xs" />
                <span className="text-xs text-muted">×</span>
                <Input type="number" value={st.reps} onChange={(x) => setEx(i, { sets: e.sets.map((y, j) => (j === si ? { ...y, reps: Number(x.target.value) } : y)) })} className="!w-20 !py-1 text-xs" />
                <span className="text-xs text-muted">reps</span>
                <button className="text-muted hover:text-rose-400 ml-auto" onClick={() => setEx(i, { sets: e.sets.filter((_, j) => j !== si) })} aria-label="Remove set">
                  <Minus size={14} />
                </button>
              </div>
            ))}
            <Button size="sm" variant="ghost" icon={<Plus size={13} />} onClick={() => setEx(i, { sets: [...e.sets, { ...(e.sets[e.sets.length - 1] ?? { reps: 8, weight: 0 }) }] })}>
              Set
            </Button>
          </div>
        ))}
        <Button size="sm" variant="soft" icon={<Plus size={13} />} onClick={() => setW({ ...w, exercises: [...exs, { id: uid(), name: '', sets: [{ reps: 8, weight: 0 }] }] })}>
          Add exercise
        </Button>
      </div>
    </Modal>
  );
}

/* ───────────── Habits Tab ───────────── */
function HabitsTab() {
  const habits = [...useCol('habits')].sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const logs = useCol('habitLogs');
  const [editing, setEditing] = useState<Partial<Habit> | null>(null);
  const build = habits.filter((h) => h.kind === 'build' && !h.archived);
  const today = todayStr();
  const scheduledToday = build.filter((h) => h.frequency === 'weekly' || isScheduled(h, new Date()));

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <div className="text-sm text-muted">
          {scheduledToday.filter((h) => isDoneOn(h, logMap(h.id, logs), today)).length}/{scheduledToday.length} scheduled done today
        </div>
        <div className="flex gap-2">
          <Link to="/habits">
            <Button size="sm" variant="ghost">Full habit tools</Button>
          </Link>
          <Button
            size="sm"
            variant="primary"
            icon={<Plus size={15} />}
            onClick={() => setEditing({ kind: 'build', frequency: 'daily', icon: '🎯', color: HABIT_COLORS[habits.length % HABIT_COLORS.length], timeOfDay: 'anytime', stat: 'discipline' })}
          >
            New habit
          </Button>
        </div>
      </div>

      {build.length ? (
        <div className="grid sm:grid-cols-2 gap-3">
          {build.map((h) => {
            const m = logMap(h.id, logs);
            return (
              <div key={h.id} className="space-y-2">
                <HabitRow habit={h} logs={m} onOpen={() => setEditing(h)} />
                <div className="flex items-center gap-1 px-1">
                  {Array.from({ length: 14 }, (_, i) => {
                    const d = dstr(addDays(new Date(), i - 13));
                    const done = isDoneOn(h, m, d);
                    return (
                      <div
                        key={d}
                        title={d}
                        className="flex-1 h-1.5 rounded-full"
                        style={{ background: done ? h.color : 'var(--surface-3)' }}
                      />
                    );
                  })}
                  <span className="text-[10px] text-muted ml-1.5 tabular-nums">
                    {Math.round(completionRate(h, m, 30) * 100)}% · best {bestStreak(h, m)} · cur {currentStreak(h, m)}
                  </span>
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <Card>
          <Empty
            icon="🔥"
            title="No habits yet"
            body="Keep it small and realistic — 2 to 4 daily habits are enough."
            action={
              <Button variant="primary" size="sm" onClick={() => setEditing({ kind: 'build', frequency: 'daily', icon: '💪', color: HABIT_COLORS[0], timeOfDay: 'anytime', stat: 'discipline' })}>
                Add habit
              </Button>
            }
          />
        </Card>
      )}

      <SimpleHabitEditor habit={editing} onClose={() => setEditing(null)} count={habits.length} />
    </div>
  );
}

function SimpleHabitEditor({ habit, onClose, count }: { habit: Partial<Habit> | null; onClose: () => void; count: number }) {
  const [h, setH] = useState<Partial<Habit>>({});
  const [key, setKey] = useState('');
  const k = habit ? habit.id ?? 'new' : '';
  if (k !== key) {
    setKey(k);
    if (habit) setH(habit);
  }
  const save = async () => {
    if (!h.name?.trim()) return;
    await upsert('habits', { ...h, name: h.name.trim(), order: h.order ?? count } as Habit);
    onClose();
  };
  return (
    <Modal
      open={!!habit}
      onClose={onClose}
      title={habit?.id ? 'Edit habit' : 'New habit'}
      footer={
        <>
          {habit?.id && (
            <Button
              variant="danger"
              icon={<Trash2 size={15} />}
              onClick={() => {
                void removeWithUndo('habits', habit as Habit, 'habit');
                onClose();
              }}
            />
          )}
          <div className="flex-1" />
          <Button variant="primary" onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input autoFocus value={h.name ?? ''} onChange={(e) => setH({ ...h, name: e.target.value })} placeholder="e.g. Creatine 5g, Study 2h, Gym" className="font-semibold" />
        <Field label="Icon">
          <EmojiPicker emojis={HABIT_ICONS} value={h.icon ?? '🎯'} onChange={(icon) => setH({ ...h, icon })} />
        </Field>
        <Field label="Color">
          <ColorPicker colors={HABIT_COLORS} value={h.color ?? HABIT_COLORS[0]} onChange={(color) => setH({ ...h, color })} />
        </Field>
        <div className="grid grid-cols-3 gap-2">
          <Field label="Frequency">
            <Select value={h.frequency ?? 'daily'} onChange={(e) => setH({ ...h, frequency: e.target.value as Habit['frequency'] })}>
              <option value="daily">Daily</option>
              <option value="weekly">X / week</option>
            </Select>
          </Field>
          {h.frequency === 'weekly' && (
            <Field label="Times / week">
              <Input type="number" min={1} max={7} value={h.timesPerWeek ?? 4} onChange={(e) => setH({ ...h, timesPerWeek: Number(e.target.value) })} />
            </Field>
          )}
          <Field label="Daily target">
            <Input type="number" min={1} value={h.target ?? 1} onChange={(e) => setH({ ...h, target: Number(e.target.value) || 1 })} />
          </Field>
        </div>
      </div>
    </Modal>
  );
}

/* ───────────── Quick Notes & Daily Log ───────────── */
function NotesLogTab() {
  const today = todayStr();
  const journal = useCol('journal');
  const notes = useCol('notes').filter((n) => n.para !== 'archive').sort((a, b) => b.updatedAt - a.updatedAt);
  const existingEntry = journal.find((j) => j.date === today && j.type === 'free');
  const [entryText, setEntryText] = useState<string | null>(null);
  const [noteTitle, setNoteTitle] = useState('');
  const [noteBody, setNoteBody] = useState('');
  const [activeNoteId, setActiveNoteId] = useState<string | null>(null);

  const curEntry = entryText ?? existingEntry?.content ?? '';

  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div>
            <div className="font-semibold text-sm">Today&apos;s log · {format(new Date(), 'MMM d')}</div>
            <div className="text-xs text-muted">Quick reflections, gym notes, or anything on your mind.</div>
          </div>
          <Link to="/journal" className="text-xs text-muted hover:text-fg">Full journal →</Link>
        </div>
        <Textarea
          rows={6}
          value={curEntry}
          onChange={(e) => setEntryText(e.target.value)}
          placeholder="What happened today? What needs attention tomorrow?"
        />
        <div className="flex justify-end">
          <Button
            size="sm"
            variant="primary"
            icon={<Check size={14} />}
            onClick={async () => {
              await upsert('journal', { id: existingEntry?.id ?? `j_${today}_free`, date: today, type: 'free', content: curEntry });
              toast('Log saved', undefined, 'success');
              setEntryText(null);
            }}
          >
            Save log
          </Button>
        </div>
      </Card>

      <Card className="space-y-3">
        <div className="flex items-center justify-between">
          <div className="font-semibold text-sm">Quick notes</div>
          <Link to="/notes" className="text-xs text-muted hover:text-fg">All notes →</Link>
        </div>
        <div className="space-y-2">
          <Input
            value={noteTitle}
            onChange={(e) => setNoteTitle(e.target.value)}
            placeholder="Note title (e.g. Scholarship links, Meal prep)"
          />
          <Textarea
            rows={4}
            value={noteBody}
            onChange={(e) => setNoteBody(e.target.value)}
            placeholder="Write note..."
          />
          <div className="flex justify-end gap-2">
            {activeNoteId && (
              <Button
                size="sm"
                variant="ghost"
                onClick={() => {
                  setActiveNoteId(null);
                  setNoteTitle('');
                  setNoteBody('');
                }}
              >
                New
              </Button>
            )}
            <Button
              size="sm"
              variant="primary"
              disabled={!noteTitle.trim() && !noteBody.trim()}
              onClick={async () => {
                await upsert('notes', {
                  id: activeNoteId ?? undefined,
                  title: noteTitle.trim() || 'Untitled note',
                  content: noteBody,
                  para: 'resources',
                });
                toast('Note saved', undefined, 'success');
                setActiveNoteId(null);
                setNoteTitle('');
                setNoteBody('');
              }}
            >
              {activeNoteId ? 'Update note' : 'Save note'}
            </Button>
          </div>
        </div>
        {notes.length > 0 && (
          <div className="pt-2 border-t border-line space-y-1 max-h-48 overflow-y-auto">
            {notes.slice(0, 8).map((n) => (
              <button
                key={n.id}
                onClick={() => {
                  setActiveNoteId(n.id);
                  setNoteTitle(n.title);
                  setNoteBody(n.content);
                }}
                className="w-full text-left px-2.5 py-1.5 rounded-xl hover:bg-surface-2 flex items-center justify-between gap-2 text-sm"
              >
                <span className="truncate font-medium">{n.title || 'Untitled'}</span>
                <span className="text-[11px] text-faint shrink-0">{format(n.updatedAt, 'MMM d')}</span>
              </button>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}
