import { useState, type ReactNode } from 'react';
import { ArrowRight, Check, ChevronLeft, ChevronRight, Plus } from 'lucide-react';
import { Button, IconBtn, Tabs } from '../components/ui';
import { CheckIn, ENERGY, type CheckInPlan } from '../components/CheckIn';
import { GoalMeter } from '../components/GoalMeter';
import { GoalSheet, NewGoal, useOpenGoal } from '../components/GoalSheet';
import { WeekHeader, WeekStrip } from '../components/WeekStrip';
import { useColMaybe } from '../lib/store';
import { useSettings } from '../lib/settings';
import { useNow } from '../lib/hooks';
import { FEELINGS, fmtNum, goalMethod, goalQuarter, goalWeeks, readGoal, type GoalCtx, type WeekPoint } from '../lib/goals';
import { carryGoalOver, finishGoal, letGoalGo, saveWeek, useGoalCtx, useWeekFacts, useWeekLogs } from '../lib/goalActions';
import { quarterBounds, quarterKey } from '../lib/trackers';
import { askDay, checkinState, dayLabel, daysLeftIn, planningQuarter, quarterMonths, quarterOfWeek, quarterWeeks, shiftQuarter, shiftWeek, weekLabel, weekOf, type Week } from '../lib/weeks';
import { cn, dstr } from '../lib/utils';
import type { Goal } from '../lib/types';

const GRID = 'grid sm:grid-cols-[13rem_minmax(0,1fr)] gap-x-6 gap-y-2.5 px-4 sm:px-5';

