import { useEffect, useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { addDays, differenceInSeconds, format } from 'date-fns';
import { Flame, Plus, Trash2, Archive, Play, Pause, SkipForward, Check, RotateCcw, Link2 } from 'lucide-react';
import { useCol, upsert, patch } from '../lib/store';
import { logMap, currentStreak, bestStreak, completionRate, isScheduled, isDoneOn, lastSlip, HABIT_ICONS, HABIT_COLORS, HABIT_TEMPLATES } from '../lib/habits';
import { removeWithUndo, toggleHabit } from '../lib/actions';
import { award } from '../lib/xp';
import { confetti } from '../lib/confetti';
import { sfx } from '../lib/audio';
import { STATS } from '../lib/xp';
import { toast } from '../lib/bus';
import { cn, dstr, todayStr, uid, fmtClock, sum } from '../lib/utils';
import { Card, PageHeader, Tabs, Button, Modal, Input, Field, Select, Empty, ColorPicker, EmojiPicker, Heatmap, ProgressRing, Section, Chip } from '../components/ui';
import { HabitRow } from '../components/HabitRow';
import type { Habit, HabitLog, Routine, StatKey } from '../lib/types';

type Tab = 'today' | 'all' | 'identity' | 'quit' | 'routines';
const DAY_LETTERS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];

