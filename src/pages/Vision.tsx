import { useMemo, useState } from 'react';
import { differenceInWeeks, format } from 'date-fns';
import { Telescope, Save, Plus, X } from 'lucide-react';
import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer, Tooltip, PolarRadiusAxis } from 'recharts';
import { useCol, useOne, upsert } from '../lib/store';
import { LIFE_AREAS, useSettings } from '../lib/settings';
import { award } from '../lib/xp';
import { toast } from '../lib/bus';
import { cn, pd, todayStr } from '../lib/utils';
import { Card, PageHeader, Tabs, Button, Textarea, Input, Field, Section, Empty } from '../components/ui';

interface VisionDoc {
  id: string;
  values?: string[];
  tenYear?: string;
  threeYear?: string;
  oneYear?: string;
  ikigai?: { love?: string; good?: string; paid?: string; need?: string; statement?: string };
  odyssey?: { title: string; description: string; likability: number; confidence: number; coherence: number }[];
  mission?: string;
  focusAreas?: string[];
}

type Tab = 'wheel' | 'vision' | 'ikigai' | 'odyssey' | 'memento';

export default function Vision() {
  const [tab, setTab] = useState<Tab>('wheel');
  return (
    <div>
      <PageHeader icon={<Telescope size={20} />} title="Vision" subtitle="Know where you're going, why, and how much time you have." />
      <Tabs
        className="mb-5"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'wheel', label: 'Life Wheel' },
          { key: 'vision', label: 'Vision & Values' },
          { key: 'ikigai', label: 'Ikigai' },
          { key: 'odyssey', label: 'Odyssey Plan' },
          { key: 'memento', label: 'Memento Mori' },
        ]}
      />
      {tab === 'wheel' && <LifeWheelTab />}
      {tab === 'vision' && <VisionTab />}
      {tab === 'ikigai' && <IkigaiTab />}
      {tab === 'odyssey' && <OdysseyTab />}
      {tab === 'memento' && <MementoTab />}
    </div>
  );
}

function useVision(): [VisionDoc, (p: Partial<VisionDoc>) => Promise<void>] {
  const doc = (useOne('docs', 'vision') as VisionDoc | null | undefined) ?? { id: 'vision' };
  return [doc, async (p) => void (await upsert('docs', { ...doc, ...p, id: 'vision' } as never))];
}

