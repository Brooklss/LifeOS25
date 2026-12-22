import { useEffect, useRef, useState } from 'react';
import { useLocation, useNavigate, useSearchParams } from 'react-router-dom';
import { ArrowRight, Check, Pencil, Plus, RotateCcw, Timer, Trash2 } from 'lucide-react';
import { Button, CheckCircle, IconBtn, Input, Modal } from './ui';
import { GOAL_FORM, GoalForm, HORIZONS } from './GoalForm';
import { GoalMeter } from './GoalMeter';
import { WeekAnswer } from './WeekAnswer';
import { WeekHeader, WeekStrip } from './WeekStrip';
import { useCol } from '../lib/store';
import { completeTask, removeWithUndo } from '../lib/actions';
import { toast } from '../lib/bus';
import { useNow } from '../lib/hooks';
import { timer } from '../lib/timer';
import { goalMethod, goalQuarter, goalSteps, goalWeeks, isLifeGoal, readGoal, usesSteps, type GoalCtx } from '../lib/goals';
import { addStep, carryGoalOver, finishGoal, letGoalGo, reopenGoal, saveCheckin, useGoalCtx } from '../lib/goalActions';
import { quarterBounds, quarterKey } from '../lib/trackers';
import { daysLeftIn, quarterWeeks, shiftQuarter, weekEnd, weekLabel, weekOf } from '../lib/weeks';
import { cn, dstr } from '../lib/utils';
import type { Goal } from '../lib/types';

/** The open goal lives in the address, so the back button closes it and links can point at it. */
export function useOpenGoal() {
  const [params] = useSearchParams();
  const nav = useNavigate();
  const loc = useLocation();
  return {
    id: params.get('open'),
    week: params.get('week') ?? undefined,
    open: (id: string, week?: string) => nav({ search: `?open=${id}${week ? `&week=${week}` : ''}` }, { state: { sheet: true } }),
    close: () => ((loc.state as { sheet?: boolean } | null)?.sheet ? nav(-1) : nav({ search: '' }, { replace: true })),
  };
}

/** A new goal, for a quarter or for life. */
export function NewGoal({ goal, onClose, onSaved }: { goal: Partial<Goal> | null; onClose: () => void; onSaved?: (g: Goal, empty: boolean) => void }) {
  return (
    <Modal open={!!goal} onClose={onClose} title={goal?.horizon === 'quarter' ? 'New goal' : 'New life goal'} size="lg" footer={<FormButtons onCancel={onClose} label="Add goal" />}>
      {goal && (
        <GoalForm
          goal={goal}
          onSaved={(g, empty) => {
            onClose();
            onSaved?.(g, empty);
          }}
        />
      )}
    </Modal>
  );
}

const FormButtons = ({ onCancel, label }: { onCancel: () => void; label: string }) => (
  <>
    <Button variant="ghost" onClick={onCancel}>
      Cancel
    </Button>
    <Button variant="primary" type="submit" form={GOAL_FORM}>
      {label}
    </Button>
  </>
);

export function GoalSheet() {
  const { id, week, close } = useOpenGoal();
  const goals = useCol('goals');
  const ctx = useGoalCtx();
  const [editing, setEditing] = useState(false);
  useEffect(() => setEditing(false), [id]);

  const live = goals.find((g) => g.id === id);
  const kept = useRef<Goal | undefined>(undefined); // stays on screen while the dialog slides away
  if (live) kept.current = live;
  const goal = live ?? kept.current;

  return (
    <Modal
      open={!!live}
      onClose={editing ? () => setEditing(false) : close}
      size="lg"
      title={
        editing ? (
          'Edit goal'
        ) : (
          <span className="flex items-start gap-1">
            <span className="py-1.5 leading-snug">{goal?.title}</span>
            <IconBtn title="Edit goal" onClick={() => setEditing(true)} className="shrink-0">
              <Pencil size={15} />
            </IconBtn>
          </span>
        )
      }
      footer={
        editing && goal ? (
          <>
            <Button
              variant="ghost"
              icon={<Trash2 size={15} />}
              className="mr-auto"
              onClick={() => {
                close();
                void removeWithUndo('goals', goal, 'goal');
              }}
            >
              Delete
            </Button>
            <FormButtons onCancel={() => setEditing(false)} label="Save" />
          </>
        ) : undefined
      }
    >
      {goal && (editing ? <GoalForm goal={goal} onSaved={() => setEditing(false)} /> : <Detail key={goal.id} goal={goal} goals={goals} ctx={ctx} week={week} onClose={close} />)}
    </Modal>
  );
}

