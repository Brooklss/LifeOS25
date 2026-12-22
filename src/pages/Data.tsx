import { useMemo, useState } from 'react';
import { addDays, format } from 'date-fns';
import { Check, Copy, Download } from 'lucide-react';
import { Bar, BarChart, LabelList, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useCol, exportAll } from '../lib/store';
import { useSettings } from '../lib/settings';
import { buildDays, insights } from '../lib/metrics';
import { FEELINGS, findCheckin, fmtNum, goalMethod, goalProgress, goalQuarter, goalTargets, isLifeGoal, readGoal, targetWords } from '../lib/goals';
import { useGoalCtx, useWeekFacts, useWeekLogs } from '../lib/goalActions';
import { BUILTIN_METRICS, metricLabel, quarterBounds, quarterKey, trackerMetricType } from '../lib/trackers';
import { weekLabel, weekOf } from '../lib/weeks';
import { avg, download, dstr, fmtMin, pd, round, sum, toCSV, todayStr } from '../lib/utils';
import { toast } from '../lib/bus';
import { Button, Heatmap, Input, Section, Select, Stat, Tabs } from '../components/ui';
import type { Goal } from '../lib/types';

type RangeKey = 'quarter' | '30' | '90' | '365';
type Row = Record<string, string | number>;

const MAX_ROWS = 200;
const byDate = (a: { date: string }, b: { date: string }) => b.date.localeCompare(a.date);

