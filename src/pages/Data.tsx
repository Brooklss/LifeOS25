import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Database, Download, Copy, Check } from 'lucide-react';
import {
  LineChart, Line, BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer,
} from 'recharts';
import { useCol, exportAll } from '../lib/store';
import { useSettings } from '../lib/settings';
import { buildDays, insights } from '../lib/metrics';
import { goalProgress, krProgress, resolveKeyResultValue, type GoalCtx } from '../lib/goals';
import {
  latestMetric, metricLabel, quarterBounds, quarterKey, trackerMetricType, useTrackers,
} from '../lib/trackers';
import { avg, download, dstr, fmtMin, pd, sum, toCSV, todayStr } from '../lib/utils';
import { toast } from '../lib/bus';
import { Card, PageHeader, Tabs, Button, Stat, Section, Heatmap, Input, ProgressBar, Empty } from '../components/ui';

type RangeKey = 'quarter' | '30' | '90' | '365';
type DatasetKey =
  | 'goals'
  | 'tasks'
  | 'metrics'
  | 'workouts'
  | 'habits'
  | 'focus'
  | 'sleep'
  | 'journal'
  | 'notes'
  | 'finance';

const tip = { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12 };
const axis = { fill: 'var(--muted)', fontSize: 11 };

export default function Data() {
  const [s] = useSettings();
  const [range, setRange] = useState<RangeKey>('quarter');
  const [dataset, setDataset] = useState<DatasetKey>('goals');
  const [q, setQ] = useState('');
  const [copied, setCopied] = useState(false);

  const goals = useCol('goals');
  const tasks = useCol('tasks');
  const habits = useCol('habits');
  const habitLogs = useCol('habitLogs');
  const focus = useCol('focusSessions');
  const moods = useCol('moods');
  const sleep = useCol('sleep');
  const metrics = useCol('metrics');
  const journal = useCol('journal');
  const workouts = useCol('workouts');
  const notes = useCol('notes');
  const transactions = useCol('transactions');
  const trackers = useTrackers(true);

  const curQ = quarterKey();
  const qb = quarterBounds(curQ);
  const daysInRange = range === 'quarter' ? Math.max(14, Math.ceil((Date.now() - qb.start.getTime()) / 86400000) + 1) : Number(range);

  const days = useMemo(
    () => buildDays({ tasks, habits, habitLogs, focus, moods, sleep, metrics, journal, workouts }, daysInRange, s),
    [tasks, habits, habitLogs, focus, moods, sleep, metrics, journal, workouts, daysInRange, s],
  );
  const year = useMemo(
    () => buildDays({ tasks, habits, habitLogs, focus, moods, sleep, metrics, journal, workouts }, 365, s),
    [tasks, habits, habitLogs, focus, moods, sleep, metrics, journal, workouts, s],
  );
  const goalCtx: GoalCtx = useMemo(
    () => ({ tasks, focus, workouts, metrics, habits, habitLogs, trackers }),
    [tasks, focus, workouts, metrics, habits, habitLogs, trackers],
  );

  const startDateStr = days[0]?.date ?? todayStr();
  const latestWeight = latestMetric(metrics, 'weight');
  const rangeWeights = metrics.filter((m) => m.type === 'weight' && m.date >= startDateStr).sort((a, b) => a.date.localeCompare(b.date));
  const weightDelta = rangeWeights.length >= 2 ? Math.round((rangeWeights[rangeWeights.length - 1].value - rangeWeights[0].value) * 10) / 10 : null;
  const rangeCalories = metrics.filter((m) => m.type === 'calories' && m.date >= startDateStr);
  const rangeProtein = metrics.filter((m) => m.type === 'protein' && m.date >= startDateStr);
  const rangeWorkouts = workouts.filter((w) => w.date >= startDateStr);

  const activeGoals = goals.filter((g) => g.status === 'active');
  const avgGoalPct = activeGoals.length
    ? Math.round((activeGoals.reduce((acc, g) => acc + goalProgress(g, goals, goalCtx), 0) / activeGoals.length) * 100)
    : 0;

  const focusByGoal = useMemo(() => {
    const map: Record<string, number> = {};
    for (const f of focus) {
      if (!f.completed || dstr(new Date(f.start)) < startDateStr) continue;
      const t = f.taskId ? tasks.find((x) => x.id === f.taskId) : undefined;
      const gId = f.goalId ?? t?.goalId;
      const label = goals.find((g) => g.id === gId)?.title ?? 'Unlinked';
      map[label] = (map[label] ?? 0) + f.minutes;
    }
    return Object.entries(map).map(([name, min]) => ({ name, hours: Math.round((min / 60) * 10) / 10 })).sort((a, b) => b.hours - a.hours);
  }, [focus, tasks, goals, startDateStr]);

  const foundInsights = useMemo(() => insights(year), [year]);
  const heat = useMemo(() => Object.fromEntries(year.map((d) => [d.date, d.score / 100])), [year]);

  // Build unified daily export including custom trackers and body metrics
  const exportDailyCSV = () => {
    const trackerCols = trackers.map((t) => ({ id: t.id, key: trackerMetricType(t.id), name: t.name }));
    const metricLookup: Record<string, Record<string, number>> = {};
    for (const m of metrics) (metricLookup[m.date] ??= {})[m.type] = m.value;
    const rows = year.map((d) => {
      const m = metricLookup[d.date] ?? {};
      const row: Record<string, unknown> = {
        date: d.date,
        tasksDone: d.tasksDone,
        habitsPct: d.habitsPct == null ? '' : Math.round(d.habitsPct * 100),
        focusMin: d.focusMin,
        sleepHours: d.sleep ?? '',
        weight: m.weight ?? '',
        calories: m.calories ?? '',
        protein: m.protein ?? '',
        water: d.water,
        steps: d.steps,
        mood: d.mood ?? '',
        energy: d.energy ?? '',
        exercised: d.exercised ? 'yes' : 'no',
      };
      for (const tc of trackerCols) row[tc.name] = m[tc.key] ?? '';
      return row;
    });
    download(`lifeos-daily-${todayStr()}.csv`, toCSV(rows), 'text/csv');
  };

  const buildMarkdownReport = () => {
    const lines: string[] = [
      `# LifeOS Summary (${qb.label}) — Generated ${todayStr()}`,
      '',
      '## Goals',
      ...goals
        .filter((g) => g.status !== 'dropped')
        .map((g) => {
          const pct = Math.round(goalProgress(g, goals, goalCtx) * 100);
          const krs = (g.keyResults ?? [])
            .map((kr) => `  - ${kr.title}: ${resolveKeyResultValue(kr, g, goalCtx)} / ${kr.target} ${kr.unit ?? ''} (${Math.round(krProgress(kr, resolveKeyResultValue(kr, g, goalCtx)) * 100)}%)`)
            .join('\n');
          return `- **${g.title}** [${g.status}, ${pct}%]${g.deadline ? ` (due ${g.deadline})` : ''}${krs ? `\n${krs}` : ''}`;
        }),
      '',
      '## Metrics Summary (Selected Range)',
      `- Tasks completed: ${sum(days.map((d) => d.tasksDone))}`,
      `- Focus hours: ${(sum(days.map((d) => d.focusMin)) / 60).toFixed(1)}h`,
      `- Workouts logged: ${rangeWorkouts.length}`,
      `- Latest weight: ${latestWeight ? `${latestWeight.value} kg (${latestWeight.date})` : 'n/a'}`,
      `- Avg calories: ${rangeCalories.length ? Math.round(avg(rangeCalories.map((x) => x.value))) : 'n/a'}`,
      `- Avg protein: ${rangeProtein.length ? Math.round(avg(rangeProtein.map((x) => x.value))) + 'g' : 'n/a'}`,
      '',
      '## Custom Trackers',
      ...trackers.map((tr) => {
        const mType = trackerMetricType(tr.id);
        const rows = metrics.filter((m) => m.type === mType && m.date >= startDateStr);
        const total = Math.round(sum(rows.map((r) => r.value)) * 10) / 10;
        return `- **${tr.name}**: ${rows.length} logs, total ${total} ${tr.unit ?? ''}`;
      }),
    ];
    return lines.join('\n');
  };

  // Explorer table rows
  const explorer = useMemo(() => {
    const rowSets: Record<DatasetKey, Record<string, unknown>[]> = {
      goals: goals.map((g) => ({
        title: g.title,
        horizon: g.horizon,
        period: g.period ?? '',
        area: g.area,
        status: g.status,
        progressPct: Math.round(goalProgress(g, goals, goalCtx) * 100),
        deadline: g.deadline ?? '',
        keyResults: (g.keyResults ?? []).map((k) => `${k.title}: ${resolveKeyResultValue(k, g, goalCtx)}/${k.target}${k.unit ?? ''}`).join('; '),
      })),
      tasks: tasks.map((t) => ({
        title: t.title,
        status: t.status,
        priority: `P${t.priority}`,
        due: t.due ?? '',
        goal: goals.find((g) => g.id === t.goalId)?.title ?? '',
        completedAt: t.completedAt ? format(t.completedAt, 'yyyy-MM-dd') : '',
      })),
      metrics: [...metrics]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((m) => {
          const info = metricLabel(m.type, trackers);
          return { date: m.date, metric: info.label, value: m.value, unit: info.unit, note: m.note ?? '' };
        }),
      workouts: [...workouts]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((w) => ({
          date: w.date,
          name: w.name,
          minutes: w.minutes ?? '',
          exercises: w.exercises.map((e) => `${e.name} (${e.sets.length} sets)`).join('; '),
        })),
      habits: [...habitLogs]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((l) => ({
          date: l.date,
          habit: habits.find((h) => h.id === l.habitId)?.name ?? l.habitId,
          value: l.value,
        })),
      focus: [...focus]
        .sort((a, b) => b.start - a.start)
        .map((f) => ({
          date: format(f.start, 'yyyy-MM-dd HH:mm'),
          minutes: f.minutes,
          completed: f.completed ? 'yes' : 'no',
          goal: goals.find((g) => g.id === f.goalId)?.title ?? '',
          task: tasks.find((t) => t.id === f.taskId)?.title ?? '',
          note: f.note ?? '',
        })),
      sleep: [...sleep]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((x) => ({ date: x.date, bed: x.bed, wake: x.wake, hours: x.hours, quality: x.quality })),
      journal: [
        ...journal.map((j) => ({ date: j.date, kind: `journal:${j.type}`, summary: j.content ?? Object.values(j.fields ?? {}).join(' | ') })),
        ...moods.map((m) => ({ date: m.date, kind: 'mood', summary: `mood ${m.mood}/5, energy ${m.energy}/5${m.note ? ` — ${m.note}` : ''}` })),
      ].sort((a, b) => String(b.date).localeCompare(String(a.date))),
      notes: [...notes]
        .sort((a, b) => b.updatedAt - a.updatedAt)
        .map((n) => ({ title: n.title, folder: n.para, updated: format(n.updatedAt, 'yyyy-MM-dd'), content: n.content.slice(0, 120) })),
      finance: [...transactions]
        .sort((a, b) => b.date.localeCompare(a.date))
        .map((t) => ({ date: t.date, type: t.type, category: t.category, amount: t.amount, note: t.note ?? '' })),
    };

    const raw = rowSets[dataset] ?? [];
    const ql = q.trim().toLowerCase();
    return ql
      ? raw.filter((row) => Object.values(row).some((v) => String(v).toLowerCase().includes(ql)))
      : raw;
  }, [dataset, q, goals, tasks, metrics, workouts, habits, habitLogs, focus, sleep, journal, moods, notes, transactions, trackers, goalCtx]);

  const cols = explorer[0] ? Object.keys(explorer[0]) : [];

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<Database size={20} />}
        title="Data & Insights"
        subtitle="Everything you track across goals, tasks, gym, body, and custom metrics — inspectable and exportable anytime."
        actions={
          <div className="flex flex-wrap gap-2">
            <Button
              size="sm"
              icon={copied ? <Check size={14} /> : <Copy size={14} />}
              onClick={async () => {
                await navigator.clipboard.writeText(buildMarkdownReport());
                setCopied(true);
                toast('Copied quarter summary (Markdown)', undefined, 'success');
                setTimeout(() => setCopied(false), 2000);
              }}
            >
              {copied ? 'Copied' : 'Copy MD report'}
            </Button>
            <Button size="sm" icon={<Download size={14} />} onClick={exportDailyCSV}>
              Daily CSV
            </Button>
            <Button
              size="sm"
              variant="primary"
              icon={<Download size={14} />}
              onClick={async () => {
                download(`lifeos-backup-${todayStr()}.json`, JSON.stringify(await exportAll(), null, 2));
                toast('Full backup downloaded', undefined, 'success');
              }}
            >
              Full JSON
            </Button>
          </div>
        }
      />

      <Tabs
        size="sm"
        value={range}
        onChange={setRange}
        tabs={[
          { key: 'quarter', label: qb.label },
          { key: '30', label: '30 days' },
          { key: '90', label: '90 days' },
          { key: '365', label: 'Year' },
        ]}
      />

      {/* Core Metrics Snapshot */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3">
        <Stat label="Active goals" value={`${avgGoalPct}%`} sub={`${activeGoals.length} active`} />
        <Stat label="Tasks done" value={sum(days.map((d) => d.tasksDone))} />
        <Stat label="Deep work" value={fmtMin(sum(days.map((d) => d.focusMin)))} />
        <Stat label="Workouts" value={rangeWorkouts.length} />
        <Stat
          label="Weight"
          value={latestWeight ? `${latestWeight.value} kg` : '—'}
          sub={weightDelta != null ? `${weightDelta > 0 ? '+' : ''}${weightDelta} kg in range` : undefined}
        />
        <Stat
          label="Avg calories"
          value={rangeCalories.length ? Math.round(avg(rangeCalories.map((x) => x.value))) : '—'}
          sub={rangeProtein.length ? `${Math.round(avg(rangeProtein.map((x) => x.value)))}g protein` : undefined}
        />
      </div>

      {/* Goal Progress Overview */}
      {activeGoals.length > 0 && (
        <Card className="space-y-3">
          <Section title="Active goal progress">
            <div className="grid sm:grid-cols-2 gap-3">
              {activeGoals.map((g) => {
                const p = goalProgress(g, goals, goalCtx);
                return (
                  <div key={g.id} className="p-3 rounded-xl bg-surface-2 space-y-2">
                    <div className="flex items-center justify-between text-sm">
                      <span className="font-semibold truncate">{g.title}</span>
                      <span className="tabular-nums font-bold">{Math.round(p * 100)}%</span>
                    </div>
                    <ProgressBar value={p} height={6} />
                    {g.keyResults?.length ? (
                      <div className="text-[11px] text-muted space-y-0.5">
                        {g.keyResults.map((kr) => (
                          <div key={kr.id} className="flex justify-between">
                            <span className="truncate">{kr.title}</span>
                            <span className="tabular-nums">
                              {resolveKeyResultValue(kr, g, goalCtx)} / {kr.target} {kr.unit}
                            </span>
                          </div>
                        ))}
                      </div>
                    ) : null}
                  </div>
                );
              })}
            </div>
          </Section>
        </Card>
      )}

      {/* Charts */}
      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <Section title="Consistency · last 12 months">
            <Heatmap values={heat} weeks={52} cell={10} />
          </Section>
        </Card>

        <Card>
          <Section title="Focus hours by goal">
            {focusByGoal.length ? (
              <div className="h-44">
                <ResponsiveContainer>
                  <BarChart data={focusByGoal} layout="vertical">
                    <XAxis type="number" tick={axis} axisLine={false} tickLine={false} />
                    <YAxis type="category" dataKey="name" tick={axis} axisLine={false} tickLine={false} width={110} />
                    <Tooltip contentStyle={tip} cursor={{ fill: 'var(--surface-2)' }} />
                    <Bar dataKey="hours" fill="var(--fg)" radius={[0, 4, 4, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-xs text-muted py-10 text-center">Complete focus sessions linked to goals or tasks to see time allocation.</p>
            )}
          </Section>
        </Card>

        {rangeWeights.length > 1 && (
          <Card>
            <Section title="Body weight trend">
              <div className="h-44">
                <ResponsiveContainer>
                  <LineChart data={rangeWeights.map((m) => ({ day: format(pd(m.date), 'MMM d'), value: m.value }))}>
                    <XAxis dataKey="day" tick={axis} axisLine={false} tickLine={false} />
                    <YAxis domain={['dataMin - 1', 'dataMax + 1']} tick={axis} axisLine={false} tickLine={false} width={36} />
                    <Tooltip contentStyle={tip} />
                    <Line dataKey="value" stroke="var(--fg)" strokeWidth={2} dot={{ r: 2.5 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </Section>
          </Card>
        )}

        {foundInsights.length > 0 && (
          <Card>
            <Section title="Patterns found">
              <div className="space-y-2">
                {foundInsights.slice(0, 5).map((i, idx) => (
                  <div key={idx} className="flex items-center gap-2.5 text-sm p-2.5 rounded-xl bg-surface-2">
                    <span>{i.emoji}</span>
                    <span className="flex-1">{i.text}</span>
                    <span className={i.positive ? 'text-win font-semibold' : 'text-danger font-semibold'}>{i.positive ? '▲' : '▼'}</span>
                  </div>
                ))}
              </div>
            </Section>
          </Card>
        )}
      </div>

      {/* All Data Explorer */}
      <Card className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h2 className="font-semibold">All Data Explorer</h2>
            <p className="text-xs text-muted">Inspect, filter, or export any dataset directly.</p>
          </div>
          <div className="flex items-center gap-2">
            <Input
              value={q}
              onChange={(e) => setQ(e.target.value)}
              placeholder="Filter rows..."
              className="!w-44 !py-1.5 text-xs"
            />
            <Button
              size="sm"
              variant="secondary"
              disabled={!explorer.length}
              icon={<Download size={13} />}
              onClick={() => download(`lifeos-${dataset}-${todayStr()}.csv`, toCSV(explorer), 'text/csv')}
            >
              CSV ({explorer.length})
            </Button>
          </div>
        </div>

        <Tabs
          size="sm"
          value={dataset}
          onChange={setDataset}
          tabs={[
            { key: 'goals', label: 'Goals' },
            { key: 'tasks', label: 'Tasks' },
            { key: 'metrics', label: 'Metrics & Trackers' },
            { key: 'workouts', label: 'Workouts' },
            { key: 'habits', label: 'Habit Logs' },
            { key: 'focus', label: 'Focus' },
            { key: 'sleep', label: 'Sleep' },
            { key: 'journal', label: 'Journal & Mood' },
            { key: 'notes', label: 'Notes' },
            { key: 'finance', label: 'Finance' },
          ]}
        />

        {explorer.length ? (
          <div className="overflow-x-auto max-h-[420px] border border-line rounded-xl">
            <table className="w-full text-xs text-left">
              <thead className="bg-surface-2 sticky top-0 border-b border-line text-muted uppercase">
                <tr>
                  {cols.map((c) => (
                    <th key={c} className="px-3 py-2 font-semibold whitespace-nowrap">
                      {c}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className="divide-y divide-line/60">
                {explorer.slice(0, 200).map((row, idx) => (
                  <tr key={idx} className="hover:bg-surface-2/60">
                    {cols.map((c) => (
                      <td key={c} className="px-3 py-2 max-w-[260px] truncate">
                        {String(row[c] ?? '')}
                      </td>
                    ))}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : (
          <Empty icon="🗂️" title="No records here yet" body="Entries you log across Today, Goals, and Track appear here automatically." />
        )}
      </Card>
    </div>
  );
}