export default function Quarter() {
  const goals = useColMaybe('goals');
  const ctx = useGoalCtx();
  const logs = useWeekLogs();
  const [s] = useSettings();
  const now = useNow();
  const sheet = useOpenGoal();
  const [picked, setPicked] = useState<string | null>(null);
  const [view, setView] = useState<'now' | 'weeks'>('now');
  const [adding, setAdding] = useState<Partial<Goal> | null>(null);
  const [plan, setPlan] = useState<CheckInPlan | null>(null);
  const [showGone, setShowGone] = useState(false);

  if (!goals || !ctx.ready) return null;

  const cur = quarterKey(now);
  const next = shiftQuarter(cur, 1);
  const left = daysLeftIn(cur, now);
  const quarters = goals.map(goalQuarter).filter((q): q is string => !!q);
  // opens on the running quarter, unless it is empty and the next one is around the corner
  const qKey = picked ?? (quarters.includes(cur) ? cur : planningQuarter(now));
  const q = quarterBounds(qKey);
  const weeks = quarterWeeks(qKey);
  const thisWeek = weekOf(now);

  const mine = goals.filter((g) => goalQuarter(g) === qKey).sort((a, b) => a.createdAt - b.createdAt);
  const active = mine.filter((g) => g.status === 'active');
  const closed = mine.filter((g) => g.status === 'done' || g.status === 'carried');
  const gone = mine.filter((g) => g.status === 'dropped');
  // goals an earlier quarter left open, once it is over or nearly over
  const leftover = goals
    .filter((g) => g.status === 'active' && (goalQuarter(g) ?? qKey) < qKey && (qKey === cur || (qKey === next && left < 14)))
    .sort((a, b) => a.createdAt - b.createdAt);

  // a goal carried on early is still asked about until its first quarter is really over, if there is something to add up
  const earlier = (g: Goal) => goals.find((o) => o.id === g.carriedFrom);
  const goalsOf = (week: string) => {
    const wq = quarterOfWeek(week);
    const early = (g: Goal) => goalQuarter(g) === shiftQuarter(wq, 1) && ['steps', 'number'].includes(goalMethod(g)) && !!earlier(g) && goalQuarter(earlier(g)!) === wq;
    return goals.filter((g) => g.status === 'active' && (goalQuarter(g) === wq || early(g)));
  };
  const state = checkinState(
    now,
    s.reviewDay,
    (w) => !!logs[w]?.done,
    (w) => goalsOf(w).some((g) => dstr(new Date(earlier(g)?.createdAt ?? g.createdAt)) < askDay(w, s.reviewDay)),
  );
  const checkIn = (week: string) => setPlan({ week, goalIds: goalsOf(week).sort((a, b) => a.createdAt - b.createdAt).map((g) => g.id) });
  const add = () => setAdding({ horizon: 'quarter', period: qKey });

  const started = q.startStr <= dstr(now);
  const running = qKey === cur;
  const where = running
    ? `, week ${weeks.findIndex((w) => w.start === thisWeek) + 1} of ${weeks.length}`
    : started
      ? ''
      : qKey === next
        ? `, starts in ${left + 1} ${left ? 'days' : 'day'}`
        : '';

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-x-4 gap-y-3">
        <div>
          <div className="flex items-center gap-0.5">
            <h1 className="text-3xl font-bold tracking-tight mr-1">{q.label}</h1>
            <IconBtn title="Earlier quarter" disabled={!quarters.some((x) => x < qKey)} onClick={() => setPicked(shiftQuarter(qKey, -1))} className="disabled:opacity-25 disabled:pointer-events-none">
              <ChevronLeft size={19} />
            </IconBtn>
            <IconBtn title="Later quarter" disabled={qKey > cur && !quarters.some((x) => x > qKey)} onClick={() => setPicked(shiftQuarter(qKey, 1))} className="disabled:opacity-25 disabled:pointer-events-none">
              <ChevronRight size={19} />
            </IconBtn>
          </div>
          <p className="text-muted mt-0.5">
            {quarterMonths(qKey)}
            {where}
          </p>
        </div>
        {started && mine.length > 0 && (
          <Tabs
            value={view}
            onChange={setView}
            tabs={[
              { key: 'now', label: 'Now' },
              { key: 'weeks', label: 'Weeks' },
            ]}
          />
        )}
      </header>

      {running && state.ask && (
        <section className="card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <div>
            <h2 className="font-semibold">How was {state.week === thisWeek ? 'this week' : 'last week'}?</h2>
            <p className="text-sm text-muted mt-0.5">{weekLabel(state.week)}, about a minute</p>
          </div>
          <div className="flex gap-2">
            <Button onClick={() => void saveWeek(state.week, { done: true })}>Skip it</Button>
            <Button variant="primary" onClick={() => checkIn(state.week)}>
              Check in
            </Button>
          </div>
        </section>
      )}

      {leftover.length > 0 && <Leftover goals={leftover} to={qKey} ctx={ctx} onOpen={sheet.open} />}

      {mine.length === 0 ? (
        <section className={cn('card px-5 text-center', leftover.length ? 'py-8' : 'py-14')}>
          <h2 className="text-lg font-semibold">{started ? 'No goals in this quarter' : `Nothing planned for ${q.label} yet`}</h2>
          <p className="text-muted mt-1 mb-5">Two or three things that matter are plenty.</p>
          <Button variant="primary" size="lg" className="!text-sm" icon={<Plus size={16} />} onClick={add}>
            Add a goal
          </Button>
        </section>
      ) : view === 'weeks' && started ? (
        <WeeksView goals={[...active, ...closed]} qKey={qKey} weeks={weeks} thisWeek={thisWeek} ctx={ctx} now={now} onOpen={sheet.open} />
      ) : (
        <section className="card divide-y divide-line overflow-hidden" aria-label={`Goals for ${q.label}`}>
          {active.map((g) => {
            const r = readGoal(g, ctx, now);
            return (
              <button key={g.id} onClick={() => sheet.open(g.id)} className="block w-full text-left px-4 sm:px-5 py-4 sm:py-5 transition hover:bg-surface-2 outline-none focus-visible:bg-surface-2">
                <span className="flex items-baseline justify-between gap-4">
                  <span className="font-medium text-[17px] leading-snug min-w-0 break-words">{g.title}</span>
                  <span className="text-sm text-muted tabular-nums text-right shrink-0 max-w-[45%]">{r.words}</span>
                </span>
                <GoalMeter reading={r} className="mt-3.5" />
              </button>
            );
          })}
          {closed.map((g) => (
            <Line key={g.id} goal={g} goals={goals} onOpen={sheet.open} />
          ))}
        </section>
      )}

      {mine.length > 0 && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <Button variant="ghost" icon={<Plus size={16} />} onClick={add}>
            Add a goal
          </Button>
          {gone.length > 0 && (
            <Button variant="ghost" onClick={() => setShowGone(!showGone)}>
              {showGone ? 'Hide' : 'Show'} what you let go
            </Button>
          )}
        </div>
      )}
      {showGone && gone.length > 0 && (
        <section className="card divide-y divide-line overflow-hidden" aria-label="Goals you let go">
          {gone.map((g) => (
            <Line key={g.id} goal={g} goals={goals} onOpen={sheet.open} />
          ))}
        </section>
      )}

      {running && !state.ask && active.length > 0 && (
        <p className="text-sm text-muted px-3.5">
          {!state.done ? `Next check-in ${dayLabel(state.next, now)}.` : logs[state.week]?.doneAt ? `Checked in. Nothing more to fill in until ${dayLabel(state.next, now)}.` : `Skipped. The next one is ${dayLabel(state.next, now)}.`}{' '}
          <button onClick={() => checkIn(state.week)} className="underline underline-offset-4 decoration-line hover:decoration-fg hover:text-fg transition">
            {logs[state.week]?.doneAt ? 'Change an answer' : 'Do it now'}
          </button>
        </p>
      )}

      {running && left < 14 && !leftover.length && (
        <section className="card p-4 sm:p-5 flex flex-wrap items-center justify-between gap-x-6 gap-y-4">
          <div>
            <h2 className="font-semibold">{quarterBounds(next).label} starts {left ? `in ${left + 1} days` : 'tomorrow'}</h2>
            <p className="text-sm text-muted mt-0.5">Whatever is still open can carry on there.</p>
          </div>
          <Button onClick={() => (setPicked(next), window.scrollTo({ top: 0 }))}>Look ahead</Button>
        </section>
      )}

      <GoalSheet />
      <NewGoal goal={adding} onClose={() => setAdding(null)} onSaved={(g, empty) => (setPicked(goalQuarter(g)), empty && sheet.open(g.id))} />
      <CheckIn plan={plan} next={askDay(plan && plan.week !== thisWeek ? thisWeek : shiftWeek(thisWeek, 1), s.reviewDay)} nextQuarter={left < 14 ? { key: next, open: () => setPicked(next) } : undefined} onClose={() => setPlan(null)} />
    </div>
  );
}

