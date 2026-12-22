import { useState } from 'react';
import { ArrowDownRight, ArrowRight, ArrowUpRight, Check, Plus } from 'lucide-react';
import { Button, Select } from '../components/ui';
import { GoalMeter } from '../components/GoalMeter';
import { HORIZONS } from '../components/GoalForm';
import { GoalSheet, NewGoal, useOpenGoal } from '../components/GoalSheet';
import { patch, useColMaybe } from '../lib/store';
import { useNow } from '../lib/hooks';
import { goalMethod, goalQuarter, goalSteps, goalTargets, isLifeGoal, readGoal, valueAt, withUnit, type GoalCtx } from '../lib/goals';
import { setLifeMark, useGoalCtx, useLifeMarks } from '../lib/goalActions';
import { quarterBounds, quarterKey } from '../lib/trackers';
import { daysLeftIn, shiftQuarter } from '../lib/weeks';
import { cn } from '../lib/utils';
import type { Goal, LifeMark } from '../lib/types';

const ORDER = ['1y', '3y', '10y'];
const SHOWN = 3; // quarters on screen before "earlier quarters"

export default function Life() {
  const goals = useColMaybe('goals');
  const ctx = useGoalCtx();
  const marks = useLifeMarks();
  const sheet = useOpenGoal();
  const [adding, setAdding] = useState<Partial<Goal> | null>(null);
  if (!goals || !ctx.ready) return null;

  const life = goals.filter(isLifeGoal).sort((a, b) => ORDER.indexOf(a.horizon) - ORDER.indexOf(b.horizon) || a.createdAt - b.createdAt);
  const active = life.filter((g) => g.status === 'active');
  const reached = life.filter((g) => g.status === 'done');
  const gone = life.filter((g) => g.status === 'dropped');
  const add = () => setAdding({ horizon: '1y' });

  return (
    <div className="max-w-3xl mx-auto space-y-6">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Life</h1>
          <p className="text-muted mt-0.5">The big things, and what each quarter did for them</p>
        </div>
        {active.length > 0 && (
          <Button icon={<Plus size={16} />} onClick={add}>
            Add a life goal
          </Button>
        )}
      </header>

      {!active.length && (
        <section className="card px-5 py-14 text-center">
          <h2 className="text-lg font-semibold">What do you want your life to have in it?</h2>
          <p className="text-muted mt-1 mb-5">One or two things are enough to start. Quarter goals can then feed into them.</p>
          <Button variant="primary" size="lg" className="!text-sm" icon={<Plus size={16} />} onClick={add}>
            Add a life goal
          </Button>
        </section>
      )}

      {active.map((g) => (
        <LifeCard key={g.id} goal={g} goals={goals} ctx={ctx} marks={marks.filter((m) => m.goalId === g.id)} onOpen={sheet.open} onAdd={(period) => setAdding({ horizon: 'quarter', period, parentId: g.id })} />
      ))}

      {[...reached, ...gone].length > 0 && (
        <section className="card divide-y divide-line overflow-hidden" aria-label="Closed life goals">
          {[...reached, ...gone].map((g) => (
            <button key={g.id} onClick={() => sheet.open(g.id)} className="w-full text-left flex items-center justify-between gap-4 px-4 sm:px-5 py-3.5 transition hover:bg-surface-2">
              <span className="flex items-center gap-2.5 min-w-0">
                {g.status === 'done' && <Check size={17} strokeWidth={2.6} className="text-win shrink-0" aria-hidden />}
                <span className={cn('min-w-0 break-words', g.status !== 'done' && 'text-muted')}>{g.title}</span>
              </span>
              <span className="text-sm text-muted shrink-0">{g.status === 'done' ? 'reached' : 'let go'}</span>
            </button>
          ))}
        </section>
      )}

      <GoalSheet />
      <NewGoal goal={adding} onClose={() => setAdding(null)} />
    </div>
  );
}