export default function Habits() {
  const habits = useCol('habits').sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const logs = useCol('habitLogs');
  const [tab, setTab] = useState<Tab>('today');
  const [editing, setEditing] = useState<Partial<Habit> | null>(null);
  const [detail, setDetail] = useState<Habit | null>(null);
  const build = habits.filter((h) => h.kind === 'build' && !h.archived);
  const quits = habits.filter((h) => h.kind === 'quit' && !h.archived);
  const today = todayStr();
  const scheduledToday = build.filter((h) => h.frequency === 'weekly' || isScheduled(h, new Date()));
  const doneToday = scheduledToday.filter((h) => isDoneOn(h, logMap(h.id, logs), today));
  const overallHeat = useMemo(() => {
    const m: Record<string, number> = {};
    for (let i = 0; i < 26 * 7; i++) {
      const d = addDays(new Date(), -i);
      const ds = dstr(d);
      const sched = build.filter((h) => h.frequency !== 'weekly' && isScheduled(h, d) && dstr(new Date(h.createdAt)) <= ds);
      if (!sched.length) continue;
      m[ds] = sched.filter((h) => isDoneOn(h, logMap(h.id, logs), ds)).length / sched.length;
    }
    return m;
  }, [build, logs]);
  const pct = doneToday.length / Math.max(1, scheduledToday.length);
  const groups: { key: Habit['timeOfDay']; label: string }[] = [
    { key: 'morning', label: '🌅 Morning' },
    { key: 'afternoon', label: '☀️ Afternoon' },
    { key: 'evening', label: '🌙 Evening' },
    { key: 'anytime', label: '✨ Anytime' },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<Flame size={20} />}
        title="Habits"
        subtitle="Every action is a vote for the person you want to become."
        actions={
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing({ kind: tab === 'quit' ? 'quit' : 'build', frequency: 'daily', icon: '🎯', color: HABIT_COLORS[habits.length % HABIT_COLORS.length], timeOfDay: 'anytime', stat: 'discipline' })}>
            New habit
          </Button>
        }
      />
      <div className="grid md:grid-cols-[auto_1fr] gap-4">
        <Card className="flex items-center gap-4">
          <ProgressRing value={pct} size={86} stroke={9}>
            <div className="text-xl font-black">{Math.round(pct * 100)}%</div>
          </ProgressRing>
          <div>
            <div className="text-xs text-muted uppercase tracking-widest">Today</div>
            <div className="text-2xl font-bold">
              {doneToday.length}/{scheduledToday.length}
            </div>
            <div className="text-xs text-muted">{pct >= 1 ? 'Perfect day! 🏆' : pct >= 0.5 ? 'Keep the momentum' : 'Start with the easiest one'}</div>
          </div>
        </Card>
        <Card>
          <div className="text-xs text-muted uppercase tracking-widest mb-2">Consistency (all habits)</div>
          <Heatmap values={overallHeat} weeks={26} cell={11} />
        </Card>
      </div>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'today', label: 'Today' },
          { key: 'all', label: 'All habits' },
          { key: 'identity', label: 'Identity' },
          { key: 'quit', label: 'Quit' },
          { key: 'routines', label: 'Routines' },
        ]}
      />

      {tab === 'today' &&
        (scheduledToday.length ? (
          <div className="space-y-5">
            {groups.map((g) => {
              const hs = scheduledToday.filter((h) => (h.timeOfDay ?? 'anytime') === g.key);
              if (!hs.length) return null;
              return (
                <Section key={g.key} title={g.label}>
                  <div className="grid sm:grid-cols-2 gap-2">
                    {hs.map((h) => (
                      <HabitRow key={h.id} habit={h} logs={logMap(h.id, logs)} onOpen={() => setDetail(h)} />
                    ))}
                  </div>
                </Section>
              );
            })}
          </div>
        ) : (
          <Templates onPick={(t) => setEditing({ kind: 'build', frequency: 'daily', timeOfDay: 'anytime', ...t })} />
        ))}

      {tab === 'all' && (
        <div className="grid sm:grid-cols-2 xl:grid-cols-3 gap-3">
          {build.map((h) => {
            const m = logMap(h.id, logs);
            return (
              <Card key={h.id} hover onClick={() => setDetail(h)} className="!p-4">
                <div className="flex items-center gap-3">
                  <div className="w-11 h-11 rounded-xl flex items-center justify-center text-2xl" style={{ background: `color-mix(in srgb, ${h.color} 20%, transparent)` }}>
                    {h.icon}
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="font-semibold truncate">{h.name}</div>
                    <div className="text-[11px] text-muted">{freqLabel(h)}</div>
                  </div>
                  <div className="text-right">
                    <div className="font-black text-lg" style={{ color: h.color }}>
                      🔥{currentStreak(h, m)}
                    </div>
                    <div className="text-[10px] text-muted">best {bestStreak(h, m)}</div>
                  </div>
                </div>
                <div className="flex gap-1 mt-3">
                  {Array.from({ length: 14 }, (_, i) => {
                    const d = addDays(new Date(), i - 13);
                    const ds = dstr(d);
                    const done = isDoneOn(h, m, ds);
                    return <div key={ds} title={ds} className={cn('flex-1 h-6 rounded-md', !isScheduled(h, d) && 'opacity-30')} style={{ background: done ? h.color : 'var(--surface-3)' }} />;
                  })}
                </div>
                <div className="text-xs text-muted mt-2">{Math.round(completionRate(h, m, 30) * 100)}% last 30 days</div>
              </Card>
            );
          })}
          {!build.length && <Templates onPick={(t) => setEditing({ kind: 'build', frequency: 'daily', timeOfDay: 'anytime', ...t })} />}
        </div>
      )}

      {tab === 'identity' && <IdentityTab habits={build} logs={logs} />}
      {tab === 'quit' && <QuitTab habits={quits} logs={logs} onNew={() => setEditing({ kind: 'quit', frequency: 'daily', icon: '🚭', color: '#f43f5e', startDate: todayStr() })} onOpen={setEditing} />}
      {tab === 'routines' && <RoutinesTab />}

      <HabitEditor habit={editing} onClose={() => setEditing(null)} habits={habits} />
      <HabitDetail habit={detail} logs={logs} onClose={() => setDetail(null)} onEdit={(h) => { setDetail(null); setEditing(h); }} />
    </div>
  );
}

const freqLabel = (h: Habit) => (h.frequency === 'daily' ? 'Every day' : h.frequency === 'weekly' ? `${h.timesPerWeek ?? 3}× per week` : (h.days ?? []).map((d) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][d]).join(', '));

