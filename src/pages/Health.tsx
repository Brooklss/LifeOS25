import { useEffect, useMemo, useState } from 'react';
import { addDays, format } from 'date-fns';
import { HeartPulse, Plus, Minus, Moon, Droplets, Footprints, Scale, Play, Square, Wind } from 'lucide-react';
import { motion } from 'framer-motion';
import { LineChart, Line, XAxis, YAxis, Tooltip, ResponsiveContainer, BarChart, Bar, ReferenceLine, Cell } from 'recharts';
import { useCol, upsert } from '../lib/store';
import { useSettings } from '../lib/settings';
import { award } from '../lib/xp';
import { sfx } from '../lib/audio';
import { toast } from '../lib/bus';
import { avg, cn, dstr, fmtClock, pd, sum, timeToMin, todayStr, round } from '../lib/utils';
import { Card, PageHeader, Tabs, Button, Input, Field, ProgressRing, Section, Stat, Stars } from '../components/ui';
import type { Metric } from '../lib/types';

type Tab = 'overview' | 'sleep' | 'nutrition' | 'mind';
const tip = { background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12 };
const axis = { fill: 'var(--muted)', fontSize: 11 };

async function setMetric(type: Metric['type'], value: number, date = todayStr()) {
  await upsert('metrics', { id: `${type}_${date}`, type, date, value });
}

export default function Health() {
  const [tab, setTab] = useState<Tab>('overview');
  return (
    <div className="space-y-5">
      <PageHeader icon={<HeartPulse size={20} />} title="Health" subtitle="Sleep, hydration, nutrition, and recovery." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'overview', label: 'Overview' },
          { key: 'sleep', label: 'Sleep' },
          { key: 'nutrition', label: 'Nutrition' },
          { key: 'mind', label: 'Mind' },
        ]}
      />
      {tab === 'overview' && <Overview />}
      {tab === 'sleep' && <SleepTab />}
      {tab === 'nutrition' && <NutritionTab />}
      {tab === 'mind' && <MindTab />}
    </div>
  );
}

function useMetricMap(type: Metric['type']) {
  const metrics = useCol('metrics');
  return useMemo(() => Object.fromEntries(metrics.filter((m) => m.type === type).map((m) => [m.date, m.value])) as Record<string, number>, [metrics, type]);
}

function series(map: Record<string, number>, days: number) {
  return Array.from({ length: days }, (_, i) => {
    const d = addDays(new Date(), i - days + 1);
    return { day: format(d, days > 14 ? 'MMM d' : 'EEE'), value: map[dstr(d)] ?? null };
  });
}