/** A goal that is over: one line, no meter. */
function Line({ goal, goals, onOpen }: { goal: Goal; goals: Goal[]; onOpen: (id: string) => void }) {
  const after = goals.find((g) => g.carriedFrom === goal.id);
  const to = after && goalQuarter(after);
  return (
    <button onClick={() => onOpen(goal.id)} className="w-full text-left flex items-center justify-between gap-4 px-4 sm:px-5 py-3.5 transition hover:bg-surface-2 outline-none focus-visible:bg-surface-2">
      <span className="flex items-center gap-2.5 min-w-0 text-muted">
        {goal.status === 'done' && <Check size={17} strokeWidth={2.6} className="text-win shrink-0" aria-hidden />}
        {goal.status === 'carried' && <ArrowRight size={17} className="shrink-0" aria-hidden />}
        <span className={cn('min-w-0 break-words', goal.status === 'done' && 'text-fg')}>{goal.title}</span>
      </span>
      <span className="text-sm text-muted shrink-0">{goal.status === 'done' ? 'finished' : goal.status === 'carried' ? (to ? `carried on to ${quarterBounds(to).label}` : 'carried on') : 'let go'}</span>
    </button>
  );
}

function Leftover({ goals, to, ctx, onOpen }: { goals: Goal[]; to: string; ctx: GoalCtx; onOpen: (id: string) => void }) {
  return (
    <section className="space-y-3">
      <h2 className="font-semibold px-1">Still open from {quarterBounds(goalQuarter(goals[0])!).label}</h2>
      <div className="card divide-y divide-line">
        {goals.map((g) => (
          <div key={g.id} className="px-4 sm:px-5 py-4 space-y-3">
            <button onClick={() => onOpen(g.id)} className="w-full text-left flex items-baseline justify-between gap-4">
              <span className="font-medium min-w-0 break-words">{g.title}</span>
              <span className="text-sm text-muted tabular-nums text-right shrink-0 max-w-[45%]">{readGoal(g, ctx).words}</span>
            </button>
            <div className="flex flex-wrap gap-2">
              <Button size="sm" onClick={() => void carryGoalOver(g, to, ctx)}>
                Carry on
              </Button>
              <Button size="sm" onClick={() => void finishGoal(g)}>
                Finished
              </Button>
              <Button size="sm" onClick={() => void letGoalGo(g)}>
                Let it go
              </Button>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}

function WeeksView({ goals, qKey, weeks, thisWeek, ctx, now, onOpen }: { goals: Goal[]; qKey: string; weeks: Week[]; thisWeek: string; ctx: GoalCtx; now: Date; onOpen: (id: string, week?: string) => void }) {
  const facts = useWeekFacts();
  const about = (level: (f: ReturnType<typeof facts>) => number | undefined, words: (f: ReturnType<typeof facts>) => string): WeekPoint[] =>
    weeks.map((w) => {
      const f = facts(w.start);
      const n = level(f);
      const when = w.start > thisWeek ? 'future' : w.start === thisWeek ? 'now' : 'past';
      return { week: w.start, when, level: n ?? null, words: n == null ? 'nothing recorded' : words(f), note: n == null ? undefined : f.note };
    });
  const you = [
    { name: 'Mood', points: about((f) => f.mood && f.mood / 5, (f) => FEELINGS[Math.round(f.mood!) - 1]) },
    { name: 'Energy', points: about((f) => f.energy && f.energy / 5, (f) => ENERGY[Math.round(f.energy!) - 1]) },
    { name: 'Sleep', points: about((f) => f.sleep && Math.min(1, f.sleep / 10), (f) => `${fmtNum(f.sleep!)} hours a night`) },
  ].filter((r) => r.points.some((p) => p.level != null));

  return (
    <section className="card pt-4 pb-2" aria-label={`Goals for ${quarterBounds(qKey).label}, week by week`}>
      <div className={GRID}>
        <span className="hidden sm:block" />
        <WeekHeader weeks={weeks} now={thisWeek} />
      </div>
      {goals.map((g) => (
        <StripRow key={g.id} name={g.title} words={g.status === 'done' ? 'finished' : g.status === 'carried' ? 'carried on' : readGoal(g, ctx, now).words} onName={() => onOpen(g.id)}>
          <WeekStrip points={goalWeeks(g, qKey, ctx, now)} label={`${g.title}, week by week`} onSelect={(w) => onOpen(g.id, w)} />
        </StripRow>
      ))}
      {you.length > 0 && (
        <div className="border-t border-line mt-2 pt-2">
          {you.map((r) => (
            <StripRow key={r.name} name={r.name} words={[...r.points].reverse().find((p) => p.level != null)!.words}>
              <WeekStrip points={r.points} label={`${r.name}, week by week`} />
            </StripRow>
          ))}
        </div>
      )}
    </section>
  );
}

function StripRow({ name, words, onName, children }: { name: string; words: string; onName?: () => void; children: ReactNode }) {
  const Name = onName ? 'button' : 'div';
  return (
    <div className={cn(GRID, 'items-center py-3')}>
      <Name onClick={onName} className="text-left min-w-0 flex sm:block items-baseline justify-between gap-4">
        <span className="font-medium block min-w-0 break-words leading-snug">{name}</span>
        <span className="text-sm text-muted tabular-nums block shrink-0 text-right sm:text-left">{words}</span>
      </Name>
      {children}
    </div>
  );
}