function Templates({ onPick }: { onPick: (t: Partial<Habit>) => void }) {
  return (
    <Card className="col-span-full">
      <Empty icon="🌱" title="Build your first habit" body="Start tiny. A habit you do every day beats a perfect habit you skip. Pick one:" />
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2">
        {HABIT_TEMPLATES.map((t) => (
          <button key={t.name} onClick={() => onPick(t)} className="flex items-center gap-2 p-3 rounded-2xl border border-line bg-surface-2 hover:border-accent text-left text-sm">
            <span className="text-xl">{t.icon}</span>
            {t.name}
          </button>
        ))}
      </div>
    </Card>
  );
}

function IdentityTab({ habits, logs }: { habits: Habit[]; logs: HabitLog[] }) {
  const groups: Record<string, Habit[]> = {};
  for (const h of habits) (groups[h.identity || 'Unassigned'] ??= []).push(h);
  return (
    <div className="space-y-4">
      <p className="text-sm text-muted max-w-2xl">Identity-based habits: the goal is not to read a book, it&apos;s to become a reader. Each completion is a vote for who you are becoming.</p>
      {Object.entries(groups).map(([id, hs]) => {
        const votes = sum(hs.map((h) => Object.values(logMap(h.id, logs)).filter((v) => v >= (h.target ?? 1)).length));
        return (
          <Card key={id}>
            <div className="flex items-center justify-between">
              <div className="text-lg font-bold">{id === 'Unassigned' ? id : `“${id}”`}</div>
              <div className="text-right">
                <div className="text-2xl font-black grad-text">{votes}</div>
                <div className="text-[10px] text-muted uppercase tracking-widest">votes cast</div>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 mt-3">
              {hs.map((h) => (
                <Chip key={h.id} color={h.color}>
                  {h.icon} {h.name}
                  {h.stackAfter && (
                    <span className="opacity-70">
                      {' '}
                      · <Link2 size={10} className="inline" /> after {h.stackAfter}
                    </span>
                  )}
                </Chip>
              ))}
            </div>
          </Card>
        );
      })}
    </div>
  );
}

function QuitTab({ habits, logs, onNew, onOpen }: { habits: Habit[]; logs: HabitLog[]; onNew: () => void; onOpen: (h: Habit) => void }) {
  const [, force] = useState(0);
  useEffect(() => {
    const i = setInterval(() => force((x) => x + 1), 1000);
    return () => clearInterval(i);
  }, []);
  if (!habits.length)
    return (
      <Card>
        <Empty icon="🚭" title="Break a bad habit" body="Track how long you've been free from smoking, alcohol, sugar, social media, anything." action={<Button variant="primary" onClick={onNew}>Start a quit counter</Button>} />
      </Card>
    );
  return (
    <div className="grid sm:grid-cols-2 gap-4">
      {habits.map((h) => {
        const m = logMap(h.id, logs);
        const since = lastSlip(h, m);
        const secs = Math.max(0, differenceInSeconds(new Date(), since));
        const days = Math.floor(secs / 86400);
        const milestones = [1, 3, 7, 14, 30, 60, 90, 180, 365];
        const next = milestones.find((x) => x > days) ?? days + 100;
        const prev = [...milestones].reverse().find((x) => x <= days) ?? 0;
        return (
          <Card key={h.id} className="relative overflow-hidden">
            <div className="flex items-center gap-3">
              <span className="text-3xl">{h.icon}</span>
              <div className="flex-1">
                <div className="font-semibold">{h.name}</div>
                <div className="text-xs text-muted">free since {format(since, 'MMM d, yyyy')}</div>
              </div>
              <Button size="sm" variant="ghost" onClick={() => onOpen(h)}>
                Edit
              </Button>
            </div>
            <div className="flex items-end gap-2 mt-4">
              <span className="text-5xl font-black text-streak tabular-nums">{days}</span>
              <span className="text-muted mb-1.5">days</span>
              <span className="ml-auto font-mono text-sm text-muted tabular-nums mb-1.5">{String(Math.floor((secs % 86400) / 3600)).padStart(2, '0')}:{String(Math.floor((secs % 3600) / 60)).padStart(2, '0')}:{String(secs % 60).padStart(2, '0')}</span>
            </div>
            <div className="mt-3">
              <div className="flex justify-between text-[11px] text-muted mb-1">
                <span>{prev}d</span>
                <span>next milestone: {next}d</span>
              </div>
              <div className="h-2 rounded-full bg-surface-3 overflow-hidden">
                <div className="h-full grad-bg" style={{ width: `${((days - prev) / (next - prev)) * 100}%` }} />
              </div>
            </div>
            <Button
              size="sm"
              variant="danger"
              className="mt-4"
              icon={<RotateCcw size={13} />}
              onClick={async () => {
                if (!confirm('Log a slip? Your counter resets, but your history stays. Progress is not lost.')) return;
                await upsert('habitLogs', { id: `${h.id}_${todayStr()}`, habitId: h.id, date: todayStr(), value: 1 });
                toast('Slip logged', "Don't quit quitting. Start again right now. 💪");
              }}
            >
              I slipped
            </Button>
          </Card>
        );
      })}
      <button onClick={onNew} className="card !border-dashed flex items-center justify-center gap-2 text-muted hover:text-fg min-h-[180px]">
        <Plus size={18} /> Add quit counter
      </button>
    </div>
  );
}