function LifeCard({ goal, goals, ctx, marks, onOpen, onAdd }: { goal: Goal; goals: Goal[]; ctx: GoalCtx; marks: LifeMark[]; onOpen: (id: string) => void; onAdd: (quarter: string) => void }) {
  const now = useNow();
  const [all, setAll] = useState(false);
  const cur = quarterKey(now);
  const next = shiftQuarter(cur, 1);
  const parent = goals.find((g) => g.id === goal.parentId);
  const linked = goals.filter((g) => g.parentId === goal.id && goalQuarter(g) && g.status !== 'dropped');
  const loose = goals.filter((g) => !g.parentId && g.status === 'active' && goalQuarter(g));
  const measured = goalMethod(goal) === 'number' || goalSteps(goal.id, ctx.tasks).length > 0;
  const reading = readGoal(goal, ctx, now);
  const target = goal.keyResults?.length === 1 ? goalTargets(goal)[0] : null;

  // newest first: the next quarter once it is close or planned, this one, then every earlier one with something in it
  const quarters = Array.from(new Set([...linked.map((g) => goalQuarter(g)!), ...marks.map((m) => m.quarter), cur, ...(daysLeftIn(cur, now) < 14 ? [next] : [])])).sort().reverse();
  const shown = all ? quarters : quarters.slice(0, SHOWN);

  return (
    <section className="card">
      <button onClick={() => onOpen(goal.id)} className="block w-full text-left px-4 sm:px-5 pt-5 pb-4 rounded-t-2xl transition hover:bg-surface-2">
        <span className="flex items-start justify-between gap-5">
          <span className="min-w-0">
            <span className="block text-xl font-semibold tracking-tight leading-snug break-words">{goal.title}</span>
            <span className="block text-sm text-muted mt-1">
              {HORIZONS.find((h) => h.key === goal.horizon)?.label}
              {parent && `, part of ${parent.title}`}
            </span>
            {goal.why && <span className="block mt-2 break-words">{goal.why}</span>}
          </span>
          <Path marks={marks} />
        </span>
        {measured && (
          <span className="block mt-4">
            <span className="block text-sm text-muted tabular-nums mb-2">{reading.words}</span>
            <GoalMeter reading={reading} />
          </span>
        )}
      </button>

      <div className="px-4 sm:px-5 pb-3 divide-y divide-line">
        {shown.map((q) => {
          const mine = linked.filter((g) => goalQuarter(g) === q).sort((a, b) => a.createdAt - b.createdAt);
          const at = target && q <= cur ? valueAt(goal, target, q, ctx) : null;
          return (
            <div key={q} className="py-3.5 sm:grid grid-cols-[8.5rem_minmax(0,1fr)] gap-x-5">
              <div className="flex sm:block items-center justify-between gap-3 mb-2 sm:mb-0">
                <div className="text-sm">
                  <span className="font-semibold">{quarterBounds(q).label}</span>
                  <span className="text-muted sm:block ml-2 sm:ml-0">
                    {q === cur ? 'now' : q > cur ? 'coming up' : ''}
                    {at != null && `${q === cur ? ', ' : ''}${withUnit(at, target!.unit)}`}
                  </span>
                </div>
              </div>
              <div className="min-w-0 space-y-1">
                {mine.map((g) => (
                  <button key={g.id} onClick={() => onOpen(g.id)} className="w-full text-left flex items-baseline justify-between gap-4 text-[15px] py-0.5 hover:underline underline-offset-4 decoration-line">
                    <span className="min-w-0 break-words">{g.title}</span>
                    <span className="text-sm text-muted tabular-nums shrink-0 max-w-[45%] text-right">{g.status === 'done' ? 'finished' : g.status === 'carried' ? 'carried on' : readGoal(g, ctx, now).words}</span>
                  </button>
                ))}
                {q >= cur && <AddHere quarter={q} loose={loose.filter((g) => goalQuarter(g) === q)} first={!mine.length} onNew={() => onAdd(q)} onLink={(id) => void patch('goals', id, { parentId: goal.id })} />}
                {q <= cur && <Mark value={marks.find((m) => m.quarter === q)?.value} now={q === cur} onChange={(v) => void setLifeMark(goal.id, q, v)} />}
              </div>
            </div>
          );
        })}
        {quarters.length > shown.length && (
          <div className="pt-2">
            <Button variant="ghost" size="sm" className="-ml-2.5" onClick={() => setAll(true)}>
              Earlier quarters
            </Button>
          </div>
        )}
      </div>
    </section>
  );
}

