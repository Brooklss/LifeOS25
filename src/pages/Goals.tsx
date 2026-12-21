import { useState } from 'react';
import { format, differenceInCalendarDays } from 'date-fns';
import { Target, Plus, Trash2, ChevronRight, Check } from 'lucide-react';
import { useCol, upsert, patch } from '../lib/store';
import { LIFE_AREAS, areaOf } from '../lib/settings';
import { removeWithUndo } from '../lib/actions';
import { award } from '../lib/xp';
import { confetti } from '../lib/confetti';
import { cn, pd, uid } from '../lib/utils';
import { Card, PageHeader, Tabs, Button, Modal, Input, Textarea, Select, Field, ProgressBar, ProgressRing, Empty, Chip } from '../components/ui';
import type { Goal, KeyResult } from '../lib/types';

const HORIZONS: { key: Goal['horizon']; label: string }[] = [
  { key: '10y', label: '10 years' },
  { key: '3y', label: '3 years' },
  { key: '1y', label: 'This year' },
  { key: 'quarter', label: 'Quarter' },
  { key: 'month', label: 'Month' },
];

export function goalProgress(g: Goal, all: Goal[]): number {
  const kids = all.filter((x) => x.parentId === g.id && x.status !== 'dropped');
  if (g.status === 'done') return 1;
  if (g.keyResults?.length) return g.keyResults.reduce((s, k) => s + Math.min(1, k.target ? k.current / k.target : 0), 0) / g.keyResults.length;
  if (kids.length) return kids.reduce((s, k) => s + goalProgress(k, all), 0) / kids.length;
  return (g.progress ?? 0) / 100;
}

export default function Goals() {
  const goals = useCol('goals');
  const tasks = useCol('tasks');
  const [h, setH] = useState<'all' | Goal['horizon']>('all');
  const [editing, setEditing] = useState<Partial<Goal> | null>(null);
  const shown = goals.filter((g) => (h === 'all' ? !g.parentId || !goals.find((p) => p.id === g.parentId) : g.horizon === h)).filter((g) => g.status !== 'dropped');
  const active = goals.filter((g) => g.status === 'active');
  const done = goals.filter((g) => g.status === 'done');

  return (
    <div>
      <PageHeader
        icon={<Target size={20} />}
        title="Goals"
        subtitle="Vision → yearly goals → quarterly OKRs → projects → tasks. Progress rolls up automatically."
        actions={
          <Button variant="primary" icon={<Plus size={16} />} onClick={() => setEditing({ horizon: h === 'all' ? '1y' : h, area: 'growth', status: 'active', keyResults: [] })}>
            New goal
          </Button>
        }
      />
      <div className="grid grid-cols-3 gap-3 mb-5">
        <Card className="!p-4">
          <div className="text-xs text-muted">Active</div>
          <div className="text-2xl font-bold">{active.length}</div>
        </Card>
        <Card className="!p-4">
          <div className="text-xs text-muted">Achieved</div>
          <div className="text-2xl font-bold text-emerald-400">{done.length}</div>
        </Card>
        <Card className="!p-4">
          <div className="text-xs text-muted">Avg progress</div>
          <div className="text-2xl font-bold grad-text">{active.length ? Math.round((active.reduce((s, g) => s + goalProgress(g, goals), 0) / active.length) * 100) : 0}%</div>
        </Card>
      </div>
      <Tabs className="mb-5" value={h} onChange={setH} tabs={[{ key: 'all', label: 'Tree' }, ...HORIZONS]} />
      {shown.length ? (
        <div className="space-y-3">
          {shown.map((g) => (
            <GoalNode key={g.id} goal={g} all={goals} depth={0} tree={h === 'all'} taskCount={(id) => tasks.filter((t) => t.goalId === id).length} onEdit={setEditing} />
          ))}
        </div>
      ) : (
        <Card>
          <Empty icon="🎯" title="No goals here yet" body="Start with one yearly goal. Then break it into quarterly key results." action={<Button variant="primary" onClick={() => setEditing({ horizon: h === 'all' ? '1y' : h, area: 'growth', status: 'active', keyResults: [] })}>Create a goal</Button>} />
        </Card>
      )}
      <GoalEditor goal={editing} goals={goals} onClose={() => setEditing(null)} />
    </div>
  );
}

