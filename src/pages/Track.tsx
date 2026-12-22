import { useState } from 'react';
import { addDays, addMonths, format, startOfMonth } from 'date-fns';
import { Archive, ChevronLeft, ChevronRight, Pencil, Plus, Trash2 } from 'lucide-react';
import { Bar, BarChart, CartesianGrid, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { Button, CheckCircle, Field, IconBtn, Input, Modal, Select, Tabs, Textarea, Toggle } from '../components/ui';
import { NumberBox } from '../components/WeekAnswer';
import { patch, remove, upsert, useCol, useColMaybe } from '../lib/store';
import { useSettings } from '../lib/settings';
import { removeWithUndo, setHabitValue, toggleHabit } from '../lib/actions';
import { toast } from '../lib/bus';
import { useNow } from '../lib/hooks';
import { fmtNum } from '../lib/goals';
import { HABIT_COLORS, isDoneOn, logMap, target as habitTarget } from '../lib/habits';
import { BUILTIN_METRICS, metricMap, saveTracker, setDailyMetric, trackerMetricType, useTrackers } from '../lib/trackers';
import { dayLabel, weekOf } from '../lib/weeks';
import { avg, cn, dstr, mondayOf, pd, round, sum, todayStr } from '../lib/utils';
import type { Goal, Habit, MetricType, TrackerDef } from '../lib/types';

type Kind = TrackerDef['kind'] | 'habit' | 'sleep';

interface Item {
  id: string;
  name: string;
  icon: string;
  unit?: string;
  kind: Kind;
  map: Record<string, number>; // by day
  type?: MetricType;
  tracker?: TrackerDef;
  habit?: Habit;
  builtin?: string;
}

const adds = (k: Kind) => k === 'delta' || k === 'check' || k === 'habit';
const STEP: Record<string, number> = { calories: 100, protein: 10 };

export default function Track() {
  const [s, update] = useSettings();
  const metrics = useColMaybe('metrics');
  const sleep = useCol('sleep');
  const habits = useCol('habits');
  const habitLogs = useCol('habitLogs');
  const trackers = useTrackers();
  const goals = useCol('goals').filter((g) => g.status === 'active');
  const now = useNow();
  const today = dstr(now);
  const [back, setBack] = useState(0); // days before today
  const [open, setOpen] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [tracker, setTracker] = useState<Partial<TrackerDef> | null>(null);
  const [habit, setHabit] = useState<Partial<Habit> | null>(null);
  if (!metrics) return null;

  const date = dstr(addDays(now, -back));
  const sleepMap = Object.fromEntries(sleep.map((x) => [x.date, x.hours]));

  // built-in numbers: the chosen ones, or whatever has been used so far
  const used = [...BUILTIN_METRICS.filter((b) => s.pinnedMetrics.includes(b.type) || metrics.some((m) => m.type === b.type)).map((b) => b.type as string), ...(sleep.length ? ['sleep'] : [])];
  const shown = s.trackedMetrics ?? used;
  const show = (type: string, on: boolean) => update({ trackedMetrics: on ? [...shown, type] : shown.filter((x) => x !== type) });

  const numbers: Item[] = [
    ...trackers.map((t) => ({ id: t.id, name: t.name, icon: t.icon || '📊', unit: t.unit, kind: t.kind, type: trackerMetricType(t.id), tracker: t, map: metricMap(metrics, trackerMetricType(t.id)) })),
    ...BUILTIN_METRICS.filter((b) => shown.includes(b.type)).map((b) => ({ id: b.type, name: b.label, icon: b.icon, unit: b.unit === 'steps' ? undefined : b.unit, kind: b.kind, type: b.type, builtin: b.type, map: metricMap(metrics, b.type) })),
    ...(shown.includes('sleep') ? [{ id: 'sleep', name: 'Sleep', icon: '😴', unit: 'hours', kind: 'sleep' as const, builtin: 'sleep', map: sleepMap }] : []),
  ];
  const routines: Item[] = habits
    .filter((h) => h.kind === 'build' && !h.archived)
    .sort((a, b) => (a.order ?? 0) - (b.order ?? 0))
    .map((h) => ({ id: h.id, name: h.name, icon: h.icon, unit: h.unit, kind: 'habit', habit: h, map: logMap(h.id, habitLogs) }));
  const items = [...numbers, ...routines];
  const missing = [...BUILTIN_METRICS.map((b) => ({ type: b.type as string, label: b.label, icon: b.icon })), { type: 'sleep', label: 'Sleep', icon: '😴' }].filter((b) => !shown.includes(b.type));

  const choices = (
    <div className="flex flex-wrap gap-2 justify-center">
      {missing.map((b) => (
        <Button key={b.type} onClick={() => (void show(b.type, true), setAdding(false))}>
          <span className="grayscale">{b.icon}</span> {b.label}
        </Button>
      ))}
      <Button onClick={() => (setAdding(false), setHabit({ kind: 'build', frequency: 'weekly', timesPerWeek: 3, target: 1, icon: '🔁', color: HABIT_COLORS[0] }))}>
        <span className="grayscale">🔁</span> A habit
      </Button>
      <Button onClick={() => (setAdding(false), setTracker({ kind: 'delta', pinnedToday: true }))}>
        <span className="grayscale">📊</span> Something else
      </Button>
    </div>
  );

  const list = (rows: Item[], label: string) =>
    rows.length > 0 && (
      <section className="card divide-y divide-line" aria-label={label}>
        {rows.map((it) => (
          <div key={it.id}>
            <div className="flex items-center gap-3 px-4 sm:px-5 py-3">
              <button onClick={() => setOpen(open === it.id ? null : it.id)} aria-expanded={open === it.id} className="flex items-center gap-3 flex-1 min-w-0 text-left py-1 group">
                <span className="text-xl grayscale opacity-80 w-7 text-center shrink-0" aria-hidden>
                  {it.icon}
                </span>
                <span className="min-w-0">
                  <span className="block font-medium leading-snug break-words group-hover:underline underline-offset-4 decoration-line">{it.name}</span>
                  <span className="block text-sm text-muted tabular-nums">{lately(it, date)}</span>
                </span>
              </button>
              <Log item={it} date={date} />
            </div>
            {open === it.id && (
              <Details
                item={it}
                goals={goals}
                asked={it.tracker ? !!it.tracker.pinnedToday : it.builtin === 'weight' ? s.pinnedMetrics.includes('weight') : undefined}
                onAsk={(on) =>
                  it.tracker
                    ? void saveTracker({ ...it.tracker, pinnedToday: on })
                    : void update({ pinnedMetrics: on ? [...s.pinnedMetrics, 'weight'] : s.pinnedMetrics.filter((x) => x !== 'weight') })
                }
                onEdit={it.tracker ? () => setTracker(it.tracker!) : it.habit ? () => setHabit(it.habit!) : undefined}
                onStop={() => {
                  setOpen(null);
                  if (it.tracker) void saveTracker({ ...it.tracker, archived: true });
                  else if (it.habit) void patch('habits', it.habit.id, { archived: true });
                  else void show(it.builtin!, false);
                  toast(`${it.name} is off the list`, 'Everything you logged is kept', 'default', {
                    label: 'Undo',
                    run: () => (it.tracker ? void saveTracker({ ...it.tracker, archived: false }) : it.habit ? void patch('habits', it.habit.id, { archived: false }) : void update({ trackedMetrics: shown })),
                  });
                }}
              />
            )}
          </div>
        ))}
      </section>
    );

  return (
    <div className="max-w-3xl mx-auto space-y-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Track</h1>
          <div className="flex items-center gap-0.5 text-muted mt-0.5">
            <span className="first-letter:uppercase inline-block mr-1">{back === 1 ? 'yesterday' : dayLabel(date, now)}</span>
            <IconBtn title="The day before" onClick={() => setBack(back + 1)} className="!w-7 !h-7">
              <ChevronLeft size={17} />
            </IconBtn>
            <IconBtn title="The day after" disabled={!back} onClick={() => setBack(back - 1)} className="!w-7 !h-7 disabled:opacity-25 disabled:pointer-events-none">
              <ChevronRight size={17} />
            </IconBtn>
          </div>
        </div>
        {items.length > 0 && (
          <Button icon={<Plus size={16} />} onClick={() => setAdding(true)}>
            Track something
          </Button>
        )}
      </header>

      {!items.length && (
        <section className="card px-5 py-12 text-center">
          <h2 className="text-lg font-semibold">What would you like to keep an eye on?</h2>
          <p className="text-muted mt-1 mb-6">Log it here on the day, or once a week in the check-in. Goals can count from it.</p>
          {choices}
        </section>
      )}
      {list(numbers, 'Numbers')}
      {list(routines, 'Habits')}

      <DayNote key={date} date={date} today={date === today} />

      <Modal open={adding} onClose={() => setAdding(false)} title="Track something">
        <div className="pt-2 pb-3">{choices}</div>
      </Modal>
      <TrackerEditor tracker={tracker} onClose={() => setTracker(null)} />
      <HabitEditor habit={habit} count={habits.length} onClose={() => setHabit(null)} />
    </div>
  );
}

/** "2 hrs", "1 hr" */
const amount = (n: number, unit?: string) => `${fmtNum(n)}${unit ? ` ${n === 1 ? unit.replace(/([a-rt-z])s$/, '$1') : unit}` : ''}`;

/** "12 hrs this week", "75.2 kg on Dec 20" */
function lately(it: Item, date: string): string {
  const from = weekOf(pd(date));
  const days = Object.keys(it.map).filter((d) => d >= from && d <= date);
  if (it.kind === 'number') {
    const last = Object.keys(it.map).filter((d) => d <= date).sort().pop();
    return last ? `${amount(it.map[last], it.unit)} ${last === date ? (date === todayStr() ? 'today' : 'that day') : `on ${format(pd(last), 'MMM d')}`}` : 'Nothing yet';
  }
  if (it.habit) {
    const n = days.filter((d) => isDoneOn(it.habit!, it.map, d)).length;
    return it.habit.frequency === 'weekly' ? `${n} of ${it.habit.timesPerWeek ?? 3} this week` : `${n} ${n === 1 ? 'day' : 'days'} this week`;
  }
  const values = days.map((d) => it.map[d]);
  if (it.kind === 'sleep' || it.kind === 'rating') return values.length ? `${amount(round(avg(values), 1), it.kind === 'rating' ? 'of 5' : it.unit)} on average this week` : 'Nothing this week';
  const total = round(sum(values), 2);
  if (!total) return 'Nothing this week';
  if (it.kind === 'check') return total === 1 ? 'Once this week' : `${fmtNum(total)} times this week`;
  return `${amount(total, it.unit)} this week`;
}

/** The one control a row needs for a day. */
function Log({ item: it, date }: { item: Item; date: string }) {
  const v = it.map[date];
  if (it.habit) {
    const h = it.habit;
    if (habitTarget(h) === 1) return <CheckCircle label={h.name} checked={isDoneOn(h, it.map, date)} size={30} onClick={() => void toggleHabit(h, date)} />;
    return <NumberBox label={h.name} value={v} placeholder={`0 of ${habitTarget(h)}`} stepper onCommit={(n) => setHabitValue(h, date, n)} />;
  }
  if (it.kind === 'check') return <CheckCircle label={it.name} checked={!!v} size={30} onClick={() => void (v ? remove('metrics', `${it.type}_${date}`) : setDailyMetric(it.type!, 1, date))} />;
  if (it.kind === 'rating')
    return (
      <div role="radiogroup" aria-label={it.name} className="flex gap-1">
        {[1, 2, 3, 4, 5].map((n) => (
          <button
            key={n}
            type="button"
            role="radio"
            aria-checked={v === n}
            onClick={() => void setDailyMetric(it.type!, n, date)}
            className={cn('w-8 h-9 rounded-lg text-sm border transition', v === n ? 'grad-bg border-transparent font-semibold' : 'border-line bg-surface-2 text-muted hover:text-fg')}
          >
            {n}
          </button>
        ))}
      </div>
    );
  if (it.kind === 'sleep') return <NumberBox label="Hours of sleep" value={v} placeholder="0" stepper step={0.5} onCommit={(hours) => upsert('sleep', { id: `sleep_${date}`, date, hours: Math.min(24, Math.max(0, hours)) })} />;
  return (
    <NumberBox
      label={it.name}
      value={v}
      placeholder={it.kind === 'delta' ? '0' : undefined}
      stepper={it.kind === 'delta'}
      step={STEP[it.id] ?? 1}
      onCommit={(n) => setDailyMetric(it.type!, it.kind === 'delta' ? Math.max(0, n) : n, date)}
    />
  );
}

function Details({ item: it, goals, asked, onAsk, onEdit, onStop }: { item: Item; goals: Goal[]; asked?: boolean; onAsk: (on: boolean) => void; onEdit?: () => void; onStop: () => void }) {
  const source = it.habit ? `habit:${it.habit.id}` : it.tracker ? `tracker:${it.tracker.id}` : `metric:${it.builtin}`;
  const feeds = goals.filter((g) => g.rhythm?.source === source || g.keyResults?.some((k) => k.source === source));
  return (
    <div className="px-4 sm:px-5 pb-4 pt-1 space-y-4">
      <History item={it} />
      {feeds.length > 0 && <p className="text-sm text-muted">Counts towards {feeds.map((g) => g.title).join(', ')}</p>}
      {asked !== undefined && !feeds.length && <Toggle checked={asked} onChange={onAsk} label="Ask me about it in the weekly check-in" />}
      <div className="flex flex-wrap gap-2 -ml-2.5">
        {onEdit && (
          <Button variant="ghost" size="sm" className="!text-sm" icon={<Pencil size={14} />} onClick={onEdit}>
            Edit
          </Button>
        )}
        <Button variant="ghost" size="sm" className="!text-sm" icon={<Archive size={14} />} onClick={onStop}>
          Take off the list
        </Button>
      </div>
    </div>
  );
}

type Range = 'days' | 'weeks' | 'months';

/** Totals for things that add up, averages for the rest. Empty spans stay empty instead of dropping to zero. */
function history(it: Item, range: Range): { label: string; value: number | null }[] {
  const now = new Date();
  const spans =
    range === 'days'
      ? Array.from({ length: 30 }, (_, i) => addDays(now, i - 29)).map((d) => ({ label: format(d, 'MMM d'), from: dstr(d), to: dstr(d) }))
      : range === 'weeks'
        ? Array.from({ length: 13 }, (_, i) => addDays(mondayOf(now), (i - 12) * 7)).map((d) => ({ label: format(d, 'MMM d'), from: dstr(d), to: dstr(addDays(d, 6)) }))
        : Array.from({ length: 12 }, (_, i) => addMonths(startOfMonth(now), i - 11)).map((d) => ({ label: format(d, 'MMM'), from: dstr(d), to: dstr(addDays(addMonths(d, 1), -1)) }));
  const days = Object.keys(it.map);
  return spans.map(({ label, from, to }) => {
    const rows = days.filter((d) => d >= from && d <= to);
    if (!rows.length) return { label, value: adds(it.kind) ? 0 : null };
    if (it.habit) return { label, value: rows.filter((d) => isDoneOn(it.habit!, it.map, d)).length };
    const values = rows.map((d) => it.map[d]);
    return { label, value: round(adds(it.kind) ? sum(values) : avg(values), 1) };
  });
}

/** Three or four round numbers for the axis. */
function ticksFor(values: number[], fromZero: boolean, whole: boolean): number[] {
  const max = Math.max(...values);
  const min = fromZero ? 0 : Math.min(...values);
  const rough = (max - min || Math.abs(max) || 1) / 3;
  const unit = 10 ** Math.floor(Math.log10(rough));
  const step = Math.max(whole ? 1 : 0, [1, 2, 5, 10].map((n) => n * unit).find((n) => n >= rough)!);
  const from = Math.floor(min / step);
  return Array.from({ length: Math.max(1, Math.ceil(max / step) - from) + 1 }, (_, i) => round((from + i) * step, 4));
}

function History({ item }: { item: Item }) {
  const [range, setRange] = useState<Range>(item.kind === 'habit' || item.kind === 'check' ? 'weeks' : 'days');
  const data = history(item, range);
  const unit = item.habit ? (range === 'days' ? '' : 'days') : item.kind === 'check' ? 'times' : item.kind === 'rating' ? 'of 5' : (item.unit ?? '');
  const values = data.flatMap((d) => (d.value == null ? [] : [d.value]));
  const ticks = ticksFor(values.length ? values : [0], adds(item.kind), !!item.habit || item.kind === 'check');
  const axes = (
    <>
      <CartesianGrid vertical={false} stroke="var(--line)" />
      <XAxis dataKey="label" tick={{ fill: 'var(--muted)', fontSize: 12 }} axisLine={false} tickLine={false} tickMargin={8} minTickGap={28} />
      <YAxis tick={{ fill: 'var(--muted)', fontSize: 12 }} axisLine={false} tickLine={false} width={44} ticks={ticks} domain={[ticks[0], ticks[ticks.length - 1]]} interval={0} />
      <Tooltip
        cursor={adds(item.kind) ? { fill: 'var(--surface-2)' } : { stroke: 'var(--muted)', strokeWidth: 1 }}
        contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 13 }}
        labelStyle={{ color: 'var(--muted)' }}
        itemStyle={{ color: 'var(--fg)' }}
        formatter={(v) => [amount(Number(v), unit), item.name]}
      />
    </>
  );
  return (
    <div className="space-y-3">
      <Tabs
        size="sm"
        value={range}
        onChange={setRange}
        tabs={[
          { key: 'days', label: '30 days' },
          { key: 'weeks', label: '13 weeks' },
          { key: 'months', label: '12 months' },
        ]}
      />
      {data.some((d) => d.value) ? (
        <div className="h-44" role="img" aria-label={`${item.name}: ${data.filter((d) => d.value).map((d) => `${d.label} ${d.value}`).join(', ')}`}>
          <ResponsiveContainer>
            {adds(item.kind) ? (
              <BarChart data={data} margin={{ top: 6, right: 4, bottom: 0, left: -8 }}>
                {axes}
                <Bar dataKey="value" fill="var(--muted)" radius={[4, 4, 0, 0]} maxBarSize={24} isAnimationActive={false} />
              </BarChart>
            ) : (
              <LineChart data={data} margin={{ top: 6, right: 8, bottom: 0, left: -8 }}>
                {axes}
                <Line dataKey="value" stroke="var(--fg)" strokeWidth={2} dot={{ r: 3, fill: 'var(--fg)', strokeWidth: 0 }} activeDot={{ r: 5 }} connectNulls isAnimationActive={false} />
              </LineChart>
            )}
          </ResponsiveContainer>
        </div>
      ) : (
        <p className="text-sm text-muted py-6">Nothing logged in this stretch.</p>
      )}
    </div>
  );
}

