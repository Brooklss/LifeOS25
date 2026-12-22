import { useEffect, useRef, useState } from 'react';
import { Minus, Plus } from 'lucide-react';
import { CheckCircle } from './ui';
import { completeTask } from '../lib/actions';
import { patch } from '../lib/store';
import { FEELINGS, findCheckin, goalMethod, goalSteps, goalTargets, isCounted, resolveKeyResultValue, rhythmCount, targetWords, type GoalCtx } from '../lib/goals';
import { saveCheckin, setTarget, setWeekTotal, weekDay, weekTotal } from '../lib/goalActions';
import { setDailyMetric, trackerMetricType } from '../lib/trackers';
import { weekEnd, weekOf } from '../lib/weeks';
import { cn, dstr, pd, round } from '../lib/utils';
import type { Goal, Metric, MetricType, Task, TrackerDef } from '../lib/types';

const pill = (on: boolean) =>
  cn('py-2 rounded-xl text-xs sm:text-sm border transition', on ? 'grad-bg border-transparent font-semibold' : 'border-line bg-surface-2 text-muted hover:text-fg hover:bg-surface-3');

/** Five words from low to high. Tapping the chosen one again clears it. */
export function Scale({ value, onChange, words, label }: { value?: number; onChange: (v?: number) => void; words: string[]; label: string }) {
  return (
    <div role="radiogroup" aria-label={label} className="grid grid-cols-5 gap-1.5">
      {words.map((w, i) => (
        <button key={w} type="button" role="radio" aria-checked={value === i + 1} onClick={() => onChange(value === i + 1 ? undefined : i + 1)} className={cn(pill(value === i + 1), 'capitalize')}>
          {w}
        </button>
      ))}
    </div>
  );
}