function Overview() {
  const [s] = useSettings();
  const water = useMetricMap('water');
  const steps = useMetricMap('steps');
  const weight = useMetricMap('weight');
  const sleep = useCol('sleep');
  const today = todayStr();
  const w = water[today] ?? 0;
  const st = steps[today] ?? 0;
  const lastSleep = [...sleep].sort((a, b) => b.date.localeCompare(a.date))[0];
  const weights = Object.entries(weight).sort(([a], [b]) => a.localeCompare(b));
  const [stepInput, setStepInput] = useState('');
  const [wInput, setWInput] = useState('');
  const addWater = async (d: number) => {
    await setMetric('water', Math.max(0, w + d));
    if (d > 0) {
      sfx.pop();
      if (w + d === s.waterGoal) {
        await award(10, 'Hydration goal', 'strength');
        toast('Hydration goal hit! 💧', undefined, 'success');
      }
    }
  };
  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-2 xl:grid-cols-4 gap-4">
        <Card className="flex flex-col items-center text-center">
          <ProgressRing value={w / s.waterGoal} size={110} stroke={10}>
            <Droplets className="text-muted mx-auto" size={20} />
            <div className="text-xl font-black">
              {w}/{s.waterGoal}
            </div>
          </ProgressRing>
          <div className="text-sm text-muted mt-2">Glasses of water</div>
          <div className="flex gap-2 mt-3">
            <Button size="sm" onClick={() => void addWater(-1)} aria-label="Remove a glass">
              <Minus size={14} />
            </Button>
            <Button size="sm" variant="primary" onClick={() => void addWater(1)} icon={<Plus size={14} />}>
              Glass
            </Button>
          </div>
        </Card>
        <Card className="flex flex-col items-center text-center">
          <ProgressRing value={st / s.stepsGoal} size={110} stroke={10}>
            <Footprints className="text-muted mx-auto" size={20} />
            <div className="text-lg font-black">{st.toLocaleString()}</div>
          </ProgressRing>
          <div className="text-sm text-muted mt-2">Steps · goal {s.stepsGoal.toLocaleString()}</div>
          <div className="flex gap-2 mt-3">
            <Input type="number" value={stepInput} onChange={(e) => setStepInput(e.target.value)} placeholder="Steps" className="!w-24 !py-1.5" />
            <Button
              size="sm"
              variant="primary"
              onClick={async () => {
                const v = Number(stepInput);
                if (!v) return;
                await setMetric('steps', v);
                if (v >= s.stepsGoal && st < s.stepsGoal) await award(15, 'Step goal', 'strength');
                setStepInput('');
              }}
            >
              Set
            </Button>
          </div>
        </Card>
        <Card className="flex flex-col items-center text-center">
          <div className="w-[110px] h-[110px] rounded-full flex flex-col items-center justify-center bg-surface-2 border-[10px] border-surface-3">
            <Moon className="text-muted" size={20} />
            <div className="text-xl font-black">{lastSleep ? `${lastSleep.hours}h` : '–'}</div>
          </div>
          <div className="text-sm text-muted mt-2">Last night&apos;s sleep</div>
          <div className="text-xs text-faint mt-3">{lastSleep?.quality ? `Quality ${'★'.repeat(lastSleep.quality)}` : 'Log it in the Sleep tab'}</div>
        </Card>
        <Card className="flex flex-col items-center text-center">
          <div className="w-[110px] h-[110px] rounded-full flex flex-col items-center justify-center bg-surface-2 border-[10px] border-surface-3">
            <Scale className="text-muted" size={20} />
            <div className="text-xl font-black">{weights.length ? weights[weights.length - 1][1] : '–'}</div>
          </div>
          <div className="text-sm text-muted mt-2">Weight</div>
          <div className="flex gap-2 mt-3">
            <Input type="number" step="0.1" value={wInput} onChange={(e) => setWInput(e.target.value)} placeholder="kg / lb" className="!w-24 !py-1.5" />
            <Button
              size="sm"
              variant="primary"
              onClick={async () => {
                if (!Number(wInput)) return;
                await setMetric('weight', Number(wInput));
                setWInput('');
              }}
            >
              Log
            </Button>
          </div>
        </Card>
      </div>
      <div className="grid lg:grid-cols-2 gap-5">
        <Card>
          <Section title="Steps · 14 days">
            <div className="h-48">
              <ResponsiveContainer>
                <BarChart data={series(steps, 14)}>
                  <XAxis dataKey="day" tick={axis} axisLine={false} tickLine={false} />
                  <Tooltip contentStyle={tip} cursor={{ fill: 'var(--surface-2)' }} />
                  <ReferenceLine y={s.stepsGoal} stroke="#10b981" strokeDasharray="4 4" />
                  <Bar dataKey="value" fill="#10b981" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Section>
        </Card>
        <Card>
          <Section title="Weight trend">
            {weights.length > 1 ? (
              <div className="h-48">
                <ResponsiveContainer>
                  <LineChart data={weights.map(([d, v]) => ({ day: format(pd(d), 'MMM d'), value: v }))}>
                    <XAxis dataKey="day" tick={axis} axisLine={false} tickLine={false} />
                    <YAxis domain={['dataMin - 2', 'dataMax + 2']} tick={axis} axisLine={false} tickLine={false} width={35} />
                    <Tooltip contentStyle={tip} />
                    <Line dataKey="value" stroke="#f59e0b" strokeWidth={2.5} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            ) : (
              <p className="text-sm text-muted">Log your weight a couple of times to see the trend.</p>
            )}
          </Section>
        </Card>
      </div>
    </div>
  );
}