export default function Data() {
  const [s] = useSettings();
  const [range, setRange] = useState<RangeKey>('quarter');
  const [picked, setPicked] = useState('checkins');
  const [q, setQ] = useState('');
  const [copied, setCopied] = useState(false);

  const ctx = useGoalCtx();
  const { tasks, habits, habitLogs, focus, metrics, workouts, trackers } = ctx;
  const goals = useCol('goals');
  const moods = useCol('moods');
  const sleep = useCol('sleep');
  const journal = useCol('journal');
  const notes = useCol('notes');
  const transactions = useCol('transactions');
  const weekLogs = useWeekLogs();
  const factsOf = useWeekFacts();

  const qb = quarterBounds(quarterKey());
  const days = range === 'quarter' ? Math.max(1, Math.floor((Date.now() - qb.start.getTime()) / 86400000) + 1) : Number(range);
  const from = dstr(addDays(new Date(), 1 - days));
  const year = useMemo(() => buildDays({ tasks, habits, habitLogs, focus, moods, sleep, metrics, journal, workouts }, 365, s), [tasks, habits, habitLogs, focus, moods, sleep, metrics, journal, workouts, s]);
  const inRange = year.slice(-days);
  const goalName = (id?: string) => goals.find((g) => g.id === id)?.title ?? '';

  /* ── In short: one tile per thing that has data in this stretch ── */
  const tiles = useMemo(() => {
    const out: { label: string; value: string; sub?: string }[] = [];
    const done = sum(inRange.map((d) => d.tasksDone));
    if (done) out.push({ label: 'Tasks done', value: fmtNum(done) });
    const minutes = sum(inRange.map((d) => d.focusMin));
    if (minutes) out.push({ label: 'Focus time', value: fmtMin(minutes) });
    for (const t of [...trackers.map((t) => ({ type: trackerMetricType(t.id) as string, name: t.name, unit: t.unit, kind: t.kind })), ...BUILTIN_METRICS.map((b) => ({ type: b.type as string, name: b.label, unit: b.unit, kind: b.kind }))]) {
      const rows = metrics.filter((m) => m.type === t.type && m.date >= from).sort((a, b) => a.date.localeCompare(b.date));
      if (!rows.length) continue;
      const values = rows.map((r) => r.value);
      const unit = t.unit ? ` ${t.unit}` : '';
      if (t.kind === 'number') {
        const change = round(values[values.length - 1] - values[0], 1);
        out.push({ label: t.name, value: `${fmtNum(values[values.length - 1])}${unit}`, sub: rows.length > 1 && change ? `${change > 0 ? '+' : '−'}${fmtNum(Math.abs(change))}${unit}` : undefined });
      } else if (t.kind === 'rating') out.push({ label: t.name, value: `${fmtNum(round(avg(values), 1))} of 5`, sub: 'on average' });
      else if (t.kind === 'check') out.push({ label: t.name, value: `${fmtNum(sum(values))} times` });
      else out.push({ label: t.name, value: `${fmtNum(round(sum(values), 1))}${unit}`, sub: `${fmtNum(round(avg(values), 1))} on a day you logged it` });
    }
    const weeks = Array.from({ length: Math.ceil(days / 7) + 1 }, (_, i) => weekOf(addDays(new Date(), -7 * i))).filter((w) => w >= weekOf(pd(from)));
    const facts = weeks.map(factsOf);
    const mean = (key: 'mood' | 'energy' | 'sleep') => {
      const values = facts.flatMap((f) => (f[key] == null ? [] : [f[key]!]));
      return values.length ? { value: round(avg(values), 1), sub: `${values.length} ${values.length === 1 ? 'week' : 'weeks'}` } : null;
    };
    const slept = mean('sleep');
    if (slept) out.push({ label: 'Sleep', value: `${fmtNum(slept.value)} h a night`, sub: slept.sub });
    const mood = mean('mood');
    if (mood) out.push({ label: 'Mood', value: FEELINGS[Math.round(mood.value) - 1], sub: `${fmtNum(mood.value)} of 5, ${mood.sub}` });
    const energy = mean('energy');
    if (energy) out.push({ label: 'Energy', value: `${fmtNum(energy.value)} of 5`, sub: energy.sub });
    const ticks = habitLogs.filter((l) => l.date >= from && l.value > 0 && habits.some((h) => h.id === l.habitId && h.kind === 'build')).length;
    if (ticks) out.push({ label: 'Habits', value: ticks === 1 ? 'Once' : `${fmtNum(ticks)} times` });
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [year, days, from, metrics, trackers, habits, habitLogs, factsOf]);

  const heat = useMemo(() => {
    const n: Record<string, number> = {};
    const add = (d?: string) => d && (n[d] = (n[d] ?? 0) + 1);
    tasks.forEach((t) => t.completedAt && add(dstr(new Date(t.completedAt))));
    focus.forEach((f) => f.completed && add(dstr(new Date(f.start))));
    [metrics, habitLogs, moods, sleep, journal].forEach((rows) => (rows as { date: string }[]).forEach((r) => add(r.date)));
    return n;
  }, [tasks, focus, metrics, habitLogs, moods, sleep, journal]);

  const focusByGoal = useMemo(() => {
    const map: Record<string, number> = {};
    for (const f of focus) {
      if (!f.completed || dstr(new Date(f.start)) < from) continue;
      const label = goalName(f.goalId ?? tasks.find((x) => x.id === f.taskId)?.goalId) || 'No goal';
      map[label] = (map[label] ?? 0) + f.minutes;
    }
    return Object.entries(map).map(([name, min]) => ({ name, hours: round(min / 60, 1) })).sort((a, b) => b.hours - a.hours);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focus, tasks, goals, from]);

  const patterns = useMemo(() => insights(year).slice(0, 5), [year]);

  /* ── Every record, as tables ── */
  const answer = (g: Goal | undefined, c: { value?: number; values?: Record<string, number> }) => {
    if (!g) return c.value ?? '';
    if (c.values) return goalTargets(g).filter((k) => c.values![k.id] != null).map((k) => `${k.title ? `${k.title}: ` : ''}${targetWords(k, c.values![k.id])}`).join('; ');
    if (c.value == null) return '';
    return goalMethod(g) === 'feeling' ? FEELINGS[c.value - 1] : c.value;
  };
  const sets: { key: string; label: string; rows: Row[] }[] = [
    {
      key: 'checkins',
      label: 'Weekly check-ins',
      rows: [
        ...(ctx.checkins ?? []).map((c) => ({ week: c.week, about: goalName(c.goalId) || 'Deleted goal', answer: answer(goals.find((g) => g.id === c.goalId), c), note: c.note ?? '' })),
        ...Object.values(weekLogs)
          .filter((w) => w.mood != null || w.energy != null || w.sleep != null || w.note)
          .map((w) => ({ week: w.week, about: 'You', answer: [w.mood && `mood ${w.mood} of 5`, w.energy && `energy ${w.energy} of 5`, w.sleep && `${w.sleep} h sleep`].filter(Boolean).join(', '), note: w.note ?? '' })),
      ].sort((a, b) => b.week.localeCompare(a.week)),
    },
    {
      key: 'goals',
      label: 'Goals',
      rows: goals.map((g) => {
        const quarter = goalQuarter(g);
        return { goal: g.title, when: isLifeGoal(g) ? 'life' : quarter ? quarterBounds(quarter).label : (g.period ?? ''), status: g.status, standing: g.final?.words ?? readGoal(g, ctx).words, progress: `${Math.round(goalProgress(g, goals, ctx) * 100)}%`, why: g.why ?? '' };
      }),
    },
    { key: 'tasks', label: 'Tasks', rows: [...tasks].sort((a, b) => b.createdAt - a.createdAt).map((t) => ({ task: t.title, status: t.status, day: t.due ?? '', goal: goalName(t.goalId), done: t.completedAt ? format(t.completedAt, 'yyyy-MM-dd') : '' })) },
    { key: 'metrics', label: 'Numbers', rows: [...metrics].sort(byDate).map((m) => ({ date: m.date, what: metricLabel(m.type, trackers).label, value: m.value, unit: metricLabel(m.type, trackers).unit, note: m.note ?? '' })) },
    { key: 'habits', label: 'Habits', rows: [...habitLogs].sort(byDate).map((l) => ({ date: l.date, habit: habits.find((h) => h.id === l.habitId)?.name ?? 'Deleted habit', value: l.value })) },
    { key: 'focus', label: 'Focus sessions', rows: [...focus].sort((a, b) => b.start - a.start).map((f) => ({ start: format(f.start, 'yyyy-MM-dd HH:mm'), minutes: f.minutes, finished: f.completed ? 'yes' : 'no', goal: goalName(f.goalId), task: tasks.find((t) => t.id === f.taskId)?.title ?? '', note: f.note ?? '' })) },
    { key: 'sleep', label: 'Sleep', rows: [...sleep].sort(byDate).map((x) => ({ date: x.date, hours: x.hours, bed: x.bed ?? '', wake: x.wake ?? '', quality: x.quality ?? '' })) },
    {
      key: 'journal',
      label: 'Journal and mood',
      rows: [
        ...journal.map((j) => ({ date: j.date, kind: j.type as string, text: j.content ?? Object.values(j.fields ?? {}).join(' | ') })),
        ...moods.map((m) => ({ date: m.date, kind: 'mood', text: `mood ${m.mood} of 5, energy ${m.energy} of 5${m.note ? `, ${m.note}` : ''}` })),
      ].sort(byDate),
    },
    { key: 'notes', label: 'Notes', rows: [...notes].sort((a, b) => b.updatedAt - a.updatedAt).map((n) => ({ note: n.title, folder: n.para, changed: format(n.updatedAt, 'yyyy-MM-dd'), text: n.content })) },
    { key: 'finance', label: 'Money', rows: [...transactions].sort(byDate).map((t) => ({ date: t.date, type: t.type, category: t.category, amount: t.amount, note: t.note ?? '' })) },
  ].filter((x) => x.rows.length);
  const set = sets.find((x) => x.key === picked) ?? sets[0];
  const needle = q.trim().toLowerCase();
  const rows = (set?.rows ?? []).filter((r) => !needle || Object.values(r).some((v) => String(v).toLowerCase().includes(needle)));

  /* ── Taking it away ── */
  const dailyCSV = () => {
    const byDay: Record<string, Record<string, number>> = {};
    for (const m of metrics) (byDay[m.date] ??= {})[m.type] = m.value;
    const table = year.map((d) => {
      const m = byDay[d.date] ?? {};
      const row: Row = { date: d.date, 'tasks done': d.tasksDone, 'habits %': d.habitsPct == null ? '' : Math.round(d.habitsPct * 100), 'focus minutes': d.focusMin, 'sleep hours': d.sleep ?? '', mood: d.mood ?? '', energy: d.energy ?? '' };
      for (const b of BUILTIN_METRICS) row[b.label] = m[b.type] ?? '';
      for (const t of trackers) row[t.name] = m[trackerMetricType(t.id)] ?? '';
      return row;
    });
    download(`lifeos-daily-${todayStr()}.csv`, toCSV(table), 'text/csv');
  };

  const summary = () => {
    const mine = goals.filter((g) => g.status !== 'dropped');
    const now = quarterKey();
    const line = (g: Goal) => {
      const said = Object.keys(Object.fromEntries((ctx.checkins ?? []).filter((c) => c.goalId === g.id && c.note).map((c) => [c.week, 1]))).sort();
      return [`- **${g.title}**: ${g.status === 'done' ? 'finished, ' : ''}${g.final?.words ?? readGoal(g, ctx).words}`, ...said.map((w) => `  - ${weekLabel(w)}: ${findCheckin(g.id, w, ctx)?.note}`)].join('\n');
    };
    return [
      `# ${qb.label}, as of ${todayStr()}`,
      '',
      '## Goals this quarter',
      ...mine.filter((g) => goalQuarter(g) === now).map(line),
      '',
      '## Life goals',
      ...mine.filter(isLifeGoal).map(line),
      '',
      `## In numbers (${range === 'quarter' ? 'this quarter' : `last ${days} days`})`,
      ...tiles.map((t) => `- ${t.label}: ${t.value}${t.sub ? ` (${t.sub})` : ''}`),
    ].join('\n');
  };

  if (!ctx.ready) return null;
  return (
    <div className="space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Data</h1>
          <p className="text-muted mt-0.5">Everything you have logged</p>
        </div>
        <Tabs
          value={range}
          onChange={setRange}
          tabs={[
            { key: 'quarter', label: qb.label },
            { key: '30', label: '30 days' },
            { key: '90', label: '90 days' },
            { key: '365', label: 'Year' },
          ]}
        />
      </header>

      {!sets.length && (
        <section className="card px-5 py-12 text-center">
          <h2 className="text-lg font-semibold">Nothing here yet</h2>
          <p className="text-muted mt-1">Your check-ins, numbers and finished tasks will collect here by themselves.</p>
        </section>
      )}

      {tiles.length > 0 && (
        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-4 gap-3">
          {tiles.map((t) => (
            <Stat key={t.label} label={t.label} value={<span className="first-letter:uppercase inline-block text-xl">{t.value}</span>} sub={t.sub} />
          ))}
        </div>
      )}

      {Object.keys(heat).length > 0 && (
        <section className="card p-5">
          <Section title="Days with something logged, last 12 months">
            <Heatmap values={Object.fromEntries(Object.entries(heat).map(([d, n]) => [d, Math.min(1, n / 6)]))} label={(d) => (heat[d] ? `${heat[d]} logged` : 'nothing logged')} weeks={52} cell={11} />
          </Section>
        </section>
      )}

      {(focusByGoal.length > 0 || patterns.length > 0) && (
        <div className="grid lg:grid-cols-2 gap-5 items-start">
          {focusByGoal.length > 0 && (
            <section className="card p-5">
              <Section title="Focus hours by goal">
                <div style={{ height: 24 + focusByGoal.length * 40 }}>
                  <ResponsiveContainer>
                    <BarChart data={focusByGoal} layout="vertical" margin={{ left: 0, right: 36, top: 4, bottom: 4 }}>
                      <XAxis type="number" hide />
                      <YAxis type="category" dataKey="name" tick={{ fill: 'var(--muted)', fontSize: 13 }} axisLine={false} tickLine={false} width={150} />
                      <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12, fontSize: 13 }} labelStyle={{ color: 'var(--muted)' }} itemStyle={{ color: 'var(--fg)' }} cursor={{ fill: 'var(--surface-2)' }} formatter={(v) => [`${v} h`, 'Focus']} />
                      <Bar dataKey="hours" fill="var(--muted)" radius={[0, 4, 4, 0]} maxBarSize={18} isAnimationActive={false}>
                        <LabelList dataKey="hours" position="right" fill="var(--fg)" fontSize={13} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </Section>
            </section>
          )}
          {patterns.length > 0 && (
            <section className="card p-5">
              <Section title="Patterns in the last year">
                <ul className="divide-y divide-line">
                  {patterns.map((p) => (
                    <li key={p.text} className="py-2.5 text-sm">
                      {p.text}
                    </li>
                  ))}
                </ul>
              </Section>
            </section>
          )}
        </div>
      )}

      {set && (
        <section className="card p-5 space-y-4">
          <div className="flex flex-wrap items-center gap-2">
            <Select value={set.key} onChange={(e) => setPicked(e.target.value)} aria-label="What to look at" className="!w-auto">
              {sets.map((x) => (
                <option key={x.key} value={x.key}>
                  {x.label} ({x.rows.length})
                </option>
              ))}
            </Select>
            <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Find in here" aria-label="Find in this table" className="!w-44 flex-1 sm:flex-none" />
            <Button variant="ghost" className="sm:ml-auto" disabled={!rows.length} icon={<Download size={15} />} onClick={() => download(`lifeos-${set.key}-${todayStr()}.csv`, toCSV(rows), 'text/csv')}>
              This table
            </Button>
          </div>
          {rows.length ? (
            <div className="overflow-auto max-h-[420px] border border-line rounded-xl">
              <table className="w-full text-sm text-left">
                <thead className="bg-surface-2 sticky top-0 text-muted">
                  <tr>
                    {Object.keys(rows[0]).map((c) => (
                      <th key={c} className="px-3 py-2 font-medium whitespace-nowrap first-letter:uppercase">
                        {c}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-line">
                  {rows.slice(0, MAX_ROWS).map((r, i) => (
                    <tr key={i}>
                      {Object.values(r).map((v, j) => (
                        <td key={j} className="px-3 py-2 max-w-[260px] truncate tabular-nums" title={String(v).length > 30 ? String(v) : undefined}>
                          {v}
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <p className="text-muted text-sm py-6 text-center">Nothing matches.</p>
          )}
          {rows.length > MAX_ROWS && <p className="text-sm text-muted">The newest {MAX_ROWS} of {fmtNum(rows.length)}. The download has all of them.</p>}
        </section>
      )}

      {sets.length > 0 && (
        <section className="card p-5 space-y-3">
          <div>
            <h2 className="font-semibold">Take it with you</h2>
            <p className="text-sm text-muted">It is your data. The full backup can be loaded again in Settings.</p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button
              icon={<Download size={15} />}
              onClick={async () => {
                download(`lifeos-backup-${todayStr()}.json`, JSON.stringify(await exportAll(), null, 2));
                toast('Backup downloaded', undefined, 'success');
              }}
            >
              Full backup
            </Button>
            <Button icon={<Download size={15} />} onClick={dailyCSV}>
              Day by day, for a spreadsheet
            </Button>
            <Button
              icon={copied ? <Check size={15} /> : <Copy size={15} />}
              onClick={async () => {
                await navigator.clipboard.writeText(summary());
                setCopied(true);
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? 'Copied' : 'Copy a summary'}
            </Button>
          </div>
        </section>
      )}
    </div>
  );
}