/** One free line or paragraph about the day. It is the same entry the Journal shows. */
function DayNote({ date, today }: { date: string; today: boolean }) {
  const entry = useCol('journal').find((j) => j.date === date && j.type === 'free');
  const [text, setText] = useState<string | null>(null);
  const saved = entry?.content ?? '';
  const save = async () => {
    if (text === null || text === saved) return;
    await upsert('journal', { id: entry?.id ?? `j_${date}_free`, date, type: 'free', content: text });
    setText(null);
  };
  return (
    <Textarea
      rows={2}
      value={text ?? saved}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => void save()}
      placeholder={today ? 'Anything about today, if you feel like it' : 'Anything about that day'}
      aria-label="Note about the day"
      className="!min-h-20 !bg-transparent"
    />
  );
}

const KINDS: { key: TrackerDef['kind']; label: string }[] = [
  { key: 'delta', label: 'An amount that adds up, like hours or pages' },
  { key: 'number', label: 'A value that goes up and down, like weight' },
  { key: 'check', label: 'Yes or no' },
  { key: 'rating', label: 'A score from 1 to 5' },
];

/** Fields start from whatever was opened and forget it once closed. */
function useDraft<T extends { id?: string }>(from: Partial<T> | null): [Partial<T>, (p: Partial<T>) => void] {
  const [draft, setDraft] = useState<Partial<T>>({});
  const [last, setLast] = useState<Partial<T> | null>(null);
  if (from !== last) {
    setLast(from);
    if (from) setDraft(from);
  }
  return [draft, (p) => setDraft((d) => ({ ...d, ...p }))];
}

