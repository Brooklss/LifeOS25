import { useState } from 'react';
import { addDays, format, startOfWeek } from 'date-fns';
import { CalendarRange, Plus, Trash2, Flag, Trophy, MessageSquare } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, ResponsiveContainer, ReferenceLine, Cell, Tooltip } from 'recharts';
import { useCol, upsert, patch, all } from '../lib/store';
import { cycleWeek, cycleScore, weekScore, scoreColor, daysLeft, cycleEnd } from '../lib/cycle';
import { award } from '../lib/xp';
import { sfx } from '../lib/audio';
import { confetti } from '../lib/confetti';
import { removeWithUndo } from '../lib/actions';
import { toast } from '../lib/bus';
import { cn, dstr, pd, uid } from '../lib/utils';
import { Card, PageHeader, Button, Modal, Input, Textarea, Field, ProgressRing, Empty, CheckCircle, Select } from '../components/ui';
import type { Cycle, Tactic } from '../lib/types';

export default function TwelveWeek() {
  const cycles = useCol('cycles').sort((a, b) => b.startDate.localeCompare(a.startDate));
  const tactics = useCol('tactics');
  const [newCycle, setNewCycle] = useState(false);
  const [selId, setSelId] = useState<string | null>(null);
  const cycle = cycles.find((c) => c.id === selId) ?? cycles.find((c) => c.status === 'active') ?? cycles[0];

  if (!cycle)
    return (
      <div>
        <PageHeader icon={<CalendarRange size={20} />} title="12 Week Year" subtitle="Your year is 12 weeks long. Execute like it." />
        <Card className="!p-8">
          <Empty
            icon="🏁"
            title="Start your first 12 Week Year"
            body="Annual goals create annual urgency: you relax until Q4. A 12-week year makes every week count. Pick 1–3 goals, plan weekly tactics, score your execution every week, and aim for 85%."
            action={
              <Button variant="primary" size="lg" onClick={() => setNewCycle(true)}>
                Start a cycle
              </Button>
            }
          />
        </Card>
        <CycleEditor open={newCycle} onClose={() => setNewCycle(false)} />
      </div>
    );

  const ct = tactics.filter((t) => t.cycleId === cycle.id);
  const week = cycleWeek(cycle);
  const current = Math.min(Math.max(week, 1), 12);
  const score = cycleScore(ct, Math.min(week, 12));
  const wScore = weekScore(ct, current);
  const chart = Array.from({ length: 12 }, (_, i) => {
    const s = weekScore(ct, i + 1);
    return { week: `W${i + 1}`, score: s == null ? 0 : Math.round(s * 100), future: i + 1 > week };
  });

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<CalendarRange size={20} />}
        title={cycle.name}
        subtitle={`${format(pd(cycle.startDate), 'MMM d')} – ${format(cycleEnd(cycle), 'MMM d, yyyy')} · ${cycle.status === 'done' ? 'Completed' : week > 12 ? 'Week 13: review & celebrate' : `${daysLeft(cycle)} days left`}`}
        actions={
          <>
            {cycles.length > 1 && (
              <Select value={cycle.id} onChange={(e) => setSelId(e.target.value)} className="!w-auto">
                {cycles.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </Select>
            )}
            <Button icon={<Plus size={16} />} onClick={() => setNewCycle(true)}>
              New cycle
            </Button>
          </>
        }
      />

      <div className="grid md:grid-cols-4 gap-4">
        <Card className="flex items-center gap-4 md:col-span-2">
          <ProgressRing value={wScore ?? 0} size={96} stroke={9} color={scoreColor(wScore)}>
            <div className="text-2xl font-black" style={{ color: scoreColor(wScore) }}>
              {wScore == null ? '–' : Math.round(wScore * 100)}
            </div>
          </ProgressRing>
          <div>
            <div className="text-xs uppercase tracking-widest text-muted">Week {current} execution</div>
            <div className="text-lg font-semibold mt-1">{wScore == null ? 'No tactics this week' : wScore >= 0.85 ? 'Elite execution 🔥' : wScore >= 0.65 ? 'Solid. Push for 85%' : 'Time to refocus'}</div>
            <div className="text-xs text-muted mt-1">85% execution almost always means you hit your goals.</div>
          </div>
        </Card>
        <Card>
          <div className="text-xs text-muted">Cycle average</div>
          <div className="text-3xl font-black mt-1" style={{ color: scoreColor(score) }}>
            {score == null ? '–' : `${Math.round(score * 100)}%`}
          </div>
        </Card>
        <Card>
          <div className="text-xs text-muted">Progress</div>
          <div className="text-3xl font-black mt-1">
            {Math.min(week, 12)}
            <span className="text-muted text-lg">/12</span>
          </div>
          <div className="flex gap-0.5 mt-2">
            {Array.from({ length: 12 }, (_, i) => (
              <div key={i} className={cn('flex-1 h-1.5 rounded-full', i < week ? 'grad-bg' : 'bg-surface-3')} />
            ))}
          </div>
        </Card>
      </div>

      {cycle.vision && (
        <Card className="!py-3">
          <span className="text-xs uppercase tracking-widest text-muted mr-2">Vision</span>
          <span className="text-sm italic">{cycle.vision}</span>
        </Card>
      )}

      <Card>
        <div className="flex justify-between items-center mb-3">
          <div className="font-semibold">Weekly scorecard</div>
          <div className="text-xs text-muted">dashed line = 85% target</div>
        </div>
        <div className="h-44">
          <ResponsiveContainer>
            <BarChart data={chart}>
              <XAxis dataKey="week" tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
              <YAxis domain={[0, 100]} hide />
              <Tooltip cursor={{ fill: 'var(--surface-2)' }} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12 }} />
              <ReferenceLine y={85} stroke="#10b981" strokeDasharray="4 4" />
              <Bar dataKey="score" radius={[6, 6, 0, 0]}>
                {chart.map((d, i) => (
                  <Cell key={i} fill={d.future ? 'var(--surface-3)' : scoreColor(d.score / 100)} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </Card>

      <div className="space-y-4">
        {cycle.goals.map((g, gi) => (
          <GoalTactics key={g.id} cycle={cycle} goal={g} index={gi} tactics={ct.filter((t) => t.goalId === g.id)} week={current} />
        ))}
        <Button
          variant="ghost"
          icon={<Plus size={15} />}
          onClick={() => void patch('cycles', cycle.id, { goals: [...cycle.goals, { id: uid(), title: 'New goal' }] })}
          disabled={cycle.goals.length >= 3}
        >
          Add goal (max 3)
        </Button>
      </div>

      <Checkin cycle={cycle} week={current} />

      {week >= 12 && cycle.status === 'active' && <Week13 cycle={cycle} score={score} />}

      <CycleEditor open={newCycle} onClose={() => setNewCycle(false)} />
    </div>
  );
}

function GoalTactics({ cycle, goal, index, tactics, week }: { cycle: Cycle; goal: Cycle['goals'][number]; index: number; tactics: Tactic[]; week: number }) {
  const [title, setTitle] = useState('');
  const colors = ['#8b5cf6', '#06b6d4', '#f59e0b'];
  const color = colors[index % 3];
  const toggle = async (t: Tactic, w: number) => {
    if (!t.weeks.includes(w)) {
      await patch('tactics', t.id, { weeks: [...t.weeks, w].sort((a, b) => a - b) });
      return;
    }
    const done = t.doneWeeks.includes(w);
    await patch('tactics', t.id, { doneWeeks: done ? t.doneWeeks.filter((x) => x !== w) : [...t.doneWeeks, w] });
    if (!done) {
      sfx.pop();
      await award(15, `Tactic: ${t.title}`, 'discipline');
    } else await award(-15, 'Undo tactic', 'discipline');
  };
  return (
    <Card className="!p-0 overflow-hidden">
      <div className="flex items-center gap-3 px-5 py-3 border-b border-line" style={{ background: `color-mix(in srgb, ${color} 10%, transparent)` }}>
        <Flag size={16} style={{ color }} />
        <input
          className="flex-1 bg-transparent font-semibold outline-none"
          defaultValue={goal.title}
          onBlur={(e) => void patch('cycles', cycle.id, { goals: cycle.goals.map((g) => (g.id === goal.id ? { ...g, title: e.target.value } : g)) })}
        />
        <input
          className="w-48 bg-transparent text-xs text-muted outline-none text-right hidden sm:block"
          placeholder="Lag indicator (result)"
          defaultValue={goal.lag}
          onBlur={(e) => void patch('cycles', cycle.id, { goals: cycle.goals.map((g) => (g.id === goal.id ? { ...g, lag: e.target.value } : g)) })}
        />
      </div>
      <div className="overflow-x-auto">
        <table className="w-full text-sm">
          <thead>
            <tr className="text-[10px] text-muted uppercase">
              <th className="text-left font-medium px-5 py-2 min-w-[200px]">Tactic</th>
              {Array.from({ length: 12 }, (_, i) => (
                <th key={i} className={cn('font-medium w-9 text-center', i + 1 === week && 'text-accent')}>
                  {i + 1}
                </th>
              ))}
              <th className="w-8" />
            </tr>
          </thead>
          <tbody>
            {tactics.map((t) => (
              <tr key={t.id} className="border-t border-line/60 group">
                <td className="px-5 py-2">
                  <span className="font-medium">{t.title}</span>
                </td>
                {Array.from({ length: 12 }, (_, i) => {
                  const w = i + 1;
                  const sched = t.weeks.includes(w);
                  const done = t.doneWeeks.includes(w);
                  return (
                    <td key={i} className={cn('text-center py-1.5', w === week && 'bg-accent/5')}>
                      {sched ? (
                        <div className="flex justify-center">
                          <CheckCircle size={20} checked={done} color={color} onClick={() => void toggle(t, w)} />
                        </div>
                      ) : (
                        <button
                          className="w-5 h-5 rounded-full border border-dashed border-line opacity-40 hover:opacity-100"
                          title="Schedule this week"
                          onClick={() => void toggle(t, w)}
                          aria-label={`Schedule week ${w}`}
                        />
                      )}
                    </td>
                  );
                })}
                <td>
                  <button className="opacity-0 group-hover:opacity-100 text-muted hover:text-rose-400" onClick={() => void removeWithUndo('tactics', t, 'tactic')} aria-label="Delete tactic">
                    <Trash2 size={14} />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <form
        className="flex gap-2 px-5 py-3 border-t border-line"
        onSubmit={(e) => {
          e.preventDefault();
          if (!title.trim()) return;
          void upsert('tactics', { cycleId: cycle.id, goalId: goal.id, title: title.trim(), weeks: Array.from({ length: 12 }, (_, i) => i + 1), doneWeeks: [] });
          setTitle('');
        }}
      >
        <Input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Add a weekly tactic (e.g. 'Run 3x', 'Publish 1 article')" className="!py-1.5 text-sm" />
        <Button type="submit" size="sm" icon={<Plus size={14} />}>
          Add
        </Button>
      </form>
    </Card>
  );
}

function Checkin({ cycle, week }: { cycle: Cycle; week: number }) {
  const key = String(week);
  const [text, setText] = useState<string | null>(null);
  const value = text ?? cycle.checkins?.[key] ?? '';
  return (
    <Card>
      <div className="flex items-center gap-2 font-semibold mb-1">
        <MessageSquare size={16} className="text-accent" /> Week {week} accountability check-in
      </div>
      <p className="text-xs text-muted mb-3">What did you execute? What got in the way? What will you do differently next week?</p>
      <Textarea rows={4} value={value} onChange={(e) => setText(e.target.value)} />
      {text !== null && (
        <div className="flex justify-end mt-2">
          <Button
            variant="primary"
            size="sm"
            onClick={async () => {
              await patch('cycles', cycle.id, { checkins: { ...(cycle.checkins ?? {}), [key]: text } });
              await award(20, 'Weekly accountability', 'wisdom');
              setText(null);
              toast('Check-in saved', undefined, 'success');
            }}
          >
            Save check-in
          </Button>
        </div>
      )}
    </Card>
  );
}

function Week13({ cycle, score }: { cycle: Cycle; score: number | null }) {
  const [text, setText] = useState(cycle.week13 ?? '');
  return (
    <Card className="glow">
      <div className="flex items-center gap-2 text-lg font-bold">
        <Trophy className="text-amber-400" /> Week 13: celebrate and reset
      </div>
      <p className="text-sm text-muted mt-1">Final execution score: <b style={{ color: scoreColor(score) }}>{score == null ? '–' : `${Math.round(score * 100)}%`}</b>. Reflect on what worked, celebrate your wins, then plan the next cycle.</p>
      <Textarea rows={4} className="mt-3" value={text} onChange={(e) => setText(e.target.value)} placeholder="Wins, lessons, what I'll carry into the next 12 weeks…" />
      <div className="flex justify-end mt-3">
        <Button
          variant="primary"
          onClick={async () => {
            await patch('cycles', cycle.id, { week13: text, status: 'done' });
            await award(200, `Completed ${cycle.name}`, 'discipline');
            confetti(3);
          }}
        >
          Complete cycle 🎉
        </Button>
      </div>
    </Card>
  );
}

function CycleEditor({ open, onClose }: { open: boolean; onClose: () => void }) {
  const nextMon = dstr(startOfWeek(addDays(new Date(), new Date().getDay() === 1 ? 0 : 7), { weekStartsOn: 1 }));
  const thisMon = dstr(startOfWeek(new Date(), { weekStartsOn: 1 }));
  const [name, setName] = useState('');
  const [start, setStart] = useState(thisMon);
  const [vision, setVision] = useState('');
  const [goals, setGoals] = useState(['', '', '']);
  const save = async () => {
    const gs = goals.filter((g) => g.trim()).map((g) => ({ id: uid(), title: g.trim() }));
    if (!gs.length) return;
    const cycles = await all('cycles');
    for (const c of cycles.filter((c) => c.status === 'active')) await patch('cycles', c.id, { status: 'done' });
    await upsert('cycles', { name: name || `12WY starting ${format(pd(start), 'MMM d')}`, startDate: start, vision, goals: gs, status: 'active', checkins: {} });
    await award(30, 'Started a 12 Week Year', 'discipline');
    confetti(1.5);
    onClose();
  };
  return (
    <Modal open={open} onClose={onClose} title="Start a 12 Week Year" size="lg" footer={<Button variant="primary" onClick={() => void save()}>Start cycle</Button>}>
      <div className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Field label="Name">
            <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Q1 2027 Sprint" />
          </Field>
          <Field label="Start (Monday)">
            <Select value={start} onChange={(e) => setStart(e.target.value)}>
              <option value={thisMon}>This week ({format(pd(thisMon), 'MMM d')})</option>
              <option value={nextMon}>Next week ({format(pd(nextMon), 'MMM d')})</option>
            </Select>
          </Field>
        </div>
        <Field label="Vision for these 12 weeks" hint="Connect it to your long-term vision. What will be different on week 13?">
          <Textarea rows={2} value={vision} onChange={(e) => setVision(e.target.value)} />
        </Field>
        <Field label="1–3 goals" hint="Fewer goals = more execution. Make each one specific and measurable.">
          <div className="space-y-2">
            {goals.map((g, i) => (
              <Input key={i} value={g} onChange={(e) => setGoals(goals.map((x, j) => (j === i ? e.target.value : x)))} placeholder={`Goal ${i + 1}`} />
            ))}
          </div>
        </Field>
      </div>
    </Modal>
  );
}