function LifeWheelTab() {
  const wheels = useCol('lifeWheels').sort((a, b) => b.date.localeCompare(a.date));
  const latest = wheels[0];
  const [scores, setScores] = useState<Record<string, number>>(() => Object.fromEntries(LIFE_AREAS.map((a) => [a.key, 5])));
  const [editing, setEditing] = useState(!latest);
  const prev = wheels[1];
  const data = LIFE_AREAS.map((a) => ({ area: a.label, now: (editing ? scores : latest?.scores)?.[a.key] ?? 0, prev: prev?.scores[a.key] ?? 0 }));
  const avg = data.reduce((s, d) => s + d.now, 0) / data.length;
  const lowest = [...data].sort((a, b) => a.now - b.now)[0];

  const save = async () => {
    await upsert('lifeWheels', { date: todayStr(), scores });
    await award(20, 'Life Wheel check-in', 'wisdom');
    toast('Life Wheel saved', 'Re-rate every quarter to see how you grow.', 'success');
    setEditing(false);
  };

  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <Card className="!p-6">
        <div className="flex items-center justify-between mb-2">
          <div>
            <div className="font-semibold">Wheel of Life</div>
            <div className="text-xs text-muted">{latest && !editing ? `Rated ${format(pd(latest.date), 'MMM d, yyyy')}` : 'Rate each area 1–10'}</div>
          </div>
          <div className="text-right">
            <div className="text-3xl font-black grad-text">{avg.toFixed(1)}</div>
            <div className="text-[10px] uppercase tracking-widest text-muted">Balance</div>
          </div>
        </div>
        <div className="h-80">
          <ResponsiveContainer>
            <RadarChart data={data} outerRadius="75%">
              <PolarGrid stroke="var(--line)" />
              <PolarAngleAxis dataKey="area" tick={{ fill: 'var(--muted)', fontSize: 12 }} />
              <PolarRadiusAxis domain={[0, 10]} tick={false} axisLine={false} />
              {prev && !editing && <Radar dataKey="prev" stroke="var(--faint)" fill="var(--faint)" fillOpacity={0.1} strokeDasharray="4 4" />}
              <Radar dataKey="now" stroke="var(--accent)" fill="var(--accent)" fillOpacity={0.35} strokeWidth={2} />
              <Tooltip contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12 }} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
        {!editing && lowest && (
          <p className="text-sm text-muted text-center">
            Your biggest lever right now: <b className="text-fg">{lowest.area}</b> ({lowest.now}/10). Small improvements here lift everything.
          </p>
        )}
      </Card>
      <Card className="!p-6">
        {editing ? (
          <div className="space-y-4">
            {LIFE_AREAS.map((a) => (
              <div key={a.key}>
                <div className="flex justify-between text-sm mb-1">
                  <span>
                    {a.emoji} {a.label}
                  </span>
                  <span className="font-bold tabular-nums" style={{ color: a.color }}>
                    {scores[a.key]}
                  </span>
                </div>
                <input type="range" min={1} max={10} value={scores[a.key]} onChange={(e) => setScores({ ...scores, [a.key]: Number(e.target.value) })} className="w-full" style={{ accentColor: a.color }} />
              </div>
            ))}
            <Button variant="primary" className="w-full" onClick={() => void save()}>
              Save rating
            </Button>
          </div>
        ) : (
          <div className="space-y-4">
            <div className="flex justify-between items-center">
              <div className="font-semibold">History</div>
              <Button
                variant="primary"
                size="sm"
                onClick={() => {
                  setScores({ ...latest!.scores });
                  setEditing(true);
                }}
              >
                Re-rate now
              </Button>
            </div>
            {wheels.map((w) => (
              <div key={w.id} className="flex items-center gap-3">
                <span className="text-xs text-muted w-24">{format(pd(w.date), 'MMM d, yyyy')}</span>
                <div className="flex-1 flex gap-1">
                  {LIFE_AREAS.map((a) => (
                    <div key={a.key} title={`${a.label}: ${w.scores[a.key]}`} className="flex-1 h-6 rounded" style={{ background: a.color, opacity: 0.15 + (w.scores[a.key] ?? 0) / 12 }} />
                  ))}
                </div>
                <span className="text-sm font-bold w-8 text-right">{(Object.values(w.scores).reduce((s, n) => s + n, 0) / LIFE_AREAS.length).toFixed(1)}</span>
              </div>
            ))}
          </div>
        )}
      </Card>
    </div>
  );
}

function VisionTab() {
  const [v, save] = useVision();
  const [s, update] = useSettings();
  const year = String(new Date().getFullYear());
  const [draft, setDraft] = useState<Partial<VisionDoc>>({});
  const [theme, setTheme] = useState<string | null>(null);
  const [newValue, setNewValue] = useState('');
  const val = <K extends keyof VisionDoc>(k: K) => (draft[k] ?? v[k]) as VisionDoc[K];
  const values = val('values') ?? [];
  const dirty = Object.keys(draft).length > 0 || theme !== null;

  return (
    <div className="space-y-6">
      <div className="grid md:grid-cols-2 gap-6">
        <Card className="!p-6 relative overflow-hidden">
          <div className="text-[11px] uppercase tracking-widest text-muted font-semibold">Yearly theme · {year}</div>
          <p className="text-xs text-muted mt-1">A theme instead of resolutions: a direction, not a pass/fail target.</p>
          <Input value={theme ?? s.yearTheme?.[year] ?? ''} onChange={(e) => setTheme(e.target.value)} placeholder="e.g. Year of Health" className="mt-3 !text-2xl !font-black !py-3" />
        </Card>
        <Card className="!p-6">
          <div className="text-[11px] uppercase tracking-widest text-muted font-semibold">Core values</div>
          <div className="flex flex-wrap gap-2 mt-3">
            {values.map((x) => (
              <span key={x} className="flex items-center gap-1 px-3 py-1.5 rounded-xl bg-accent/15 text-accent text-sm font-semibold">
                {x}
                <button onClick={() => setDraft({ ...draft, values: values.filter((y) => y !== x) })} aria-label={`Remove ${x}`}>
                  <X size={13} />
                </button>
              </span>
            ))}
          </div>
          <form
            className="flex gap-2 mt-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (newValue.trim()) setDraft({ ...draft, values: [...values, newValue.trim()] });
              setNewValue('');
            }}
          >
            <Input value={newValue} onChange={(e) => setNewValue(e.target.value)} placeholder="Add a value (Integrity, Growth, Freedom…)" />
            <Button type="submit" icon={<Plus size={15} />} />
          </form>
        </Card>
      </div>
      <Card className="!p-6">
        <Field label="Personal mission statement">
          <Textarea value={val('mission') ?? ''} onChange={(e) => setDraft({ ...draft, mission: e.target.value })} placeholder="I exist to…" rows={2} />
        </Field>
      </Card>
      <div className="grid md:grid-cols-3 gap-4">
        {(
          [
            ['tenYear', '10-year vision', 'Dream big. What does your ideal life look like?'],
            ['threeYear', '3-year vision', 'What has to be true in 3 years to be on track?'],
            ['oneYear', '1-year vision', 'What does a great year look like, concretely?'],
          ] as const
        ).map(([k, label, ph]) => (
          <Card key={k}>
            <Field label={label}>
              <Textarea value={(val(k) as string) ?? ''} onChange={(e) => setDraft({ ...draft, [k]: e.target.value })} placeholder={ph} rows={8} />
            </Field>
          </Card>
        ))}
      </div>
      {dirty && (
        <div className="sticky bottom-20 lg:bottom-6 flex justify-end">
          <Button
            variant="primary"
            size="lg"
            icon={<Save size={16} />}
            onClick={async () => {
              await save(draft);
              if (theme !== null) await update({ yearTheme: { ...s.yearTheme, [year]: theme } });
              setDraft({});
              setTheme(null);
              toast('Vision saved', undefined, 'success');
            }}
          >
            Save vision
          </Button>
        </div>
      )}
    </div>
  );
}