const EDITOR = 'track-editor';

function Buttons({ onDelete, onClose }: { onDelete?: () => void; onClose: () => void }) {
  return (
    <>
      {onDelete && (
        <Button variant="ghost" className="mr-auto" icon={<Trash2 size={15} />} onClick={() => (onDelete(), onClose())}>
          Delete
        </Button>
      )}
      <Button variant="ghost" onClick={onClose}>
        Cancel
      </Button>
      <Button variant="primary" type="submit" form={EDITOR}>
        Save
      </Button>
    </>
  );
}

function TrackerEditor({ tracker, onClose }: { tracker: Partial<TrackerDef> | null; onClose: () => void }) {
  const [t, set] = useDraft<TrackerDef>(tracker);
  return (
    <Modal
      open={!!tracker}
      onClose={onClose}
      title={tracker?.id ? 'Edit' : 'Track something else'}
      footer={<Buttons onClose={onClose} onDelete={tracker?.id ? () => void removeWithUndo('docs', tracker as never, tracker.name ?? 'tracker') : undefined} />}
    >
      <form
        id={EDITOR}
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void saveTracker({ ...t, name: t.name!.trim(), unit: t.unit?.trim() || undefined });
          onClose();
        }}
      >
        <div className="grid grid-cols-[1fr_4rem] gap-3">
          <Field label="Name">
            <Input required autoFocus={!tracker?.id} value={t.name ?? ''} onChange={(e) => set({ name: e.target.value })} placeholder="Study hours, pages read" />
          </Field>
          <Field label="Icon">
            <Input value={t.icon ?? ''} onChange={(e) => set({ icon: e.target.value })} placeholder="📊" className="text-center grayscale" />
          </Field>
        </div>
        <Field label="What kind of thing is it?">
          <Select value={t.kind ?? 'delta'} onChange={(e) => set({ kind: e.target.value as TrackerDef['kind'] })}>
            {KINDS.map((k) => (
              <option key={k.key} value={k.key}>
                {k.label}
              </option>
            ))}
          </Select>
        </Field>
        {t.kind !== 'check' && t.kind !== 'rating' && (
          <Field label="Unit">
            <Input value={t.unit ?? ''} onChange={(e) => set({ unit: e.target.value })} placeholder="hrs, pages, kg" />
          </Field>
        )}
      </form>
    </Modal>
  );
}