/** None to seven, for "how many times". */
export function Count({ value, onChange, max = 7, label }: { value?: number; onChange: (v?: number) => void; max?: number; label: string }) {
  if (max > 10) return <NumberBox value={value} onCommit={(n) => onChange(Math.max(0, n))} stepper label={label} unit="times" />;
  return (
    <div role="radiogroup" aria-label={label} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${max + 1}, minmax(0, 1fr))` }}>
      {Array.from({ length: max + 1 }, (_, n) => (
        <button key={n} type="button" role="radio" aria-checked={value === n} onClick={() => onChange(value === n ? undefined : n)} className={cn(pill(value === n), 'tabular-nums')}>
          {n}
        </button>
      ))}
    </div>
  );
}

/** A number that saves when you leave the field, press Enter, or tap plus or minus. */
export function NumberBox({
  value,
  onCommit,
  unit,
  stepper,
  step = 1,
  label,
  placeholder,
  className,
}: {
  value?: number;
  onCommit: (n: number) => unknown;
  unit?: string;
  stepper?: boolean;
  step?: number;
  label: string;
  placeholder?: string;
  className?: string;
}) {
  const [draft, setDraft] = useState<string | null>(null);
  const saving = useRef(0);
  // what was typed stays on screen until the saved value comes back, so nothing flickers
  useEffect(() => {
    if (!saving.current) setDraft(null);
  }, [value]);

  const send = async (n: number) => {
    saving.current++;
    try {
      await onCommit(n);
    } finally {
      saving.current--;
    }
  };
  const commit = () => {
    if (draft === null) return;
    const n = Number(draft);
    if (!draft.trim() || Number.isNaN(n) || n === value) return setDraft(null);
    void send(n);
  };
  const bump = (d: number) => {
    const from = draft?.trim() && !Number.isNaN(Number(draft)) ? Number(draft) : (value ?? 0);
    const n = Math.max(0, round(from + d, 2));
    setDraft(String(n));
    void send(n);
  };
  const btn = 'w-10 h-10 rounded-xl border border-line bg-surface-2 hover:bg-surface-3 text-muted hover:text-fg flex items-center justify-center shrink-0 active:scale-95 transition';

  return (
    <div className={cn('flex items-center gap-1 sm:gap-1.5', className)}>
      {stepper && (
        <button type="button" className={btn} onClick={() => bump(-step)} aria-label={`${label}: less`}>
          <Minus size={15} />
        </button>
      )}
      <input
        type="number"
        step="any"
        inputMode="decimal"
        aria-label={label}
        value={draft ?? value ?? ''}
        placeholder={placeholder}
        onChange={(e) => setDraft(e.target.value)}
        onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.currentTarget.blur())}
        className={cn('input !py-2 tabular-nums', stepper ? 'text-center !px-1 !w-14 sm:!w-20' : '!w-24 sm:!w-28')}
      />
      {stepper && (
        <button type="button" className={btn} onClick={() => bump(step)} aria-label={`${label}: more`}>
          <Plus size={15} />
        </button>
      )}
      {unit && <span className="text-sm text-muted ml-1">{unit}</span>}
    </div>
  );
}

/** One tracker, asked about for a whole week. What was logged on the days is already filled in. */
export function TrackerWeek({ type, kind, unit, label, week, metrics }: { type: MetricType; kind: TrackerDef['kind']; unit?: string; label: string; week: string; metrics: Metric[] }) {
  const end = weekEnd(week);
  if (kind === 'check')
    return <Count label={`Times for ${label}`} value={metrics.some((m) => m.type === type && m.date >= week && m.date <= end) ? weekTotal(type, week, metrics) : undefined} onChange={(n) => void setWeekTotal(type, week, n ?? 0, metrics)} />;
  if (kind === 'delta') {
    const total = weekTotal(type, week, metrics);
    return <NumberBox label={label} value={total || undefined} placeholder="0" stepper unit={`${unit ? `${unit} ` : ''}that week`} onCommit={(n) => setWeekTotal(type, week, Math.max(0, n), metrics)} />;
  }
  const rows = metrics.filter((m) => m.type === type && m.date <= end).sort((a, b) => b.date.localeCompare(a.date));
  const said = rows.find((m) => m.date >= week);
  const save = (n: number) => setDailyMetric(type, n, said?.date ?? weekDay(week));
  if (kind === 'rating') return <Scale label={label} words={['1', '2', '3', '4', '5']} value={said && Math.round(said.value)} onChange={(n) => n && void save(n)} />;
  return <NumberBox label={label} value={said?.value} placeholder={rows[0] ? String(rows[0].value) : undefined} unit={unit} onCommit={save} />;
}

/** The tracker a counted number comes from, if it is one you can also fill in by the week. */
export function trackerOf(source: string | undefined, trackers: TrackerDef[]): { type: MetricType; kind: TrackerDef['kind']; unit?: string; name: string } | null {
  if (source === 'metric:weight') return { type: 'weight', kind: 'number', unit: 'kg', name: 'Weight' };
  const t = source?.startsWith('tracker:') ? trackers.find((x) => x.id === source.slice('tracker:'.length)) : undefined;
  return t ? { type: trackerMetricType(t.id), kind: t.kind, unit: t.unit, name: t.name } : null;
}

const Counted = ({ children }: { children: React.ReactNode }) => (
  <p className="text-sm text-muted">
    <span className="text-fg font-medium">{children}</span> so far, counted for you
  </p>
);

/** The one question a goal asks about a week. Everything saves as you tap. `listed` = the steps are already on screen. */
export function WeekAnswer({ goal, week, ctx, listed }: { goal: Goal; week: string; ctx: GoalCtx; listed?: boolean }) {
  const method = goalMethod(goal);
  const said = findCheckin(goal.id, week, ctx);
  const running = week === weekOf(new Date());

  if (method === 'steps') return <StepsAnswer goal={goal} week={week} ctx={ctx} />;

  if (method === 'feeling') return <Scale label={`How ${goal.title} felt`} words={FEELINGS} value={said?.value} onChange={(value) => void saveCheckin(goal.id, week, { value })} />;

  if (method === 'rhythm') {
    const n = rhythmCount(goal, week, ctx);
    const fed = trackerOf(goal.rhythm?.source, ctx.trackers);
    if (fed?.kind === 'check') return <TrackerWeek {...fed} label={goal.title} week={week} metrics={ctx.metrics} />;
    if (isCounted(goal.rhythm ?? {})) return <Counted>{n === 1 ? 'Once' : `${n ?? 0} times`}</Counted>;
    return <Count label={`Times for ${goal.title}`} max={Math.max(7, goal.rhythm?.perWeek ?? 1)} value={n ?? undefined} onChange={(value) => void saveCheckin(goal.id, week, { value })} />;
  }

  const targets = goalTargets(goal);
  return (
    <div className="space-y-4">
      {targets.map((k) => {
        const fed = trackerOf(k.source, ctx.trackers);
        return (
          <div key={k.id} className="flex flex-wrap items-center gap-x-4 gap-y-1.5">
            {targets.length > 1 && <span className="text-sm text-muted w-full sm:w-44">{k.title || 'Number'}</span>}
            {k.source === 'tasks' && !listed ? (
              <StepsAnswer goal={goal} week={week} ctx={ctx} />
            ) : fed ? (
              <div className="flex-1 min-w-0 space-y-1.5">
                <TrackerWeek {...fed} label={k.title || goal.title} week={week} metrics={ctx.metrics} />
                <p className="text-sm text-muted">{targetWords(k, resolveKeyResultValue(k, goal, ctx))} so far</p>
              </div>
            ) : isCounted(k) ? (
              <Counted>{targetWords(k, resolveKeyResultValue(k, goal, ctx))}</Counted>
            ) : (
              <NumberBox
                label={k.title || goal.title}
                value={running ? k.current : said?.values?.[k.id]}
                placeholder={running ? undefined : String(k.current)}
                stepper={Math.abs(k.target - (k.start ?? 0)) <= 30}
                unit={`${targets.length === 1 ? 'now, ' : ''}${targetWords(k, 0).replace(/^.*?(of|goal) /, '$1 ')}`}
                onCommit={(n) => setTarget(goal.id, k.id, n, week)}
              />
            )}
          </div>
        );
      })}
    </div>
  );
}

function StepsAnswer({ goal, week, ctx }: { goal: Goal; week: string; ctx: GoalCtx }) {
  const [all, setAll] = useState(false);
  const running = week === weekOf(new Date());
  const inWeek = (t: Task) => !!t.completedAt && dstr(new Date(t.completedAt)) >= week && dstr(new Date(t.completedAt)) <= weekEnd(week);
  const steps = goalSteps(goal.id, ctx.tasks).filter((t) => t.status !== 'done' || inWeek(t));
  const shown = all ? steps : steps.slice(0, 4);
  const tick = async (t: Task) => {
    await completeTask(t);
    // ticked while looking back at a finished week, so it belongs to that week
    if (!running && t.status !== 'done') await patch('tasks', t.id, { completedAt: pd(weekEnd(week)).getTime() + 12 * 3600e3 });
  };
  if (!steps.length) return <p className="text-sm text-muted">{goalSteps(goal.id, ctx.tasks).length ? 'Every step is done.' : 'No steps written down yet.'}</p>;
  return (
    <div className="space-y-0.5">
      {shown.map((t) => (
        <label key={t.id} className="flex items-center gap-3 py-1.5 cursor-pointer">
          <CheckCircle size={22} checked={t.status === 'done'} onClick={() => void tick(t)} />
          <span className={cn('text-sm', t.status === 'done' && 'text-muted line-through')}>{t.title}</span>
        </label>
      ))}
      {steps.length > shown.length && (
        <button type="button" onClick={() => setAll(true)} className="text-sm text-muted hover:text-fg py-1">
          {steps.length - shown.length} more
        </button>
      )}
    </div>
  );
}