function GoalNode({ goal, all, depth, tree, onEdit, taskCount }: { goal: Goal; all: Goal[]; depth: number; tree: boolean; onEdit: (g: Goal) => void; taskCount: (id: string) => number }) {
  const [open, setOpen] = useState(true);
  const kids = tree ? all.filter((x) => x.parentId === goal.id && x.status !== 'dropped') : [];
  const p = goalProgress(goal, all);
  const area = areaOf(goal.area);
  const left = goal.deadline ? differenceInCalendarDays(pd(goal.deadline), new Date()) : null;
  const tc = taskCount(goal.id);
  return (
    <div style={{ marginLeft: depth ? 20 : 0 }} className={cn(depth > 0 && 'border-l border-line pl-3')}>
      <Card hover onClick={() => onEdit(goal)} className={cn('!p-4', goal.status === 'done' && 'opacity-70')}>
        <div className="flex items-center gap-4">
          {kids.length > 0 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setOpen(!open);
              }}
              className="text-muted"
              aria-label="Toggle children"
            >
              <ChevronRight size={16} className={cn('transition', open && 'rotate-90')} />
            </button>
          )}
          <ProgressRing value={p} size={52} stroke={6}>
            <span className="text-xs font-bold">{Math.round(p * 100)}%</span>
          </ProgressRing>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <span className={cn('font-semibold', goal.status === 'done' && 'line-through')}>{goal.title}</span>
              <Chip color={area.color}>
                {area.emoji} {area.label}
              </Chip>
              <Chip>{HORIZONS.find((x) => x.key === goal.horizon)?.label}</Chip>
              {goal.status === 'done' && <Chip color="#10b981">✓ Achieved</Chip>}
            </div>
            {goal.why && <div className="text-xs text-muted mt-0.5 truncate">Why: {goal.why}</div>}
            <div className="flex gap-3 text-[11px] text-muted mt-1">
              {left != null && <span className={cn(left < 0 && 'text-rose-400', left >= 0 && left < 14 && 'text-amber-400')}>{left < 0 ? `${-left}d overdue` : `${left}d left`}</span>}
              {goal.keyResults?.length ? <span>{goal.keyResults.length} key results</span> : null}
              {tc > 0 && <span>{tc} linked tasks</span>}
            </div>
          </div>
        </div>
        {goal.keyResults && goal.keyResults.length > 0 && (
          <div className="mt-3 space-y-2 pl-1" onClick={(e) => e.stopPropagation()}>
            {goal.keyResults.map((k) => (
              <KRRow key={k.id} kr={k} color={area.color} onChange={(nk) => void patch('goals', goal.id, { keyResults: goal.keyResults!.map((x) => (x.id === k.id ? nk : x)) })} />
            ))}
          </div>
        )}
      </Card>
      {open && kids.length > 0 && (
        <div className="mt-2 space-y-2">
          {kids.map((k) => (
            <GoalNode key={k.id} goal={k} all={all} depth={depth + 1} tree={tree} onEdit={onEdit} taskCount={taskCount} />
          ))}
        </div>
      )}
    </div>
  );
}

function KRRow({ kr, color, onChange }: { kr: KeyResult; color: string; onChange: (k: KeyResult) => void }) {
  const pct = kr.target ? kr.current / kr.target : 0;
  return (
    <div className="flex items-center gap-3 text-sm">
      <span className="flex-1 min-w-0 truncate">{kr.title}</span>
      <div className="w-32 hidden sm:block">
        <ProgressBar value={pct} color={color} height={6} />
      </div>
      <input
        type="number"
        value={kr.current}
        onChange={(e) => onChange({ ...kr, current: Number(e.target.value) })}
        className="w-16 bg-surface-2 border border-line rounded-lg px-2 py-0.5 text-right tabular-nums text-xs"
      />
      <span className="text-xs text-muted w-16 tabular-nums">
        / {kr.target} {kr.unit}
      </span>
    </div>
  );
}