function HabitEditor({ habit, count, onClose }: { habit: Partial<Habit> | null; count: number; onClose: () => void }) {
  const [h, set] = useDraft<Habit>(habit);
  const often = h.frequency === 'weekly' && (h.timesPerWeek ?? 3) < 7 ? String(h.timesPerWeek ?? 3) : h.frequency === 'days' ? 'days' : 'daily';
  return (
    <Modal
      open={!!habit}
      onClose={onClose}
      title={habit?.id ? 'Edit habit' : 'New habit'}
      footer={<Buttons onClose={onClose} onDelete={habit?.id ? () => void removeWithUndo('habits', habit as Habit, habit.name ?? 'habit') : undefined} />}
    >
      <form
        id={EDITOR}
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void upsert('habits', { ...h, name: h.name!.trim(), icon: h.icon?.trim() || '🔁', order: h.order ?? count });
          onClose();
        }}
      >
        <div className="grid grid-cols-[1fr_4rem] gap-3">
          <Field label="Name">
            <Input required autoFocus={!habit?.id} value={h.name ?? ''} onChange={(e) => set({ name: e.target.value })} placeholder="Read, run, call home" />
          </Field>
          <Field label="Icon">
            <Input value={h.icon ?? ''} onChange={(e) => set({ icon: e.target.value })} className="text-center grayscale" />
          </Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="How often">
            <Select
              value={often}
              onChange={(e) => {
                const v = e.target.value;
                set(v === 'daily' || v === 'days' ? { frequency: v } : { frequency: 'weekly', timesPerWeek: Number(v) });
              }}
            >
              <option value="daily">Every day</option>
              {[1, 2, 3, 4, 5, 6].map((n) => (
                <option key={n} value={n}>
                  {n === 1 ? 'Once a week' : n === 2 ? 'Twice a week' : `${n} times a week`}
                </option>
              ))}
              {habit?.frequency === 'days' && <option value="days">On the days you picked</option>}
            </Select>
          </Field>
          <Field label="Times on a day">
            <Input type="number" min={1} value={h.target ?? 1} onChange={(e) => set({ target: Math.max(1, Number(e.target.value) || 1) })} />
          </Field>
        </div>
      </form>
    </Modal>
  );
}