function RoutinesTab() {
  const routines = useCol('routines');
  const [editing, setEditing] = useState<Partial<Routine> | null>(null);
  const [running, setRunning] = useState<Routine | null>(null);
  return (
    <div className="space-y-4">
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {routines.map((r) => {
          const total = sum(r.steps.map((s) => s.minutes));
          const doneToday = r.runs?.includes(todayStr());
          return (
            <Card key={r.id} className="!p-4">
              <div className="flex items-center gap-3">
                <span className="text-3xl">{r.icon}</span>
                <div className="flex-1">
                  <div className="font-semibold">{r.name}</div>
                  <div className="text-xs text-muted">
                    {r.steps.length} steps · {total} min {doneToday && '· ✅ done today'}
                  </div>
                </div>
              </div>
              <ol className="mt-3 space-y-1 text-sm text-muted">
                {r.steps.slice(0, 5).map((s, i) => (
                  <li key={s.id}>
                    {i + 1}. {s.title} <span className="text-faint">({s.minutes}m)</span>
                  </li>
                ))}
              </ol>
              <div className="flex gap-2 mt-3">
                <Button size="sm" variant="primary" icon={<Play size={13} />} onClick={() => setRunning(r)} disabled={!r.steps.length}>
                  Start
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setEditing(r)}>
                  Edit
                </Button>
              </div>
            </Card>
          );
        })}
        <button
          onClick={() => setEditing({ name: '', icon: '🌅', timeOfDay: 'morning', steps: [] })}
          className="card !border-dashed flex flex-col items-center justify-center gap-2 text-muted hover:text-fg min-h-[180px]"
        >
          <Plus size={20} /> New routine
          <span className="text-xs">Morning, evening, workout, shutdown…</span>
        </button>
      </div>
      <RoutineEditor routine={editing} onClose={() => setEditing(null)} />
      <RoutineRunner routine={running} onClose={() => setRunning(null)} />
    </div>
  );
}