function GoalEditor({ goal, goals, onClose }: { goal: Partial<Goal> | null; goals: Goal[]; onClose: () => void }) {
  const [g, setG] = useState<Partial<Goal>>({});
  const [lastId, setLastId] = useState<string | undefined>('__none');
  if (goal && (goal.id ?? 'new') !== lastId) {
    setG(goal);
    setLastId(goal.id ?? 'new');
  }
  if (!goal && lastId !== '__none') setLastId('__none');
  const set = (p: Partial<Goal>) => setG({ ...g, ...p });
  const krs = g.keyResults ?? [];
  const save = async () => {
    if (!g.title?.trim()) return;
    const wasDone = goal?.status === 'done';
    await upsert('goals', { ...g, title: g.title.trim() } as Goal);
    if (g.status === 'done' && !wasDone) {
      confetti(2);
      await award(100, `Goal achieved: ${g.title}`, 'wisdom');
    } else if (!goal?.id) await award(10, 'Set a goal', 'wisdom');
    onClose();
  };
  return (
    <Modal
      open={!!goal}
      onClose={onClose}
      title={goal?.id ? 'Edit goal' : 'New goal'}
      size="lg"
      footer={
        <>
          {goal?.id && (
            <Button
              variant="danger"
              icon={<Trash2 size={15} />}
              onClick={() => {
                void removeWithUndo('goals', goal as Goal, 'goal');
                onClose();
              }}
            >
              Delete
            </Button>
          )}
          <div className="flex-1" />
          {goal?.id && g.status !== 'done' && (
            <Button icon={<Check size={15} />} onClick={() => setG({ ...g, status: 'done' })}>
              Mark achieved
            </Button>
          )}
          <Button variant="primary" onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input autoFocus value={g.title ?? ''} onChange={(e) => set({ title: e.target.value })} placeholder="Run a marathon / Launch my business / …" className="!text-lg font-semibold" />
        <Field label="Why does this matter?" hint="Goals tied to a deep 'why' survive hard weeks.">
          <Textarea rows={2} value={g.why ?? ''} onChange={(e) => set({ why: e.target.value })} />
        </Field>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
          <Field label="Area">
            <Select value={g.area} onChange={(e) => set({ area: e.target.value })}>
              {LIFE_AREAS.map((a) => (
                <option key={a.key} value={a.key}>
                  {a.emoji} {a.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Horizon">
            <Select value={g.horizon} onChange={(e) => set({ horizon: e.target.value as Goal['horizon'] })}>
              {HORIZONS.map((h) => (
                <option key={h.key} value={h.key}>
                  {h.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Parent goal">
            <Select value={g.parentId ?? ''} onChange={(e) => set({ parentId: e.target.value || undefined })}>
              <option value="">None</option>
              {goals.filter((x) => x.id !== g.id).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Deadline">
            <Input type="date" value={g.deadline ?? ''} onChange={(e) => set({ deadline: e.target.value || undefined })} />
          </Field>
        </div>
        <div>
          <div className="flex items-center justify-between mb-2">
            <span className="text-xs font-medium text-muted uppercase tracking-wide">Key results (OKR)</span>
            <Button size="sm" variant="soft" icon={<Plus size={13} />} onClick={() => set({ keyResults: [...krs, { id: uid(), title: '', current: 0, target: 10 }] })}>
              Add KR
            </Button>
          </div>
          <div className="space-y-2">
            {krs.map((k, i) => (
              <div key={k.id} className="flex gap-2 items-center">
                <Input value={k.title} placeholder="Measurable result" onChange={(e) => set({ keyResults: krs.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })} />
                <Input type="number" value={k.current} className="!w-20" onChange={(e) => set({ keyResults: krs.map((x, j) => (j === i ? { ...x, current: Number(e.target.value) } : x)) })} />
                <span className="text-muted">/</span>
                <Input type="number" value={k.target} className="!w-20" onChange={(e) => set({ keyResults: krs.map((x, j) => (j === i ? { ...x, target: Number(e.target.value) } : x)) })} />
                <Input value={k.unit ?? ''} placeholder="unit" className="!w-20" onChange={(e) => set({ keyResults: krs.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)) })} />
                <button onClick={() => set({ keyResults: krs.filter((_, j) => j !== i) })} className="text-muted hover:text-rose-400" aria-label="Remove key result">
                  <Trash2 size={15} />
                </button>
              </div>
            ))}
            {!krs.length && (
              <Field label={`Manual progress: ${g.progress ?? 0}%`}>
                <input type="range" min={0} max={100} value={g.progress ?? 0} onChange={(e) => set({ progress: Number(e.target.value) })} className="w-full" />
              </Field>
            )}
          </div>
        </div>
        {goal?.createdAt && <div className="text-xs text-faint">Created {format(goal.createdAt, 'MMM d, yyyy')}</div>}
      </div>
    </Modal>
  );
}
