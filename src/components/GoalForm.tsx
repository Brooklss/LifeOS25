import { useState, type FormEvent } from 'react';
import { Plus, Trash2 } from 'lucide-react';
import { Button, Field, IconBtn, Input, Select, Textarea } from './ui';
import { GoalMeter } from './GoalMeter';
import { useCol, upsert } from '../lib/store';
import { LIFE_AREAS } from '../lib/settings';
import { GOAL_TEMPLATES, goalMethod, goalQuarter, goalTargets, isLifeGoal, isPercentTarget, timesAWeek, type Reading } from '../lib/goals';
import { addStep, createFromTemplate } from '../lib/goalActions';
import { HABIT_COLORS } from '../lib/habits';
import { quarterBounds, quarterKey, saveTracker, useTrackers } from '../lib/trackers';
import { planningQuarter, shiftQuarter } from '../lib/weeks';
import { cn, uid } from '../lib/utils';
import type { Goal, GoalMethod, KeyResult, KeyResultSource, RhythmSource } from '../lib/types';

/** The buttons live in the dialog's footer, so they point at the form by id. */
export const GOAL_FORM = 'goal-form';

export const HORIZONS: { key: Goal['horizon']; label: string }[] = [
  { key: '1y', label: 'Within a year' },
  { key: '3y', label: 'In about 3 years' },
  { key: '10y', label: 'In about 10 years' },
];

const METHODS: { key: GoalMethod; label: string; hint: string; sample: Reading }[] = [
  { key: 'steps', label: 'Steps', hint: 'Tick things off a list', sample: { method: 'steps', done: 3, total: 5, pct: 0.6, words: '' } },
  { key: 'number', label: 'Number', hint: 'Get closer to a target', sample: { method: 'number', pct: 0.6, words: '' } },
  { key: 'rhythm', label: 'Rhythm', hint: 'Do it a few times a week', sample: { method: 'rhythm', done: 4, total: 5, pct: 0.8, words: '' } },
  { key: 'feeling', label: 'Feeling', hint: 'Notice how it is going', sample: { method: 'feeling', rating: 4, pct: 0.8, words: '' } },
];

interface TargetDraft {
  id: string;
  title: string;
  start: string;
  target: string;
  unit: string;
  source: KeyResultSource | 'new';
}
const blankTarget = (): TargetDraft => ({ id: uid(), title: '', start: '0', target: '', unit: '', source: 'manual' });
const toDraft = (k: KeyResult): TargetDraft => ({ id: k.id, title: k.title, start: String(k.start ?? 0), target: String(k.target), unit: k.unit ?? '', source: k.source ?? 'manual' });