function Detail({ goal, goals, ctx, week, onClose }: { goal: Goal; goals: Goal[]; ctx: GoalCtx; week?: string; onClose: () => void }) {
  const now = useNow();
  const nav = useNavigate();
  const life = isLifeGoal(goal);
  const open = goal.status === 'active';
  const method = goalMethod(goal);
  const steps = (!life && usesSteps(goal)) || goalSteps(goal.id, ctx.tasks).length > 0;
  const measured = !life || steps || method === 'number';
  const focused = goal.rhythm?.source === 'focus' || !!goal.keyResults?.some((k) => k.source === 'focusHours');
  const reading = readGoal(goal, ctx, now);
  const quarter = goalQuarter(goal);
  const thisWeek = weekOf(now);
  const weeks = quarter ? quarterWeeks(quarter) : [];
  const past = weeks.filter((w) => w.start <= thisWeek);
  const [picked, setPicked] = useState(week && past.some((w) => w.start === week) ? week : past[past.length - 1]?.start);
  const parent = goals.find((g) => g.id === goal.parentId);
  const next = carryTo(quarter, now);
  const notes = (ctx.checkins ?? []).filter((c) => c.goalId === goal.id && c.note).sort((a, b) => b.week.localeCompare(a.week));

  return (
    <div className="space-y-7 pb-1">
      {measured && (
        <div className="space-y-3">
          <p className="text-2xl font-semibold tracking-tight">
            {goal.status === 'done' && <Check size={22} className="inline -mt-1 mr-1.5 text-win" aria-label="Finished" />}
            <span className="first-letter:uppercase inline-block">{goal.final?.words ?? reading.words}</span>
          </p>
          <GoalMeter reading={reading} finished={goal.status === 'done'} />
        </div>
      )}

      {steps && <Steps goal={goal} ctx={ctx} open={open} />}
      {focused && open && (
        <Button
          icon={<Timer size={15} />}
          onClick={() => {
            timer.setGoal(goal.id);
            nav('/focus');
          }}
        >
          Start a focus session
        </Button>
      )}

      {life && method === 'number' && open && <WeekAnswer goal={goal} week={thisWeek} ctx={ctx} />}

      {!life && past.length > 0 && picked && (
        <section className="space-y-4">
          <div>
            <WeekHeader weeks={weeks} now={thisWeek} />
            <WeekStrip points={goalWeeks(goal, quarter!, ctx, now)} label={`${goal.title}, week by week`} selected={picked} onSelect={setPicked} tall />
          </div>
          <div className="space-y-3">
            <h4 className="text-sm font-semibold">{picked === thisWeek ? 'This week' : weekLabel(picked)}</h4>
            {usesSteps(goal) && <Ticked goal={goal} week={picked} ctx={ctx} />}
            {method !== 'steps' && open && <WeekAnswer key={picked} goal={goal} week={picked} ctx={ctx} listed />}
            {open && <WeekNote key={`${picked} note`} goalId={goal.id} week={picked} note={ctx.checkins?.find((c) => c.goalId === goal.id && c.week === picked)?.note} />}
          </div>
        </section>
      )}

      {(notes.length > 0 || goal.why || goal.notes || parent) && (
        <section className="space-y-4 text-sm">
          {goal.why && (
            <div>
              <h4 className="text-muted mb-0.5">Why it matters</h4>
              <p>{goal.why}</p>
            </div>
          )}
          {parent && (
            <div>
              <h4 className="text-muted mb-0.5">Part of</h4>
              <p>{parent.title}</p>
            </div>
          )}
          {life && (
            <div>
              <h4 className="text-muted mb-0.5">When</h4>
              <p>{HORIZONS.find((h) => h.key === goal.horizon)?.label}</p>
            </div>
          )}
          {goal.notes && (
            <div>
              <h4 className="text-muted mb-0.5">Notes</h4>
              <p className="whitespace-pre-wrap break-words">{goal.notes}</p>
            </div>
          )}
          {notes.length > 0 && (
            <div>
              <h4 className="text-muted mb-1.5">Along the way</h4>
              <ul className="space-y-2">
                {notes.map((c) => (
                  <li key={c.id} className="sm:flex gap-4">
                    <span className="text-muted sm:w-32 shrink-0 block">{weekLabel(c.week)}</span>
                    <span className="break-words min-w-0">{c.note}</span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      )}

      <div className="flex flex-wrap gap-2 pt-1">
        {open ? (
          <>
            <Button icon={<Check size={15} />} onClick={() => (onClose(), void finishGoal(goal))}>
              Finished
            </Button>
            {next && (
              <Button icon={<ArrowRight size={15} />} onClick={() => (onClose(), void carryGoalOver(goal, next, ctx).then(() => toast(`Carried on to ${quarterBounds(next).label}`)))}>
                Carry on in {quarterBounds(next).label}
              </Button>
            )}
            <Button onClick={() => (onClose(), void letGoalGo(goal).then(() => toast('Let go', undefined, 'default', { label: 'Undo', run: () => void reopenGoal(goal) })))}>Let it go</Button>
          </>
        ) : (
          goal.status !== 'carried' && (
            <Button icon={<RotateCcw size={15} />} onClick={() => void reopenGoal(goal)}>
              Pick it up again
            </Button>
          )
        )}
      </div>
    </div>
  );
}

/** Where an unfinished goal can go next. Nothing until its quarter is nearly over. */
export function carryTo(quarter: string | null, now: Date): string | null {
  if (!quarter) return null;
  const cur = quarterKey(now);
  if (quarter < cur) return cur;
  return quarter === cur && daysLeftIn(cur, now) < 14 ? shiftQuarter(cur, 1) : null;
}

function Steps({ goal, ctx, open }: { goal: Goal; ctx: GoalCtx; open: boolean }) {
  const [text, setText] = useState('');
  const steps = goalSteps(goal.id, ctx.tasks);
  return (
    <div>
      {steps.map((t) => (
        <div key={t.id} className="group flex items-center gap-3 py-1.5">
          <CheckCircle size={22} checked={t.status === 'done'} onClick={() => open && void completeTask(t)} />
          <span className={cn('flex-1 min-w-0 break-words text-[15px]', t.status === 'done' && 'text-muted line-through')}>{t.title}</span>
          {open && (
            <IconBtn title={`Remove ${t.title}`} onClick={() => void removeWithUndo('tasks', t, 'step')} className="!w-8 !h-8 sm:opacity-0 group-hover:opacity-100 focus-visible:opacity-100">
              <Trash2 size={15} />
            </IconBtn>
          )}
        </div>
      ))}
      {open && (
        <form
          className="flex gap-2 mt-2"
          onSubmit={(e) => {
            e.preventDefault();
            const title = text.trim();
            if (!title) return;
            setText('');
            void addStep(goal.id, title);
          }}
        >
          <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={steps.length ? 'Add a step' : 'What is the first step?'} aria-label="Add a step" autoFocus={!steps.length} />
          <Button type="submit" icon={<Plus size={15} />} disabled={!text.trim()}>
            Add
          </Button>
        </form>
      )}
    </div>
  );
}

function Ticked({ goal, week, ctx }: { goal: Goal; week: string; ctx: GoalCtx }) {
  const done = goalSteps(goal.id, ctx.tasks).filter((t) => {
    const day = t.status === 'done' && t.completedAt ? dstr(new Date(t.completedAt)) : '';
    return day >= week && day <= weekEnd(week);
  });
  return <p className="text-sm text-muted">{done.length ? `Ticked off: ${done.map((t) => t.title).join(', ')}` : 'Nothing ticked off'}</p>;
}

/** One line about the week. Saves when you leave it. */
export function WeekNote({ goalId, week, note }: { goalId: string; week: string; note?: string }) {
  const [text, setText] = useState(note ?? '');
  const save = () => text.trim() !== (note ?? '') && void saveCheckin(goalId, week, { note: text });
  return (
    <Input
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={save}
      onKeyDown={(e) => e.key === 'Enter' && e.currentTarget.blur()}
      placeholder="A note, if there is one"
      aria-label="Note about this week"
    />
  );
}