function IkigaiTab() {
  const [v, save] = useVision();
  const [d, setD] = useState<VisionDoc['ikigai'] | null>(null);
  const k = d ?? v.ikigai ?? {};
  const circles = [
    { key: 'love', label: 'What you love', color: '#f43f5e', x: 35, y: 30 },
    { key: 'good', label: "What you're good at", color: '#3b82f6', x: 65, y: 30 },
    { key: 'paid', label: 'What you can be paid for', color: '#10b981', x: 65, y: 62 },
    { key: 'need', label: 'What the world needs', color: '#f59e0b', x: 35, y: 62 },
  ] as const;
  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <Card className="!p-6 flex items-center justify-center">
        <svg viewBox="0 0 100 92" className="w-full max-w-md">
          {circles.map((c) => (
            <g key={c.key}>
              <circle cx={c.x} cy={c.y} r={24} fill={c.color} fillOpacity={0.18} stroke={c.color} strokeOpacity={0.6} strokeWidth={0.4} />
              <text x={c.x + (c.x < 50 ? -10 : 10)} y={c.y + (c.y < 46 ? -12 : 14)} textAnchor="middle" fontSize={3.2} fill={c.color} fontWeight={700}>
                {c.label}
              </text>
            </g>
          ))}
          <text x={50} y={47} textAnchor="middle" fontSize={5} fontWeight={900} fill="var(--fg)">
            IKIGAI
          </text>
          <text x={50} y={53} textAnchor="middle" fontSize={2.6} fill="var(--muted)">
            {(k.statement ?? '').slice(0, 40)}
          </text>
        </svg>
      </Card>
      <Card className="!p-6 space-y-3">
        {circles.map((c) => (
          <Field key={c.key} label={c.label}>
            <Textarea rows={2} value={k[c.key] ?? ''} onChange={(e) => setD({ ...k, [c.key]: e.target.value })} />
          </Field>
        ))}
        <Field label="My ikigai, in one sentence">
          <Input value={k.statement ?? ''} onChange={(e) => setD({ ...k, statement: e.target.value })} />
        </Field>
        <Button
          variant="primary"
          className="w-full"
          disabled={!d}
          onClick={async () => {
            await save({ ikigai: k });
            setD(null);
            toast('Ikigai saved', undefined, 'success');
          }}
        >
          Save
        </Button>
      </Card>
    </div>
  );
}