export function GoalForm({ goal, onSaved }: { goal: Partial<Goal>; onSaved: (g: Goal, empty: boolean) => void }) {
  const goals = useCol('goals');
  const fresh = !goal.id;
  const life = !!goal.horizon && isLifeGoal(goal as Goal);

  const [title, setTitle] = useState(goal.title ?? '');
  const [why, setWhy] = useState(goal.why ?? '');
  const [notes, setNotes] = useState(goal.notes ?? '');
  const [method, setMethod] = useState<GoalMethod>(fresh ? (goal.method ?? 'steps') : goalMethod(goal as Goal));
  const [steps, setSteps] = useState('');
  const [targets, setTargets] = useState<TargetDraft[]>(() => (goal.keyResults?.length || (!fresh && goalMethod(goal as Goal) === 'number') ? goalTargets(goal as Goal).map(toDraft) : [blankTarget()]));
  const [numbers, setNumbers] = useState(!!goal.keyResults?.length); // life goals can go without
  const [perWeek, setPerWeek] = useState(goal.rhythm?.perWeek ?? 3);
  const [rhythmFrom, setRhythmFrom] = useState<RhythmSource | 'new'>(goal.rhythm?.source ?? 'manual');
  const [quarter, setQuarter] = useState((goal.id ? goalQuarter(goal as Goal) : goal.period) ?? planningQuarter());
  const [parentId, setParentId] = useState(goal.parentId ?? '');
  const [horizon, setHorizon] = useState<Goal['horizon']>(goal.horizon ?? 'quarter');
  const [area, setArea] = useState(goal.area ?? 'growth');
  const [busy, setBusy] = useState(false);

  const cur = quarterKey();
  const quarters = Array.from(new Set([quarter, cur, shiftQuarter(cur, 1)])).sort();
  const lifeGoals = goals.filter((g) => isLifeGoal(g) && g.id !== goal.id && (g.status === 'active' || g.id === goal.parentId));
  const setTarget = (i: number, p: Partial<TargetDraft>) => setTargets((all) => all.map((t, j) => (j === i ? { ...t, ...p } : t)));

  const save = async (e: FormEvent) => {
    e.preventDefault();
    const name = title.trim();
    if (!name || busy) return;
    setBusy(true);
    const id = goal.id ?? uid();

    let { keyResults, progress, rhythm } = goal;
    if (life ? numbers : method === 'number') {
      const plain = targets.length === 1 && isPercentTarget(targets[0].id) && targets[0].unit === '%' && Number(targets[0].target) === 100 && targets[0].source === 'manual';
      if (!plain) {
        keyResults = [];
        for (const t of targets) {
          const old = goal.keyResults?.find((k) => k.id === t.id);
          const start = Number(t.start) || 0;
          const label = t.title.trim();
          const unit = t.unit.trim() || undefined;
          const source: KeyResultSource =
            t.source === 'new' ? `tracker:${(await saveTracker({ name: label || name, unit, kind: 'delta', goalId: id, pinnedToday: false })).id}` : t.source;
          keyResults.push({
            id: t.id,
            title: label,
            start,
            target: Number(t.target) || 0,
            unit,
            source,
            current: old?.current ?? (isPercentTarget(t.id) ? (progress ?? start) : start),
            base: old?.source === source ? old.base : undefined,
          });
        }
      }
    } else if (life) keyResults = undefined;

    if (!life && method === 'rhythm') {
      let source = rhythmFrom;
      if (source === 'new') {
        const habit = await upsert('habits', { name, icon: '🔁', color: HABIT_COLORS[0], kind: 'build', ...(perWeek === 7 ? { frequency: 'daily' as const } : { frequency: 'weekly' as const, timesPerWeek: perWeek }), target: 1, order: Date.now() });
        source = `habit:${habit.id}`;
      }
      rhythm = { perWeek, source };
    }

    const saved = await upsert('goals', {
      ...goal,
      id,
      title: name,
      why: why.trim() || undefined,
      notes: notes.trim() || undefined,
      status: goal.status ?? 'active',
      parentId: parentId || undefined,
      area: life ? area : (goals.find((g) => g.id === parentId)?.area ?? area),
      keyResults,
      progress,
      rhythm,
      ...(life
        ? { horizon }
        : { method, horizon: 'quarter' as const, period: quarter, deadline: goal.period === quarter && goal.deadline ? goal.deadline : quarterBounds(quarter).endStr }),
    });
    const lines = method === 'steps' && fresh && !life ? steps.split('\n').map((s) => s.replace(/^[-*•\s]+/, '').trim()).filter(Boolean) : [];
    let order = Date.now();
    for (const line of lines) await addStep(id, line, order++);
    onSaved(saved, fresh && !life && method === 'steps' && !lines.length);
  };

  const numberFields = (
    <div className="space-y-5">
      {targets.map((t, i) => (
        <div key={t.id} className="space-y-3">
          {targets.length > 1 && (
            <div className="flex gap-2">
              <Input value={t.title} onChange={(e) => setTarget(i, { title: e.target.value })} placeholder="What is counted, like applications sent" aria-label="What is counted" />
              <IconBtn type="button" title="Remove this number" onClick={() => setTargets((all) => all.filter((x) => x.id !== t.id))}>
                <Trash2 size={16} />
              </IconBtn>
            </div>
          )}
          <div className="grid grid-cols-3 gap-3">
            <Field label="Start at">
              <Input type="number" step="any" inputMode="decimal" value={t.start} onChange={(e) => setTarget(i, { start: e.target.value })} />
            </Field>
            <Field label="Target">
              <Input type="number" step="any" inputMode="decimal" required value={t.target} onChange={(e) => setTarget(i, { target: e.target.value })} placeholder="2000" />
            </Field>
            <Field label="Unit">
              <Input value={t.unit} onChange={(e) => setTarget(i, { unit: e.target.value })} placeholder="$, kg, books" />
            </Field>
          </div>
          <Field label="Where the number comes from">
            <NumberSource value={t.source} onChange={(source) => setTarget(i, { source })} />
          </Field>
        </div>
      ))}
      <Button type="button" variant="ghost" size="sm" className="-ml-2.5" icon={<Plus size={14} />} onClick={() => setTargets((all) => [...all, blankTarget()])}>
        Add another number
      </Button>
    </div>
  );

  return (
    <form id={GOAL_FORM} onSubmit={(e) => void save(e)} className="space-y-6">
      <div className="space-y-3">
        <Input
          autoFocus={fresh}
          required
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={life ? 'Something big you want in your life' : 'What do you want to move forward?'}
          aria-label="Goal"
          className="!text-lg !font-semibold"
        />
        {fresh && !life && !title && (
          <div className="flex flex-wrap items-center gap-2 text-sm text-muted">
            Or start from
            {GOAL_TEMPLATES.map((t) => (
              <Button key={t.key} type="button" size="sm" disabled={busy} onClick={() => (setBusy(true), void createFromTemplate(t, quarter).then((g) => onSaved(g, false)))}>
                {t.emoji} {t.label}
              </Button>
            ))}
          </div>
        )}
      </div>

      {life ? (
        <>
          <Field label="Why it matters to you">
            <Textarea rows={2} value={why} onChange={(e) => setWhy(e.target.value)} className="!min-h-0" placeholder="Optional" />
          </Field>
          <div className="grid grid-cols-2 gap-3">
            <Field label="When">
              <Select value={horizon} onChange={(e) => setHorizon(e.target.value as Goal['horizon'])}>
                {HORIZONS.map((h) => (
                  <option key={h.key} value={h.key}>
                    {h.label}
                  </option>
                ))}
              </Select>
            </Field>
            <Field label="Part of life">
              <Select value={area} onChange={(e) => setArea(e.target.value)}>
                {LIFE_AREAS.map((a) => (
                  <option key={a.key} value={a.key}>
                    {a.label}
                  </option>
                ))}
              </Select>
            </Field>
          </div>
          {numbers ? (
            <div className="space-y-3">
              {numberFields}
              <Button type="button" variant="ghost" size="sm" className="-ml-2.5" onClick={() => setNumbers(false)}>
                Leave numbers out
              </Button>
            </div>
          ) : (
            <Button type="button" variant="ghost" size="sm" className="-ml-2.5" icon={<Plus size={14} />} onClick={() => setNumbers(true)}>
              Follow a number too
            </Button>
          )}
        </>
      ) : (
        <>
          <fieldset className="space-y-3">
            <legend className="text-sm font-medium text-muted mb-1.5">How do you want to see progress?</legend>
            <div role="radiogroup" aria-label="How to see progress" className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {METHODS.map((m) => (
                <button
                  key={m.key}
                  type="button"
                  role="radio"
                  aria-checked={method === m.key}
                  onClick={() => setMethod(m.key)}
                  className={cn('text-left p-3 rounded-xl border transition flex flex-col', method === m.key ? 'border-fg bg-surface-2' : 'border-line hover:border-muted')}
                >
                  <span className="font-semibold text-sm">{m.label}</span>
                  <span className="text-xs text-muted mt-0.5 mb-3">{m.hint}</span>
                  <span className="mt-auto h-3 flex items-center">
                    <GoalMeter reading={m.sample} className="w-full" />
                  </span>
                </button>
              ))}
            </div>
          </fieldset>

          {method === 'steps' &&
            (fresh ? (
              <Field label="Steps, one on each line">
                <Textarea rows={4} value={steps} onChange={(e) => setSteps(e.target.value)} placeholder={'You can also add them later'} />
              </Field>
            ) : (
              <p className="text-sm text-muted">Steps are added and ticked off on the goal itself. They show up in Tasks too.</p>
            ))}

          {method === 'number' && numberFields}

          {method === 'rhythm' && (
            <div className="space-y-4">
              <div className="space-y-1.5">
                <span className="text-sm font-medium text-muted">How often? {perWeek === 7 ? 'Every day' : timesAWeek(perWeek).replace(/^./, (c) => c.toUpperCase())}</span>
                <div role="radiogroup" aria-label="Times a week" className="grid grid-cols-7 gap-1.5">
                  {[1, 2, 3, 4, 5, 6, 7].map((n) => (
                    <button
                      key={n}
                      type="button"
                      role="radio"
                      aria-checked={perWeek === n}
                      onClick={() => setPerWeek(n)}
                      className={cn('py-2 rounded-xl text-sm border transition tabular-nums', perWeek === n ? 'grad-bg border-transparent font-semibold' : 'border-line bg-surface-2 text-muted hover:text-fg')}
                    >
                      {n}
                    </button>
                  ))}
                </div>
              </div>
              <Field label="How it gets counted">
                <RhythmFrom value={rhythmFrom} onChange={setRhythmFrom} />
              </Field>
            </div>
          )}

          {method === 'feeling' && <p className="text-sm text-muted">Once a week you pick a word: rough, shaky, okay, good or great. It suits things that do not fit in a number.</p>}

          <div className="grid sm:grid-cols-2 gap-3">
            <Field label="For">
              <Select value={quarter} onChange={(e) => setQuarter(e.target.value)}>
                {quarters.map((q) => (
                  <option key={q} value={q}>
                    {quarterBounds(q).label}
                    {q === cur ? ', this quarter' : q === shiftQuarter(cur, 1) ? ', next quarter' : ''}
                  </option>
                ))}
              </Select>
            </Field>
            {lifeGoals.length > 0 && (
              <Field label="Part of a life goal">
                <Select value={parentId} onChange={(e) => setParentId(e.target.value)}>
                  <option value="">None</option>
                  {lifeGoals.map((g) => (
                    <option key={g.id} value={g.id}>
                      {g.title}
                    </option>
                  ))}
                </Select>
              </Field>
            )}
          </div>
          <Field label="Why it matters to you">
            <Input value={why} onChange={(e) => setWhy(e.target.value)} placeholder="Optional" />
          </Field>
        </>
      )}

      {(!fresh || notes) && (
        <Field label="Notes and links">
          <Textarea rows={4} value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="Optional" />
        </Field>
      )}
    </form>
  );
}

