import { useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { addDays, format } from 'date-fns';
import { Sunrise, Moon, Plus, Wand2, ChevronRight, Timer, Flame, ListChecks, Droplet, CalendarRange, Check, ArrowRight, Sparkles } from 'lucide-react';
import { useCol, upsert, patch, useOne } from '../lib/store';
import { useSettings } from '../lib/settings';
import { useXp, useNow } from '../lib/hooks';
import { logMap, isScheduled, isDoneOn } from '../lib/habits';
import { buildDays } from '../lib/metrics';
import { cycleWeek, weekScore, scoreColor, daysLeft } from '../lib/cycle';
import { autoSchedule, evDate } from '../lib/schedule';
import { award } from '../lib/xp';
import { emit, toast } from '../lib/bus';
import { confetti } from '../lib/confetti';
import { sfx } from '../lib/audio';
import { dailyQuote, dstr, fmtMin, greeting, todayStr, cn } from '../lib/utils';
import { Card, Button, ProgressRing, Modal, Input, Textarea, Empty, Section, AnimatedNumber, CheckCircle } from '../components/ui';
import { TaskItem } from '../components/TaskItem';
import { TaskEditor } from '../components/TaskEditor';
import { HabitRow } from '../components/HabitRow';
import { MoodCheckin, moodOf } from '../components/Mood';
import { completeTask } from '../lib/actions';
import type { Task } from '../lib/types';

const METHOD_SLOTS = { mits: 3, ivylee: 6, '135': 9, frog: 1 } as const;
const METHOD_LABEL = { mits: 'Top 3 Most Important Tasks', ivylee: 'Ivy Lee — 6 tasks in order', '135': '1-3-5 Rule', frog: 'Eat the Frog' } as const;

export default function Today() {
  const [s] = useSettings();
  const xp = useXp();
  const now = useNow();
  const nav = useNavigate();
  const today = todayStr();
  const tasks = useCol('tasks');
  const projects = useCol('projects');
  const habits = useCol('habits');
  const habitLogs = useCol('habitLogs');
  const focus = useCol('focusSessions');
  const moods = useCol('moods');
  const sleep = useCol('sleep');
  const metrics = useCol('metrics');
  const journal = useCol('journal');
  const workouts = useCol('workouts');
  const cycles = useCol('cycles');
  const tactics = useCol('tactics');
  const events = useCol('events');
  const dayDoc = useOne('docs', `day_${today}`) as { intention?: string } | null | undefined;
  const [editing, setEditing] = useState<Task | null>(null);
  const [planning, setPlanning] = useState(false);
  const [shutdown, setShutdown] = useState(false);

  const days = useMemo(
    () => buildDays({ tasks, habits, habitLogs, focus, moods, sleep, metrics, journal, workouts }, 7, s),
    [tasks, habits, habitLogs, focus, moods, sleep, metrics, journal, workouts, s],
  );
  const m = days[days.length - 1];
  const yesterdayScore = days[days.length - 2]?.score ?? 0;

  const todayTasks = tasks
    .filter((t) => !t.parentId && t.status !== 'done' && ((t.due && t.due <= today) || t.mit === today))
    .sort((a, b) => Number(!!b.frog) - Number(!!a.frog) || a.priority - b.priority || (a.dueTime ?? '99').localeCompare(b.dueTime ?? '99'));
  const doneToday = tasks.filter((t) => t.completedAt && dstr(new Date(t.completedAt)) === today);
  const mits = tasks.filter((t) => t.mit === today).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const frog = tasks.find((t) => t.frog && t.status !== 'done' && (!t.due || t.due <= today));

  const activeHabits = habits.filter((h) => h.kind === 'build' && !h.archived && (h.frequency === 'weekly' || isScheduled(h, now))).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const habitsDone = activeHabits.filter((h) => isDoneOn(h, logMap(h.id, habitLogs), today)).length;
  const focusMin = m?.focusMin ?? 0;
  const waterGoal = s.waterGoal;
  const water = m?.water ?? 0;

  const cycle = cycles.find((c) => c.status === 'active');
  const week = cycle ? cycleWeek(cycle) : 0;
  const cycleTactics = cycle ? tactics.filter((t) => t.cycleId === cycle.id) : [];
  const wScore = cycle ? weekScore(cycleTactics, week) : null;
  const thisWeekTactics = cycleTactics.filter((t) => t.weeks.includes(week));

  const todayEvents = events.filter((e) => evDate(e) === today).sort((a, b) => a.start.localeCompare(b.start));
  const loggedMood = moods.filter((x) => x.date === today).sort((a, b) => b.time - a.time)[0];
  const [quote, author] = dailyQuote();
  const hour = now.getHours();
  const yearTheme = s.yearTheme?.[String(now.getFullYear())];

  const addWater = async (d: number) => {
    await upsert('metrics', { id: `water_${today}`, type: 'water', date: today, value: Math.max(0, water + d) });
    if (d > 0) {
      sfx.pop();
      if (water + d === waterGoal) {
        confetti(0.7);
        await award(10, 'Hydration goal', 'strength');
      }
    }
  };

  return (
    <div className="space-y-6">
      {/* Hero */}
      <div className="grid lg:grid-cols-[1fr_auto] gap-4">
        <Card className="relative overflow-hidden !p-6">
          <div className="relative">
            <div className="text-sm text-muted">{format(now, 'EEEE, MMMM d')}</div>
            <h1 className="text-3xl sm:text-4xl font-black tracking-tight mt-1">
              {greeting(now)}, <span className="grad-text">{s.name || 'friend'}</span>
            </h1>
            {dayDoc?.intention ? (
              <p className="mt-2 text-sm">
                <span className="text-muted">Today&apos;s intention:</span> <span className="font-medium">{dayDoc.intention}</span>
              </p>
            ) : (
              <p className="mt-2 text-sm text-muted italic">
                “{quote}” — {author}
              </p>
            )}
            <div className="flex flex-wrap gap-2 mt-4">
              {hour < 15 ? (
                <Button variant="primary" icon={<Sunrise size={16} />} onClick={() => setPlanning(true)}>
                  Plan my day
                </Button>
              ) : (
                <Button variant="primary" icon={<Moon size={16} />} onClick={() => setShutdown(true)}>
                  Shutdown ritual
                </Button>
              )}
              <Button icon={<Plus size={16} />} onClick={() => emit('openQuickAdd', {})}>
                Add task
              </Button>
              <Button icon={<Timer size={16} />} onClick={() => nav('/focus')}>
                Focus
              </Button>
              {yearTheme && <span className="self-center text-xs px-3 py-1.5 rounded-xl bg-accent/15 text-accent font-semibold">✦ Year of {yearTheme}</span>}
            </div>
          </div>
        </Card>
        <Card className="flex items-center gap-5 !p-6">
          <ProgressRing value={(m?.score ?? 0) / 100} size={120} stroke={11}>
            <div>
              <div className="text-3xl font-black tabular-nums">
                <AnimatedNumber value={m?.score ?? 0} />
              </div>
              <div className="text-[10px] uppercase tracking-widest text-muted">Life score</div>
            </div>
          </ProgressRing>
          <div className="space-y-2 text-sm">
            <div>
              <div className="text-muted text-xs">vs yesterday</div>
              <div className={cn('font-bold', (m?.score ?? 0) >= yesterdayScore ? 'text-win' : 'text-danger')}>
                {(m?.score ?? 0) >= yesterdayScore ? '▲' : '▼'} {Math.abs((m?.score ?? 0) - yesterdayScore)}
              </div>
            </div>
            <div>
              <div className="text-muted text-xs">XP today</div>
              <div className="font-bold text-xp">+{xp.today}</div>
            </div>
            <div className="flex gap-0.5 items-end h-8">
              {days.map((d) => (
                <motion.div key={d.date} title={`${d.date}: ${d.score}`} className="w-2.5 rounded-sm grad-bg" initial={{ height: 0 }} animate={{ height: `${Math.max(8, d.score)}%` }} />
              ))}
            </div>
          </div>
        </Card>
      </div>

      {/* Rings */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
        {[
          { label: 'Tasks', icon: <ListChecks size={14} />, v: doneToday.length / Math.max(1, doneToday.length + todayTasks.length), text: `${doneToday.length}/${doneToday.length + todayTasks.length}`, to: '/tasks' },
          { label: 'Habits', icon: <Flame size={14} />, v: habitsDone / Math.max(1, activeHabits.length), text: `${habitsDone}/${activeHabits.length}`, to: '/habits' },
          { label: 'Focus', icon: <Timer size={14} />, v: focusMin / s.focusGoal, text: fmtMin(focusMin), to: '/focus' },
        ].map((r) => (
          <Card key={r.label} hover onClick={() => nav(r.to)} className="!p-4 flex items-center gap-3">
            <ProgressRing value={r.v} size={54} stroke={6}>
              <span className="text-muted">{r.icon}</span>
            </ProgressRing>
            <div>
              <div className="text-xs text-muted">{r.label}</div>
              <div className="text-lg font-bold tabular-nums">{r.text}</div>
            </div>
          </Card>
        ))}
        <Card className="!p-4 flex items-center gap-3">
          <ProgressRing value={water / waterGoal} size={54} stroke={6}>
            <Droplet size={14} className="text-muted" />
          </ProgressRing>
          <div className="flex-1">
            <div className="text-xs text-muted">Water</div>
            <div className="text-lg font-bold tabular-nums">
              {water}/{waterGoal}
            </div>
          </div>
          <div className="flex flex-col gap-1">
            <button className="w-7 h-7 rounded-lg bg-surface-3 text-fg font-bold active:scale-90" onClick={() => void addWater(1)} aria-label="Add a glass">
              +
            </button>
            <button className="w-7 h-7 rounded-lg bg-surface-3 text-muted font-bold active:scale-90" onClick={() => void addWater(-1)} aria-label="Remove a glass">
              −
            </button>
          </div>
        </Card>
      </div>

      <div className="grid lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 space-y-6">
          {/* Daily method */}
          <Card className="!p-5">
            <div className="flex items-center justify-between mb-3">
              <div>
                <div className="text-[11px] uppercase tracking-widest text-muted font-semibold">Daily method</div>
                <div className="font-semibold">{METHOD_LABEL[s.dailyMethod]}</div>
              </div>
              <Button size="sm" variant="soft" onClick={() => setPlanning(true)}>
                {mits.length || frog ? 'Edit' : 'Choose'}
              </Button>
            </div>
            {s.dailyMethod === 'frog' ? (
              frog ? (
                <div className="flex items-center gap-3 p-4 rounded-2xl bg-lime-500/10 border border-lime-500/30">
                  <span className="text-4xl">🐸</span>
                  <div className="flex-1">
                    <div className="font-semibold">{frog.title}</div>
                    <div className="text-xs text-muted">Eat it first. Everything after is easier.</div>
                  </div>
                  <CheckCircle checked={false} size={34} color="#84cc16" onClick={() => void completeTask(frog)} />
                </div>
              ) : (
                <Empty icon="🐸" title="No frog picked" body="What's the one hard task that would make today a win?" />
              )
            ) : mits.length ? (
              <div className="space-y-1.5">
                {mits.map((t, i) => (
                  <div key={t.id} className="flex items-center gap-3">
                    <span className="w-6 text-center text-xs font-bold text-muted">
                      {s.dailyMethod === '135' ? (i === 0 ? 'XL' : i < 4 ? 'M' : 'S') : i + 1}
                    </span>
                    <div className="flex-1">
                      <TaskItem task={t} compact onOpen={setEditing} />
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <Empty icon="🎯" title="No priorities yet" body="Pick what truly matters today. Everything else is a bonus." action={<Button variant="primary" onClick={() => setPlanning(true)}>Plan my day</Button>} />
            )}
          </Card>

          {/* Tasks */}
          <Section
            title={`Today · ${todayTasks.length} left`}
            action={
              <Button size="sm" variant="ghost" icon={<Wand2 size={14} />} onClick={async () => toast(`Scheduled ${await autoSchedule()} tasks`, 'Check your calendar', 'success')}>
                Auto-schedule
              </Button>
            }
          >
            <Card className="!p-2">
              <AnimatePresence initial={false}>
                {todayTasks.map((t) => (
                  <TaskItem key={t.id} task={t} project={projects.find((p) => p.id === t.projectId)} onOpen={setEditing} subCount={tasks.filter((x) => x.parentId === t.id && x.status !== 'done').length} />
                ))}
              </AnimatePresence>
              {!todayTasks.length && <Empty icon="🏝️" title="All clear for today" body={doneToday.length ? `You crushed ${doneToday.length} tasks. Enjoy it.` : 'Add something or enjoy the calm.'} />}
              {doneToday.length > 0 && (
                <details className="px-3 py-2">
                  <summary className="text-xs text-muted cursor-pointer">Completed today ({doneToday.length})</summary>
                  <div className="mt-1">
                    {doneToday.map((t) => (
                      <TaskItem key={t.id} task={{ ...t, status: t.recurrence ? 'done' : t.status }} compact onOpen={setEditing} />
                    ))}
                  </div>
                </details>
              )}
            </Card>
          </Section>

          {/* Habits */}
          <Section
            title={`Habits · ${habitsDone}/${activeHabits.length}`}
            action={
              <Link to="/habits" className="text-xs text-accent flex items-center">
                All habits <ChevronRight size={14} />
              </Link>
            }
          >
            {activeHabits.length ? (
              <div className="grid sm:grid-cols-2 gap-2">
                {activeHabits.map((h) => (
                  <HabitRow key={h.id} habit={h} logs={logMap(h.id, habitLogs)} />
                ))}
              </div>
            ) : (
              <Card>
                <Empty icon="🌱" title="No habits yet" action={<Button variant="primary" onClick={() => nav('/habits')}>Create a habit</Button>} />
              </Card>
            )}
          </Section>
        </div>

        <div className="space-y-6">
          {/* 12WY */}
          <Card hover onClick={() => nav('/12wy')}>
            <div className="flex items-center gap-2 text-[11px] uppercase tracking-widest text-muted font-semibold">
              <CalendarRange size={13} /> 12 Week Year
            </div>
            {cycle ? (
              <div className="flex items-center gap-4 mt-3">
                <ProgressRing value={wScore ?? 0} size={78} stroke={8} color={scoreColor(wScore)}>
                  <div className="text-lg font-black tabular-nums" style={{ color: scoreColor(wScore) }}>
                    {wScore == null ? '–' : `${Math.round(wScore * 100)}%`}
                  </div>
                </ProgressRing>
                <div>
                  <div className="font-semibold">
                    Week {Math.min(week, 13)} of 12 {week === 13 && '· Week 13 🎉'}
                  </div>
                  <div className="text-xs text-muted">{daysLeft(cycle)} days left · target 85%</div>
                  <div className="text-xs text-muted mt-1">
                    {thisWeekTactics.filter((t) => t.doneWeeks.includes(week)).length}/{thisWeekTactics.length} tactics done
                  </div>
                </div>
              </div>
            ) : (
              <div className="mt-2 text-sm text-muted">
                Start a 12-week cycle. A year&apos;s worth of urgency in 12 weeks. <ArrowRight size={13} className="inline" />
              </div>
            )}
            {cycle && thisWeekTactics.length > 0 && (
              <div className="mt-3 space-y-1" onClick={(e) => e.stopPropagation()}>
                {thisWeekTactics.slice(0, 5).map((t) => {
                  const done = t.doneWeeks.includes(week);
                  return (
                    <div key={t.id} className="flex items-center gap-2 text-sm">
                      <CheckCircle
                        size={18}
                        checked={done}
                        onClick={async () => {
                          await patch('tactics', t.id, { doneWeeks: done ? t.doneWeeks.filter((w) => w !== week) : [...t.doneWeeks, week] });
                          if (!done) {
                            sfx.pop();
                            await award(15, `Tactic: ${t.title}`, 'discipline');
                          } else await award(-15, 'Undo tactic', 'discipline');
                        }}
                      />
                      <span className={cn('truncate', done && 'line-through text-muted')}>{t.title}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </Card>

          {/* Mood */}
          <Card>
            <div className="text-[11px] uppercase tracking-widest text-muted font-semibold mb-3">How are you feeling?</div>
            {loggedMood && (
              <div className="flex items-center gap-2 mb-3 text-sm">
                <span className="text-2xl">{moodOf(loggedMood.mood).emoji}</span>
                <span className="text-muted">
                  Last check-in {format(loggedMood.time, 'h:mm a')}: <b className="text-fg">{moodOf(loggedMood.mood).label}</b>
                </span>
              </div>
            )}
            <MoodCheckin compact />
          </Card>

          {/* Schedule */}
          <Card>
            <div className="flex items-center justify-between mb-2">
              <div className="text-[11px] uppercase tracking-widest text-muted font-semibold">Schedule</div>
              <Link to="/calendar" className="text-xs text-accent">
                Calendar
              </Link>
            </div>
            {todayEvents.length ? (
              <div className="relative pl-4 space-y-2 before:absolute before:left-1 before:top-2 before:bottom-2 before:w-px before:bg-line">
                {todayEvents.map((e) => {
                  const nowS = format(now, "yyyy-MM-dd'T'HH:mm");
                  const live = e.start <= nowS && e.end > nowS;
                  return (
                    <div key={e.id} className="relative">
                      <span className={cn('absolute -left-[15px] top-1.5 w-2.5 h-2.5 rounded-full border-2 border-surface', live ? 'bg-emerald-400 animate-pulse' : 'bg-accent')} />
                      <div className="text-[11px] text-muted tabular-nums">
                        {e.start.slice(11)} – {e.end.slice(11)}
                      </div>
                      <div className={cn('text-sm font-medium', live && 'text-emerald-400')}>{e.title}</div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="text-sm text-muted">Nothing scheduled. Try auto-schedule to time-block your tasks.</div>
            )}
          </Card>
        </div>
      </div>

      <PlanDay open={planning} onClose={() => setPlanning(false)} />
      <Shutdown open={shutdown} onClose={() => setShutdown(false)} />
      <TaskEditor task={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function PlanDay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const [s] = useSettings();
  const today = todayStr();
  const tasks = useCol('tasks');
  const [step, setStep] = useState(0);
  const [intention, setIntention] = useState('');
  const overdue = tasks.filter((t) => t.status !== 'done' && !t.parentId && t.due && t.due < today);
  const pool = tasks.filter((t) => t.status !== 'done' && !t.parentId && t.list !== 'someday' && t.list !== 'waiting').sort((a, b) => a.priority - b.priority || (a.due ?? '9').localeCompare(b.due ?? '9'));
  const slots = METHOD_SLOTS[s.dailyMethod];
  const picked = s.dailyMethod === 'frog' ? pool.filter((t) => t.frog) : pool.filter((t) => t.mit === today).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));

  const toggle = async (t: Task) => {
    if (s.dailyMethod === 'frog') {
      for (const f of pool.filter((x) => x.frog && x.id !== t.id)) await patch('tasks', f.id, { frog: false });
      await patch('tasks', t.id, { frog: !t.frog, due: t.due ?? today });
    } else if (t.mit === today) await patch('tasks', t.id, { mit: undefined });
    else if (picked.length < slots) await patch('tasks', t.id, { mit: today, order: Date.now(), due: t.due ?? today });
  };

  const finish = async () => {
    await upsert('docs', { id: `day_${today}`, intention } as never);
    const n = await autoSchedule();
    await award(10, 'Planned the day', 'discipline');
    confetti(0.8);
    toast('Day planned ✨', n ? `${n} tasks time-blocked on your calendar` : undefined, 'success');
    setStep(0);
    onClose();
  };

  const steps = [
    {
      title: '1 · Clear yesterday',
      body: overdue.length ? (
        <div className="space-y-2">
          <p className="text-sm text-muted">These slipped. Move them to today, push to tomorrow, or drop them. No guilt, just decisions.</p>
          {overdue.map((t) => (
            <div key={t.id} className="flex items-center gap-2 p-2 rounded-xl bg-surface-2">
              <span className="flex-1 text-sm truncate">{t.title}</span>
              <Button size="sm" variant="soft" onClick={() => void patch('tasks', t.id, { due: today })}>
                Today
              </Button>
              <Button size="sm" onClick={() => void patch('tasks', t.id, { due: dstr(addDays(new Date(), 1)) })}>
                Tomorrow
              </Button>
              <Button size="sm" variant="ghost" onClick={() => void patch('tasks', t.id, { due: undefined, list: 'someday' })}>
                Someday
              </Button>
            </div>
          ))}
        </div>
      ) : (
        <Empty icon="✅" title="Nothing overdue" body="Clean slate. Let's pick today's priorities." />
      ),
    },
    {
      title: `2 · ${s.dailyMethod === 'frog' ? 'Pick your frog' : `Pick ${slots} priorities`}`,
      body: (
        <div className="space-y-1.5">
          <p className="text-sm text-muted mb-2">
            {s.dailyMethod === 'ivylee' && 'Pick six in order of importance. Work on #1 until it is done, then #2…'}
            {s.dailyMethod === '135' && 'First pick = 1 big thing, next 3 = medium, last 5 = small.'}
            {s.dailyMethod === 'mits' && 'If you only did these three things today, would you be satisfied?'}
            {s.dailyMethod === 'frog' && 'The hardest, most important task. The one you are most likely to procrastinate on.'}
          </p>
          {pool.length ? (
            pool.slice(0, 40).map((t) => {
              const on = s.dailyMethod === 'frog' ? !!t.frog : t.mit === today;
              const idx = picked.findIndex((p) => p.id === t.id);
              return (
                <button key={t.id} onClick={() => void toggle(t)} className={cn('w-full flex items-center gap-3 p-2.5 rounded-xl text-left border transition', on ? 'border-accent bg-accent/10' : 'border-line bg-surface-2/60 hover:bg-surface-2')}>
                  <span className={cn('w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold', on ? 'grad-bg text-white' : 'bg-surface-3 text-muted')}>
                    {on ? (s.dailyMethod === 'frog' ? '🐸' : idx + 1) : ''}
                  </span>
                  <span className="flex-1 text-sm">{t.title}</span>
                  {t.due && <span className="text-[11px] text-muted">{t.due === today ? 'today' : t.due}</span>}
                </button>
              );
            })
          ) : (
            <Empty icon="📝" title="No tasks yet" body="Add tasks first with the + button." />
          )}
        </div>
      ),
    },
    {
      title: '3 · Set an intention',
      body: (
        <div className="space-y-3">
          <p className="text-sm text-muted">How do you want to show up today? One sentence.</p>
          <Input autoFocus value={intention} onChange={(e) => setIntention(e.target.value)} placeholder="Calm, focused, and kind." />
          <p className="text-xs text-faint">Finishing will auto time-block your priorities into free calendar slots between {s.workStart} and {s.workEnd}.</p>
        </div>
      ),
    },
  ];

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Sunrise size={18} /> Daily planning
        </span>
      }
      size="lg"
      footer={
        <>
          {step > 0 && (
            <Button variant="ghost" onClick={() => setStep(step - 1)}>
              Back
            </Button>
          )}
          <div className="flex-1" />
          {step < steps.length - 1 ? (
            <Button variant="primary" onClick={() => setStep(step + 1)}>
              Next
            </Button>
          ) : (
            <Button variant="primary" icon={<Sparkles size={15} />} onClick={() => void finish()}>
              Start my day
            </Button>
          )}
        </>
      }
    >
      <div className="flex gap-1.5 mb-4">
        {steps.map((_, i) => (
          <div key={i} className={cn('h-1 flex-1 rounded-full', i <= step ? 'grad-bg' : 'bg-surface-3')} />
        ))}
      </div>
      <h4 className="font-semibold mb-3">{steps[step].title}</h4>
      {steps[step].body}
    </Modal>
  );
}

function Shutdown({ open, onClose }: { open: boolean; onClose: () => void }) {
  const today = todayStr();
  const tomorrow = dstr(addDays(new Date(), 1));
  const tasks = useCol('tasks');
  const [wins, setWins] = useState('');
  const [tomorrowTop, setTomorrowTop] = useState('');
  const done = tasks.filter((t) => t.completedAt && dstr(new Date(t.completedAt)) === today);
  const open_ = tasks.filter((t) => t.status !== 'done' && !t.parentId && t.due && t.due <= today);

  const finish = async () => {
    for (const t of open_) await patch('tasks', t.id, { due: tomorrow });
    if (tomorrowTop.trim()) await upsert('tasks', { title: tomorrowTop.trim(), due: tomorrow, mit: tomorrow, priority: 1, status: 'todo', list: 'next' });
    await upsert('reviews', { id: `daily_${today}`, type: 'daily', period: today, answers: { wins, tomorrow: tomorrowTop, completed: String(done.length) } });
    await award(15, 'Shutdown ritual', 'wisdom');
    confetti(1.2);
    toast('Shutdown complete 🌙', 'Work is done. Be present tonight.', 'success');
    setWins('');
    setTomorrowTop('');
    onClose();
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={
        <span className="flex items-center gap-2">
          <Moon size={18} className="text-indigo-400" /> Shutdown ritual
        </span>
      }
      size="lg"
      footer={
        <Button variant="primary" icon={<Check size={15} />} onClick={() => void finish()}>
          Shutdown complete
        </Button>
      }
    >
      <div className="space-y-5">
        <div className="text-center py-2">
          <div className="text-5xl font-black grad-text">{done.length}</div>
          <div className="text-sm text-muted">tasks completed today</div>
        </div>
        {open_.length > 0 && (
          <div className="p-3 rounded-2xl bg-surface-2 text-sm">
            <b>{open_.length}</b> unfinished task{open_.length > 1 && 's'} will move to tomorrow: <span className="text-muted">{open_.slice(0, 3).map((t) => t.title).join(', ')}{open_.length > 3 && '…'}</span>
          </div>
        )}
        <div>
          <div className="text-xs font-medium text-muted uppercase tracking-wide mb-1.5">Today&apos;s wins</div>
          <Textarea value={wins} onChange={(e) => setWins(e.target.value)} placeholder="What went well? What are you proud of?" rows={3} />
        </div>
        <div>
          <div className="text-xs font-medium text-muted uppercase tracking-wide mb-1.5">Tomorrow&apos;s #1 priority</div>
          <Input value={tomorrowTop} onChange={(e) => setTomorrowTop(e.target.value)} placeholder="The one thing that would make tomorrow a win" />
        </div>
      </div>
    </Modal>
  );
}