function OdysseyTab() {
  const [v, save] = useVision();
  const base = v.odyssey ?? [
    { title: 'Life 1: Current path', description: '', likability: 5, confidence: 5, coherence: 5 },
    { title: 'Life 2: If plan A vanished', description: '', likability: 5, confidence: 5, coherence: 5 },
    { title: 'Life 3: If money & opinions did not matter', description: '', likability: 5, confidence: 5, coherence: 5 },
  ];
  const [d, setD] = useState<typeof base | null>(null);
  const plans = d ?? base;
  const set = (i: number, p: Partial<(typeof base)[number]>) => setD(plans.map((x, j) => (j === i ? { ...x, ...p } : x)));
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted max-w-3xl">Design three different 5-year lives. There is no single right path, only possibilities worth prototyping. (From <i>Designing Your Life</i>.)</p>
      <div className="grid lg:grid-cols-3 gap-4">
        {plans.map((p, i) => (
          <Card key={i} className="space-y-3">
            <Input value={p.title} onChange={(e) => set(i, { title: e.target.value })} className="font-semibold" />
            <Textarea rows={7} value={p.description} onChange={(e) => set(i, { description: e.target.value })} placeholder="Where do you live? What do you do? Who are you with? What does a day look like?" />
            {(['likability', 'confidence', 'coherence'] as const).map((k) => (
              <div key={k}>
                <div className="flex justify-between text-xs text-muted capitalize">
                  <span>{k}</span>
                  <span className="font-bold text-fg">{p[k]}/10</span>
                </div>
                <input type="range" min={0} max={10} value={p[k]} onChange={(e) => set(i, { [k]: Number(e.target.value) })} className="w-full" />
              </div>
            ))}
          </Card>
        ))}
      </div>
      {d && (
        <div className="flex justify-end">
          <Button
            variant="primary"
            onClick={async () => {
              await save({ odyssey: plans });
              setD(null);
              toast('Odyssey plans saved', undefined, 'success');
            }}
          >
            Save plans
          </Button>
        </div>
      )}
    </div>
  );
}

function MementoTab() {
  const [s, update] = useSettings();
  const total = s.lifeExpectancy * 52;
  const lived = s.birthday ? Math.max(0, differenceInWeeks(new Date(), pd(s.birthday))) : 0;
  const rows = useMemo(() => Array.from({ length: s.lifeExpectancy }, (_, y) => y), [s.lifeExpectancy]);
  return (
    <div className="space-y-4">
      <Card className="flex flex-wrap items-end gap-4">
        <Field label="Birthday">
          <Input type="date" value={s.birthday} onChange={(e) => void update({ birthday: e.target.value })} />
        </Field>
        <Field label="Life expectancy">
          <Input type="number" min={40} max={120} value={s.lifeExpectancy} onChange={(e) => void update({ lifeExpectancy: Number(e.target.value) || 80 })} className="!w-28" />
        </Field>
        {s.birthday && (
          <div className="flex gap-6 ml-auto">
            <div>
              <div className="text-2xl font-black tabular-nums">{lived.toLocaleString()}</div>
              <div className="text-xs text-muted">weeks lived</div>
            </div>
            <div>
              <div className="text-2xl font-black grad-text tabular-nums">{Math.max(0, total - lived).toLocaleString()}</div>
              <div className="text-xs text-muted">weeks left</div>
            </div>
            <div>
              <div className="text-2xl font-black tabular-nums">{((lived / total) * 100).toFixed(1)}%</div>
              <div className="text-xs text-muted">of life</div>
            </div>
          </div>
        )}
      </Card>
      {s.birthday ? (
        <Card className="overflow-x-auto">
          <Section title="Your life in weeks">
            <div className="space-y-[2px] w-max">
              {rows.map((y) => (
                <div key={y} className="flex items-center gap-[2px]">
                  <span className="w-6 text-[8px] text-faint text-right mr-1">{y % 5 === 0 ? y : ''}</span>
                  {Array.from({ length: 52 }, (_, w) => {
                    const idx = y * 52 + w;
                    return <div key={w} className={cn('w-[7px] h-[7px] rounded-[1.5px]', idx < lived ? 'grad-bg' : idx === lived ? 'bg-emerald-400 animate-pulse' : 'bg-surface-3')} />;
                  })}
                </div>
              ))}
            </div>
          </Section>
          <p className="text-sm text-muted mt-4 italic">“It is not that we have a short time to live, but that we waste a lot of it.” — Seneca</p>
        </Card>
      ) : (
        <Card>
          <Empty icon="⏳" title="Add your birthday" body="See your entire life as a grid of weeks. A powerful reminder to spend them well." />
        </Card>
      )}
    </div>
  );
}