function RoutineEditor({ routine, onClose }: { routine: Partial<Routine> | null; onClose: () => void }) {
  const [r, setR] = useState<Partial<Routine>>({});
  const [key, setKey] = useState('');
  const k = routine ? routine.id ?? 'new' : '';
  if (k !== key) {
    setKey(k);
    if (routine) setR({ ...routine, steps: [...(routine.steps ?? [])] });
  }
  const steps = r.steps ?? [];
  return (
    <Modal
      open={!!routine}
      onClose={onClose}
      title={routine?.id ? 'Edit routine' : 'New routine'}
      size="lg"
      footer={
        <>
          {routine?.id && (
            <Button
              variant="danger"
              icon={<Trash2 size={15} />}
              onClick={() => {
                void removeWithUndo('routines', routine as Routine, 'routine');
                onClose();
              }}
            />
          )}
          <div className="flex-1" />
          <Button
            variant="primary"
            onClick={async () => {
              if (!r.name?.trim()) return;
              await upsert('routines', { ...r, steps: steps.filter((s) => s.title.trim()) } as Routine);
              onClose();
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <div className="flex gap-2">
          <Input value={r.icon ?? ''} onChange={(e) => setR({ ...r, icon: e.target.value })} className="!w-16 text-center text-xl" />
          <Input autoFocus value={r.name ?? ''} onChange={(e) => setR({ ...r, name: e.target.value })} placeholder="Morning routine" className="font-semibold" />
          <Select value={r.timeOfDay} onChange={(e) => setR({ ...r, timeOfDay: e.target.value as Routine['timeOfDay'] })} className="!w-36">
            <option value="morning">Morning</option>
            <option value="evening">Evening</option>
            <option value="anytime">Anytime</option>
          </Select>
        </div>
        <div className="space-y-2">
          {steps.map((s, i) => (
            <div key={s.id} className="flex gap-2 items-center">
              <span className="text-xs text-muted w-5">{i + 1}</span>
              <Input value={s.title} onChange={(e) => setR({ ...r, steps: steps.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} placeholder="Step" />
              <Input type="number" min={1} value={s.minutes} onChange={(e) => setR({ ...r, steps: steps.map((x, j) => (j === i ? { ...x, minutes: Number(e.target.value) || 1 } : x)) })} className="!w-20" />
              <span className="text-xs text-muted">min</span>
              <button onClick={() => setR({ ...r, steps: steps.filter((_, j) => j !== i) })} className="text-muted hover:text-rose-400" aria-label="Remove step">
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          <Button size="sm" variant="soft" icon={<Plus size={13} />} onClick={() => setR({ ...r, steps: [...steps, { id: uid(), title: '', minutes: 5 }] })}>
            Add step
          </Button>
        </div>
      </div>
    </Modal>
  );
}

function RoutineRunner({ routine, onClose }: { routine: Routine | null; onClose: () => void }) {
  const [i, setI] = useState(0);
  const [left, setLeft] = useState(0);
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    if (routine) {
      setI(0);
      setLeft(routine.steps[0].minutes * 60);
      setPaused(false);
    }
  }, [routine]);
  useEffect(() => {
    if (!routine || paused) return;
    const t = setInterval(() => setLeft((l) => Math.max(0, l - 1)), 1000);
    return () => clearInterval(t);
  }, [routine, paused, i]);
  useEffect(() => {
    if (routine && left === 0 && !paused) sfx.chime();
  }, [left, routine, paused]);
  if (!routine) return null;
  const step = routine.steps[i];
  const next = async () => {
    sfx.pop();
    if (i + 1 >= routine.steps.length) {
      await patch('routines', routine.id, { runs: Array.from(new Set([...(routine.runs ?? []), todayStr()])) });
      await award(20, `Routine: ${routine.name}`, 'discipline');
      confetti(1.5);
      toast(`${routine.name} complete!`, undefined, 'success');
      onClose();
      return;
    }
    setI(i + 1);
    setLeft(routine.steps[i + 1].minutes * 60);
  };
  return (
    <Modal open onClose={onClose} title={`${routine.icon} ${routine.name}`}>
      <div className="flex gap-1 mb-6">
        {routine.steps.map((_, j) => (
          <div key={j} className={cn('flex-1 h-1.5 rounded-full', j < i ? 'grad-bg' : j === i ? 'bg-accent/50' : 'bg-surface-3')} />
        ))}
      </div>
      <AnimatePresence mode="wait">
        <motion.div key={i} initial={{ opacity: 0, x: 20 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -20 }} className="text-center py-4">
          <div className="text-xs text-muted uppercase tracking-widest">
            Step {i + 1} of {routine.steps.length}
          </div>
          <div className="text-3xl font-bold mt-2">{step.title}</div>
          <div className={cn('text-6xl font-black tabular-nums mt-6', left === 0 && 'text-emerald-400')}>{fmtClock(left * 1000)}</div>
        </motion.div>
      </AnimatePresence>
      <div className="flex justify-center gap-3 mt-4">
        <Button onClick={() => setPaused(!paused)} icon={paused ? <Play size={15} /> : <Pause size={15} />}>
          {paused ? 'Resume' : 'Pause'}
        </Button>
        <Button variant="primary" onClick={() => void next()} icon={i + 1 >= routine.steps.length ? <Check size={15} /> : <SkipForward size={15} />}>
          {i + 1 >= routine.steps.length ? 'Finish' : 'Next step'}
        </Button>
      </div>
    </Modal>
  );
}

function HabitEditor({ habit, onClose, habits }: { habit: Partial<Habit> | null; onClose: () => void; habits: Habit[] }) {
  const [h, setH] = useState<Partial<Habit>>({});
  const [key, setKey] = useState('');
  const k = habit ? habit.id ?? `new-${habit.name ?? ''}-${habit.kind}` : '';
  if (k !== key) {
    setKey(k);
    if (habit) setH(habit);
  }
  const set = (p: Partial<Habit>) => setH({ ...h, ...p });
  const quit = h.kind === 'quit';
  const save = async () => {
    if (!h.name?.trim()) return;
    await upsert('habits', { ...h, name: h.name.trim(), order: h.order ?? habits.length } as Habit);
    if (!habit?.id) {
      await award(5, 'Created a habit', 'discipline');
      toast(quit ? 'Counter started. You got this.' : 'Habit created. Start tiny!', undefined, 'success');
    }
    onClose();
  };
  return (
    <Modal
      open={!!habit}
      onClose={onClose}
      title={habit?.id ? 'Edit habit' : quit ? 'Quit a habit' : 'New habit'}
      size="lg"
      footer={
        <>
          {habit?.id && (
            <>
              <Button
                variant="danger"
                icon={<Trash2 size={15} />}
                onClick={() => {
                  void removeWithUndo('habits', habit as Habit, 'habit');
                  onClose();
                }}
              />
              <Button
                icon={<Archive size={15} />}
                onClick={async () => {
                  await patch('habits', habit.id!, { archived: !habit.archived });
                  onClose();
                }}
              >
                {habit.archived ? 'Unarchive' : 'Archive'}
              </Button>
            </>
          )}
          <div className="flex-1" />
          <Button variant="primary" onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input autoFocus value={h.name ?? ''} onChange={(e) => set({ name: e.target.value })} placeholder={quit ? 'Smoking, alcohol, doomscrolling…' : 'Read 20 pages'} className="!text-lg font-semibold" />
        <Field label="Icon">
          <EmojiPicker emojis={HABIT_ICONS} value={h.icon ?? ''} onChange={(icon) => set({ icon })} />
        </Field>
        <Field label="Color">
          <ColorPicker colors={HABIT_COLORS} value={h.color ?? HABIT_COLORS[0]} onChange={(color) => set({ color })} />
        </Field>
        {quit ? (
          <Field label="Quit date">
            <Input type="date" value={h.startDate ?? todayStr()} onChange={(e) => set({ startDate: e.target.value })} />
          </Field>
        ) : (
          <>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Field label="Frequency">
                <Select value={h.frequency} onChange={(e) => set({ frequency: e.target.value as Habit['frequency'], days: h.days ?? [1, 2, 3, 4, 5] })}>
                  <option value="daily">Daily</option>
                  <option value="days">Specific days</option>
                  <option value="weekly">X times / week</option>
                </Select>
              </Field>
              {h.frequency === 'weekly' && (
                <Field label="Times / week">
                  <Input type="number" min={1} max={7} value={h.timesPerWeek ?? 3} onChange={(e) => set({ timesPerWeek: Number(e.target.value) })} />
                </Field>
              )}
              <Field label="Daily target">
                <Input type="number" min={1} value={h.target ?? 1} onChange={(e) => set({ target: Number(e.target.value) || 1 })} />
              </Field>
              <Field label="Unit">
                <Input value={h.unit ?? ''} onChange={(e) => set({ unit: e.target.value })} placeholder="pages, glasses" />
              </Field>
              <Field label="Time of day">
                <Select value={h.timeOfDay ?? 'anytime'} onChange={(e) => set({ timeOfDay: e.target.value as Habit['timeOfDay'] })}>
                  <option value="morning">Morning</option>
                  <option value="afternoon">Afternoon</option>
                  <option value="evening">Evening</option>
                  <option value="anytime">Anytime</option>
                </Select>
              </Field>
            </div>
            {h.frequency === 'days' && (
              <div className="flex gap-1.5">
                {DAY_LETTERS.map((l, d) => {
                  const on = (h.days ?? []).includes(d);
                  return (
                    <button key={d} type="button" onClick={() => set({ days: on ? (h.days ?? []).filter((x) => x !== d) : [...(h.days ?? []), d] })} className={cn('w-10 h-10 rounded-xl font-semibold text-sm', on ? 'grad-bg text-white' : 'bg-surface-2 text-muted')}>
                      {l}
                    </button>
                  );
                })}
              </div>
            )}
            <div className="grid sm:grid-cols-2 gap-3">
              <Field label="Identity (Atomic Habits)" hint="Who does this habit make you?">
                <Input value={h.identity ?? ''} onChange={(e) => set({ identity: e.target.value })} placeholder="I am a reader" />
              </Field>
              <Field label="Habit stack: after I…" hint="Anchor it to an existing habit">
                <Input value={h.stackAfter ?? ''} onChange={(e) => set({ stackAfter: e.target.value })} placeholder="pour my morning coffee" />
              </Field>
              <Field label="2-minute version" hint="The smallest version for hard days">
                <Input value={h.twoMinute ?? ''} onChange={(e) => set({ twoMinute: e.target.value })} placeholder="Read one page" />
              </Field>
              <Field label="Reminder time">
                <Input type="time" value={h.reminder ?? ''} onChange={(e) => set({ reminder: e.target.value || undefined })} />
              </Field>
              <Field label="Levels up stat">
                <Select value={h.stat ?? 'discipline'} onChange={(e) => set({ stat: e.target.value as StatKey })}>
                  {Object.entries(STATS).map(([k, s]) => (
                    <option key={k} value={k}>
                      {s.emoji} {s.label}
                    </option>
                  ))}
                </Select>
              </Field>
            </div>
          </>
        )}
      </div>
    </Modal>
  );
}

function HabitDetail({ habit, logs, onClose, onEdit }: { habit: Habit | null; logs: HabitLog[]; onClose: () => void; onEdit: (h: Habit) => void }) {
  if (!habit) return null;
  const m = logMap(habit.id, logs);
  const heat = Object.fromEntries(Object.entries(m).map(([d, v]) => [d, Math.min(1, v / Math.max(1, habit.target ?? 1))]));
  return (
    <Modal open onClose={onClose} title={`${habit.icon} ${habit.name}`} size="lg" footer={<Button onClick={() => onEdit(habit)}>Edit habit</Button>}>
      <div className="space-y-5">
        <div className="grid grid-cols-3 gap-3 text-center">
          <div className="p-3 rounded-2xl bg-surface-2">
            <div className="text-2xl font-black" style={{ color: habit.color }}>
              🔥{currentStreak(habit, m)}
            </div>
            <div className="text-xs text-muted">current streak</div>
          </div>
          <div className="p-3 rounded-2xl bg-surface-2">
            <div className="text-2xl font-black">{bestStreak(habit, m)}</div>
            <div className="text-xs text-muted">best streak</div>
          </div>
          <div className="p-3 rounded-2xl bg-surface-2">
            <div className="text-2xl font-black">{Math.round(completionRate(habit, m, 30) * 100)}%</div>
            <div className="text-xs text-muted">30-day rate</div>
          </div>
        </div>
        {(habit.identity || habit.stackAfter || habit.twoMinute) && (
          <div className="space-y-1 text-sm">
            {habit.identity && (
              <div>
                <span className="text-muted">Identity:</span> {habit.identity}
              </div>
            )}
            {habit.stackAfter && (
              <div>
                <span className="text-muted">Stack:</span> After I {habit.stackAfter}, I will {habit.name.toLowerCase()}.
              </div>
            )}
            {habit.twoMinute && (
              <div>
                <span className="text-muted">2-minute version:</span> {habit.twoMinute}
              </div>
            )}
          </div>
        )}
        <div>
          <div className="text-xs text-muted mb-2">Tap any day to toggle it</div>
          <Heatmap values={heat} weeks={26} color={habit.color} onClick={(d) => void toggleHabit(habit, d)} />
        </div>
      </div>
    </Modal>
  );
}