function SleepTab() {
  const [s] = useSettings();
  const logs = useCol('sleep');
  const [bed, setBed] = useState('23:00');
  const [wake, setWake] = useState('07:00');
  const [quality, setQuality] = useState(4);
  const [date, setDate] = useState(todayStr());
  const hours = round((((timeToMin(wake) - timeToMin(bed)) % 1440) + 1440) % 1440 / 60, 1);
  const sorted = [...logs].sort((a, b) => a.date.localeCompare(b.date));
  const last14 = Array.from({ length: 14 }, (_, i) => {
    const d = dstr(addDays(new Date(), i - 13));
    const l = logs.find((x) => x.date === d);
    return { day: format(pd(d), 'EEE'), hours: l?.hours ?? null, quality: l?.quality ?? 0 };
  });
  const week = sorted.filter((l) => l.date > dstr(addDays(new Date(), -7)));
  const debt = sum(week.map((l) => Math.max(0, s.sleepGoal - l.hours)));
  const bedMins = week.flatMap((l) => (l.bed ? [timeToMin(l.bed) < 720 ? timeToMin(l.bed) + 1440 : timeToMin(l.bed)] : []));
  const bedSd = bedMins.length > 2 ? Math.sqrt(avg(bedMins.map((m) => (m - avg(bedMins)) ** 2))) : 0;
  const save = async () => {
    const isNew = !logs.some((l) => l.date === date);
    await upsert('sleep', { id: `sleep_${date}`, date, bed, wake, hours, quality });
    if (isNew) await award(hours >= s.sleepGoal - 0.5 ? 10 : 3, 'Sleep logged', 'strength');
    toast('Sleep logged', `${hours}h · ${'★'.repeat(quality)}`, 'success');
  };
  return (
    <div className="grid lg:grid-cols-[360px_1fr] gap-5">
      <Card>
        <div className="font-semibold mb-4">Log sleep</div>
        <div className="space-y-3">
          <Field label="Wake-up date">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Bedtime">
              <Input type="time" value={bed} onChange={(e) => setBed(e.target.value)} />
            </Field>
            <Field label="Wake time">
              <Input type="time" value={wake} onChange={(e) => setWake(e.target.value)} />
            </Field>
          </div>
          <div className="text-center py-2">
            <div className="text-4xl font-black grad-text">{hours}h</div>
          </div>
          <Field label="Quality">
            <Stars value={quality} onChange={setQuality} size={24} />
          </Field>
          <Button variant="primary" className="w-full" onClick={() => void save()}>
            Save
          </Button>
        </div>
      </Card>
      <div className="space-y-5 min-w-0">
        <div className="grid grid-cols-3 gap-3">
          <Stat label="7-day avg" value={week.length ? `${round(avg(week.map((l) => l.hours)), 1)}h` : '–'} sub={`goal ${s.sleepGoal}h`} />
          <Stat label="Sleep debt" value={`${round(debt, 1)}h`} sub="this week" color={debt > 5 ? '#f43f5e' : undefined} />
          <Stat label="Bedtime drift" value={bedSd ? `±${Math.round(bedSd)}m` : '–'} sub="lower is better" />
        </div>
        <Card>
          <Section title="Last 14 nights">
            <div className="h-56">
              <ResponsiveContainer>
                <BarChart data={last14}>
                  <XAxis dataKey="day" tick={axis} axisLine={false} tickLine={false} />
                  <YAxis tick={axis} axisLine={false} tickLine={false} width={25} domain={[0, 12]} />
                  <Tooltip contentStyle={tip} cursor={{ fill: 'var(--surface-2)' }} />
                  <ReferenceLine y={s.sleepGoal} stroke="#818cf8" strokeDasharray="4 4" />
                  <Bar dataKey="hours" radius={[6, 6, 0, 0]}>
                    {last14.map((d, i) => (
                      <Cell key={i} fill={d.hours != null && d.hours >= s.sleepGoal ? '#818cf8' : '#6366f180'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Section>
        </Card>
      </div>
    </div>
  );
}

function NutritionTab() {
  const [s] = useSettings();
  const cal = useMetricMap('calories');
  const pro = useMetricMap('protein');
  const today = todayStr();
  const [c, setC] = useState('');
  const [p, setP] = useState('');
  const add = async () => {
    if (Number(c)) await setMetric('calories', (cal[today] ?? 0) + Number(c));
    if (Number(p)) {
      const before = pro[today] ?? 0;
      await setMetric('protein', before + Number(p));
      if (before < s.proteinGoal && before + Number(p) >= s.proteinGoal) await award(10, 'Protein goal', 'strength');
    }
    setC('');
    setP('');
  };
  const data = Array.from({ length: 14 }, (_, i) => {
    const d = dstr(addDays(new Date(), i - 13));
    return { day: format(pd(d), 'EEE'), calories: cal[d] ?? null, protein: pro[d] ?? null };
  });
  return (
    <div className="space-y-5">
      <div className="grid sm:grid-cols-2 gap-4">
        <Card className="flex items-center gap-5">
          <ProgressRing value={(cal[today] ?? 0) / s.calorieGoal} size={100} stroke={10}>
            <div className="text-lg font-black">{cal[today] ?? 0}</div>
            <div className="text-[10px] text-muted">kcal</div>
          </ProgressRing>
          <div>
            <div className="font-semibold">Calories</div>
            <div className="text-sm text-muted">
              {Math.max(0, s.calorieGoal - (cal[today] ?? 0))} left of {s.calorieGoal}
            </div>
          </div>
        </Card>
        <Card className="flex items-center gap-5">
          <ProgressRing value={(pro[today] ?? 0) / s.proteinGoal} size={100} stroke={10}>
            <div className="text-lg font-black">{pro[today] ?? 0}g</div>
            <div className="text-[10px] text-muted">protein</div>
          </ProgressRing>
          <div>
            <div className="font-semibold">Protein</div>
            <div className="text-sm text-muted">
              {Math.max(0, s.proteinGoal - (pro[today] ?? 0))}g left of {s.proteinGoal}g
            </div>
          </div>
        </Card>
      </div>
      <Card>
        <div className="font-semibold mb-3">Quick add (adds to today)</div>
        <div className="flex flex-wrap gap-2">
          <Input type="number" value={c} onChange={(e) => setC(e.target.value)} placeholder="Calories" className="!w-32" />
          <Input type="number" value={p} onChange={(e) => setP(e.target.value)} placeholder="Protein (g)" className="!w-32" onKeyDown={(e) => e.key === 'Enter' && void add()} />
          <Button variant="primary" icon={<Plus size={15} />} onClick={() => void add()}>
            Add
          </Button>
          <Button
            variant="ghost"
            onClick={async () => {
              await setMetric('calories', 0);
              await setMetric('protein', 0);
            }}
          >
            Reset today
          </Button>
        </div>
      </Card>
      <Card>
        <Section title="Last 14 days">
          <div className="h-56">
            <ResponsiveContainer>
              <BarChart data={data}>
                <XAxis dataKey="day" tick={axis} axisLine={false} tickLine={false} />
                <YAxis tick={axis} axisLine={false} tickLine={false} width={40} />
                <Tooltip contentStyle={tip} cursor={{ fill: 'var(--surface-2)' }} />
                <ReferenceLine y={s.calorieGoal} stroke="#f97316" strokeDasharray="4 4" />
                <Bar dataKey="calories" fill="#f97316" radius={[6, 6, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </Section>
      </Card>
    </div>
  );
}

const BREATHS = {
  box: { label: 'Box breathing', phases: [['Inhale', 4], ['Hold', 4], ['Exhale', 4], ['Hold', 4]] as [string, number][] },
  relax: { label: '4-7-8 relax', phases: [['Inhale', 4], ['Hold', 7], ['Exhale', 8]] as [string, number][] },
  coherent: { label: 'Coherent', phases: [['Inhale', 5], ['Exhale', 5]] as [string, number][] },
};

function MindTab() {
  const meds = useCol('meditations');
  const [mode, setMode] = useState<'meditate' | keyof typeof BREATHS>('meditate');
  const [minutes, setMinutes] = useState(10);
  const [running, setRunning] = useState(false);
  const [elapsed, setElapsed] = useState(0);
  useEffect(() => {
    if (!running) return;
    const t = setInterval(() => setElapsed((e) => e + 1), 1000);
    return () => clearInterval(t);
  }, [running]);
  const total = minutes * 60;
  useEffect(() => {
    if (running && elapsed >= total) void finish();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [elapsed]);
  const finish = async () => {
    setRunning(false);
    const m = Math.max(1, Math.round(elapsed / 60));
    if (elapsed >= 60) {
      await upsert('meditations', { date: todayStr(), minutes: m, type: mode });
      await award(m * 2, mode === 'meditate' ? 'Meditation' : 'Breathwork', 'wisdom');
      sfx.chime();
      toast(`${m} minutes of calm 🧘`, undefined, 'success');
    }
    setElapsed(0);
  };
  // breath phase
  let phase = '';
  let phaseProgress = 0;
  let scale = 1;
  if (mode !== 'meditate') {
    const ph = BREATHS[mode].phases;
    const cycle = sum(ph.map((p) => p[1]));
    let t = elapsed % cycle;
    for (const [name, len] of ph) {
      if (t < len) {
        phase = name;
        phaseProgress = t / len;
        break;
      }
      t -= len;
    }
    scale = phase === 'Inhale' ? 0.6 + 0.4 * phaseProgress : phase === 'Exhale' ? 1 - 0.4 * phaseProgress : phase === 'Hold' && ph.findIndex((p) => p[0] === 'Hold') === 1 ? 1 : 0.6;
  }
  const streakDays = new Set(meds.map((m) => m.date));
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    if (streakDays.has(dstr(addDays(new Date(), -i)))) streak++;
    else if (i > 0) break;
  }
  return (
    <div className="grid lg:grid-cols-[1fr_300px] gap-5">
      <Card className="flex flex-col items-center !py-10">
        <Tabs
          size="sm"
          value={mode}
          onChange={(m) => {
            if (!running) setMode(m);
          }}
          tabs={[{ key: 'meditate' as const, label: 'Meditate' }, ...Object.entries(BREATHS).map(([k, v]) => ({ key: k as keyof typeof BREATHS, label: v.label }))]}
        />
        <div className="relative w-64 h-64 my-8 flex items-center justify-center">
          <motion.div className="absolute inset-0 rounded-full grad-bg opacity-20 blur-2xl" animate={{ scale: running ? (mode === 'meditate' ? [0.8, 1, 0.8] : scale) : 0.8 }} transition={mode === 'meditate' ? { duration: 8, repeat: Infinity } : { duration: 1, ease: 'linear' }} />
          <motion.div className="absolute inset-6 rounded-full border-2 border-accent/40 bg-accent/10" animate={{ scale: running ? (mode === 'meditate' ? [0.85, 1, 0.85] : scale) : 0.85 }} transition={mode === 'meditate' ? { duration: 8, repeat: Infinity } : { duration: 1, ease: 'linear' }} />
          <div className="relative text-center">
            {running && mode !== 'meditate' && <div className="text-2xl font-bold mb-1">{phase}</div>}
            <div className="text-4xl font-black tabular-nums">{fmtClock(Math.max(0, total - elapsed) * 1000)}</div>
            {!running && <div className="text-xs text-muted mt-1">{mode === 'meditate' ? 'Sit, breathe, notice' : BREATHS[mode].phases.map((p) => p[1]).join('-')}</div>}
          </div>
        </div>
        {!running && (
          <div className="flex gap-2 mb-4">
            {[3, 5, 10, 15, 20, 30].map((m) => (
              <button key={m} onClick={() => setMinutes(m)} className={cn('px-3 py-1.5 rounded-xl text-sm', minutes === m ? 'grad-bg text-white' : 'bg-surface-2 text-muted')}>
                {m}m
              </button>
            ))}
          </div>
        )}
        {running ? (
          <Button size="lg" onClick={() => void finish()} icon={<Square size={16} />}>
            End session
          </Button>
        ) : (
          <Button size="lg" variant="primary" onClick={() => setRunning(true)} icon={mode === 'meditate' ? <Play size={16} /> : <Wind size={16} />}>
            Begin
          </Button>
        )}
      </Card>
      <div className="space-y-3">
        <Stat label="Mindful streak" value={`${streak}🔥`} sub="days" />
        <Stat label="Total" value={`${sum(meds.map((m) => m.minutes))}m`} sub={`${meds.length} sessions`} />
        <Card className="!p-3">
          <div className="text-xs font-semibold text-muted px-1 mb-1">Recent</div>
          {[...meds]
            .sort((a, b) => b.createdAt - a.createdAt)
            .slice(0, 8)
            .map((m) => (
              <div key={m.id} className="flex justify-between text-sm px-1 py-1">
                <span>{m.type === 'meditate' ? '🧘 Meditation' : `🌬️ ${BREATHS[m.type as keyof typeof BREATHS]?.label ?? m.type}`}</span>
                <span className="text-muted">
                  {m.minutes}m · {format(pd(m.date), 'MMM d')}
                </span>
              </div>
            ))}
        </Card>
      </div>
    </div>
  );
}
