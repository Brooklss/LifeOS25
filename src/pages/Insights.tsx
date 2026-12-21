import { useMemo, useState } from 'react';
import { format } from 'date-fns';
import { LineChart as LineIcon, Download, Printer } from 'lucide-react';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar } from 'recharts';
import { useCol } from '../lib/store';
import { useSettings } from '../lib/settings';
import { buildDays, insights } from '../lib/metrics';
import { useXp } from '../lib/hooks';
import { avg, download, fmtMin, pd, sum, toCSV, todayStr } from '../lib/utils';
import { Card, PageHeader, Tabs, Button, Stat, Section, Empty, Heatmap } from '../components/ui';

const tip = { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12 };
const axis = { fill: 'var(--muted)', fontSize: 11 };

export default function Insights() {
  const [s] = useSettings();
  const [range, setRange] = useState<'30' | '90' | '365'>('30');
  const tasks = useCol('tasks');
  const habits = useCol('habits');
  const habitLogs = useCol('habitLogs');
  const focus = useCol('focusSessions');
  const moods = useCol('moods');
  const sleep = useCol('sleep');
  const metrics = useCol('metrics');
  const journal = useCol('journal');
  const workouts = useCol('workouts');
  const books = useCol('books');
  const xp = useXp();
  const n = Number(range);
  const days = useMemo(() => buildDays({ tasks, habits, habitLogs, focus, moods, sleep, metrics, journal, workouts }, n, s), [tasks, habits, habitLogs, focus, moods, sleep, metrics, journal, workouts, n, s]);
  const year = useMemo(() => buildDays({ tasks, habits, habitLogs, focus, moods, sleep, metrics, journal, workouts }, 365, s), [tasks, habits, habitLogs, focus, moods, sleep, metrics, journal, workouts, s]);
  const found = useMemo(() => insights(year), [year]);
  const chart = days.map((d) => ({ ...d, day: format(pd(d.date), n > 60 ? 'MMM d' : 'd MMM'), focusH: Math.round((d.focusMin / 60) * 10) / 10, habits: d.habitsPct == null ? null : Math.round(d.habitsPct * 100) }));
  const heat = Object.fromEntries(year.map((d) => [d.date, d.score / 100]));
  const best = [...days].sort((a, b) => b.score - a.score)[0];
  const thisYear = String(new Date().getFullYear());
  const yDays = year.filter((d) => d.date.startsWith(thisYear));

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<LineIcon size={20} />}
        title="Insights"
        subtitle="Your data, turned into self-knowledge."
        actions={
          <>
            <Button size="sm" variant="ghost" icon={<Download size={14} />} onClick={() => download(`lifeos-daily-${todayStr()}.csv`, toCSV(year.map((d) => ({ ...d }))), 'text/csv')}>
              CSV
            </Button>
            <Button size="sm" variant="ghost" icon={<Printer size={14} />} onClick={() => print()}>
              Print
            </Button>
          </>
        }
      />
      <Tabs size="sm" value={range} onChange={setRange} tabs={[{ key: '30', label: '30 days' }, { key: '90', label: '90 days' }, { key: '365', label: 'Year' }]} />
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
        <Stat label="Avg Life Score" value={Math.round(avg(days.map((d) => d.score)))} sub={best ? `best ${best.score} on ${format(pd(best.date), 'MMM d')}` : undefined} />
        <Stat label="Tasks done" value={sum(days.map((d) => d.tasksDone))} />
        <Stat label="Deep work" value={fmtMin(sum(days.map((d) => d.focusMin)))} />
        <Stat label="Habit rate" value={`${Math.round(avg(days.filter((d) => d.habitsPct != null).map((d) => d.habitsPct!)) * 100)}%`} />
      </div>

      <Card>
        <Section title="Life Score · last 12 months">
          <Heatmap values={heat} weeks={52} cell={11} />
        </Section>
      </Card>

      <Card>
        <Section title="What moves the needle">
          {found.length ? (
            <div className="grid md:grid-cols-2 gap-2">
              {found.map((i, k) => (
                <div key={k} className="flex items-start gap-3 p-3 rounded-xl bg-surface-2">
                  <span className="text-xl">{i.emoji}</span>
                  <span className="text-sm flex-1">{i.text}</span>
                  <span className={i.positive ? 'text-emerald-400 text-sm font-semibold' : 'text-rose-400 text-sm font-semibold'}>
                    {i.positive ? '▲' : '▼'}
                  </span>
                </div>
              ))}
            </div>
          ) : (
            <Empty icon="🔬" title="Not enough data yet" body="Log mood, sleep, habits and focus for about two weeks. Then the correlation engine shows what actually makes your days better." />
          )}
        </Section>
      </Card>

      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <Section title="Life Score">
            <div className="h-56">
              <ResponsiveContainer>
                <LineChart data={chart}>
                  <XAxis dataKey="day" tick={axis} axisLine={false} tickLine={false} minTickGap={20} />
                  <YAxis domain={[0, 100]} tick={axis} axisLine={false} tickLine={false} width={28} />
                  <Tooltip contentStyle={tip} />
                  <Line dataKey="score" stroke="var(--fg)" strokeWidth={2} dot={false} />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Section>
        </Card>
        <Card>
          <Section title="Deep work (hours)">
            <div className="h-56">
              <ResponsiveContainer>
                <BarChart data={chart}>
                  <XAxis dataKey="day" tick={axis} axisLine={false} tickLine={false} minTickGap={20} />
                  <YAxis tick={axis} axisLine={false} tickLine={false} width={28} />
                  <Tooltip contentStyle={tip} cursor={{ fill: 'var(--surface-2)' }} />
                  <Bar dataKey="focusH" fill="var(--muted)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Section>
        </Card>
        <Card>
          <Section title="Mood & energy">
            <div className="h-56">
              <ResponsiveContainer>
                <LineChart data={chart}>
                  <XAxis dataKey="day" tick={axis} axisLine={false} tickLine={false} minTickGap={20} />
                  <YAxis domain={[1, 5]} tick={axis} axisLine={false} tickLine={false} width={28} />
                  <Tooltip contentStyle={tip} />
                  <Line dataKey="mood" stroke="var(--fg)" strokeWidth={2} dot={false} connectNulls />
                  <Line dataKey="energy" stroke="var(--faint)" strokeWidth={2} dot={false} connectNulls strokeDasharray="4 3" />
                </LineChart>
              </ResponsiveContainer>
            </div>
          </Section>
        </Card>
        <Card>
          <Section title="Habit completion (%)">
            <div className="h-56">
              <ResponsiveContainer>
                <BarChart data={chart}>
                  <XAxis dataKey="day" tick={axis} axisLine={false} tickLine={false} minTickGap={20} />
                  <YAxis domain={[0, 100]} tick={axis} axisLine={false} tickLine={false} width={28} />
                  <Tooltip contentStyle={tip} cursor={{ fill: 'var(--surface-2)' }} />
                  <Bar dataKey="habits" fill="var(--muted)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Section>
        </Card>
      </div>

      <Card className="!p-6">
        <div className="text-xs uppercase tracking-widest text-muted">Your {thisYear}, wrapped</div>
        <div className="grid grid-cols-2 md:grid-cols-4 gap-5 mt-4">
          <Wrapped n={sum(yDays.map((d) => d.tasksDone))} label="tasks completed" />
          <Wrapped n={Math.round(sum(yDays.map((d) => d.focusMin)) / 60)} label="hours of deep work" />
          <Wrapped n={books.filter((b) => b.finishedAt?.startsWith(thisYear)).length} label="books finished" />
          <Wrapped n={yDays.filter((d) => d.journaled).length} label="days journaled" />
          <Wrapped n={yDays.filter((d) => d.exercised).length} label="active days" />
          <Wrapped n={yDays.filter((d) => d.habitsPct === 1).length} label="perfect habit days" />
          <Wrapped n={xp.level} label="level reached" special />
          <Wrapped n={xp.total} label="XP earned (all time)" special />
        </div>
      </Card>
    </div>
  );
}

function Wrapped({ n, label, special }: { n: number; label: string; special?: boolean }) {
  return (
    <div>
      <div className={special ? 'text-3xl font-black text-xp' : 'text-3xl font-black'}>{n.toLocaleString()}</div>
      <div className="text-xs text-muted">{label}</div>
    </div>
  );
}