function AddHere({ quarter, loose, first, onNew, onLink }: { quarter: string; loose: Goal[]; first: boolean; onNew: () => void; onLink: (id: string) => void }) {
  const label = first ? `Add a goal for ${quarterBounds(quarter).label}` : 'Add another';
  if (!loose.length)
    return (
      <Button variant="ghost" size="sm" className="-ml-2.5 !text-sm" icon={<Plus size={15} />} onClick={onNew}>
        {label}
      </Button>
    );
  return (
    <Select value="" onChange={(e) => (e.target.value === 'new' ? onNew() : onLink(e.target.value))} aria-label={label} className="!w-auto max-w-full !py-1.5 text-sm">
      <option value="" disabled>
        {label}
      </option>
      <option value="new">A new goal</option>
      <optgroup label="One you already have">
        {loose.map((g) => (
          <option key={g.id} value={g.id}>
            {g.title}
          </option>
        ))}
      </optgroup>
    </Select>
  );
}

const MARKS = [
  { v: -1, label: 'Further away', Icon: ArrowDownRight },
  { v: 0, label: 'About the same', Icon: ArrowRight },
  { v: 1, label: 'Closer', Icon: ArrowUpRight },
] as const;

/** One look back per quarter. Tapping the chosen one again clears it. */
function Mark({ value, now, onChange }: { value?: LifeMark['value']; now: boolean; onChange: (v?: LifeMark['value']) => void }) {
  return (
    <div role="radiogroup" aria-label="Did it come closer?" className="grid grid-cols-3 sm:flex gap-1.5 pt-1">
      {MARKS.map(({ v, label, Icon }) => {
        const on = value === v;
        return (
          <button
            key={v}
            type="button"
            role="radio"
            aria-checked={on}
            onClick={() => onChange(on ? undefined : v)}
            className={cn('inline-flex items-center justify-center gap-1.5 text-xs sm:text-sm rounded-xl px-1 sm:px-2.5 py-2 sm:py-1.5 border transition', on ? 'border-fg text-fg font-medium' : cn('border-line hover:text-fg hover:bg-surface-2', now ? 'text-muted' : 'text-faint'))}
          >
            <Icon size={15} aria-hidden className="hidden sm:block" /> {label}
          </button>
        );
      })}
    </div>
  );
}

/** The marks as one line: up when it came closer, down when it drifted off. */
function Path({ marks }: { marks: LifeMark[] }) {
  if (marks.length < 2) return null;
  const sorted = [...marks].sort((a, b) => a.quarter.localeCompare(b.quarter)).slice(-8);
  let h = 0;
  const ys = [0, ...sorted.map((m) => (h += m.value))];
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const W = 112;
  const H = 44;
  const pad = 5;
  const xy = ys.map((y, i) => [pad + (i / (ys.length - 1)) * (W - pad * 2), hi === lo ? H / 2 : H - pad - ((y - lo) / (hi - lo)) * (H - pad * 2)]);
  const [ex, ey] = xy[xy.length - 1];
  const closer = sorted.filter((m) => m.value === 1).length;
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} role="img" aria-label={`Came closer in ${closer} of ${sorted.length} quarters`} className="shrink-0 mt-1">
      <polyline points={xy.map((p) => p.join(',')).join(' ')} fill="none" stroke="var(--muted)" strokeWidth={2} strokeLinecap="round" strokeLinejoin="round" />
      <circle cx={ex} cy={ey} r={4} fill="var(--fg)" />
    </svg>
  );
}