function NumberSource({ value, onChange }: { value: KeyResultSource | 'new'; onChange: (v: KeyResultSource | 'new') => void }) {
  const trackers = useTrackers();
  const habits = useCol('habits').filter((h) => h.kind === 'build' && !h.archived);
  const known = ['manual', 'new', 'tasks', 'focusHours', 'metric:weight', 'metric:calories', 'metric:protein', ...trackers.map((t) => `tracker:${t.id}`), ...habits.map((h) => `habit:${h.id}`)];
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value as KeyResultSource | 'new')}>
      <option value="manual">I type it in</option>
      <optgroup label="From Track">
        {trackers.map((t) => (
          <option key={t.id} value={`tracker:${t.id}`}>
            {t.name}
          </option>
        ))}
        <option value="metric:weight">Weight</option>
        <option value="metric:calories">Calories, daily average</option>
        <option value="metric:protein">Protein, daily average</option>
        {habits.map((h) => (
          <option key={h.id} value={`habit:${h.id}`}>
            {h.name}, days done
          </option>
        ))}
        <option value="new">A new tracker with this name</option>
      </optgroup>
      <optgroup label="Counted from what you do">
        <option value="tasks">Tasks finished for this goal</option>
        <option value="focusHours">Focus hours on this goal</option>
      </optgroup>
      {!known.includes(value) && <option value={value}>{value === 'workouts' ? 'Workouts logged earlier' : 'Something that was removed'}</option>}
    </Select>
  );
}

function RhythmFrom({ value, onChange }: { value: RhythmSource | 'new'; onChange: (v: RhythmSource | 'new') => void }) {
  const trackers = useTrackers();
  const habits = useCol('habits').filter((h) => h.kind === 'build' && !h.archived);
  const known = ['manual', 'new', 'focus', ...trackers.map((t) => `tracker:${t.id}`), ...habits.map((h) => `habit:${h.id}`)];
  return (
    <Select value={value} onChange={(e) => onChange(e.target.value as RhythmSource | 'new')}>
      <option value="manual">I say how many times, once a week</option>
      <optgroup label="From Track">
        {habits.map((h) => (
          <option key={h.id} value={`habit:${h.id}`}>
            {h.name}
          </option>
        ))}
        {trackers.map((t) => (
          <option key={t.id} value={`tracker:${t.id}`}>
            {t.name}
          </option>
        ))}
        <option value="new">A new habit to tick off</option>
      </optgroup>
      <optgroup label="Counted from what you do">
        <option value="focus">Focus sessions on this goal</option>
      </optgroup>
      {!known.includes(value) && <option value={value}>Something that was removed</option>}
    </Select>
  );
}
