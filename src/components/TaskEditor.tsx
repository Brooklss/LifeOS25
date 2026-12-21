import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Calendar, Clock, Flag, Hash, AtSign, Repeat, Hourglass, Trash2, Plus, Sparkles } from 'lucide-react';
import { Modal, Button, Input, Textarea, Select, Field, Chip, CheckCircle } from './ui';
import { parseTask, describeRecurrence } from '../lib/nlp';
import { upsert, useCol, patch } from '../lib/store';
import { completeTask, removeWithUndo } from '../lib/actions';
import { toast } from '../lib/bus';
import { cn, todayStr } from '../lib/utils';
import type { Priority, Task } from '../lib/types';

export const PRIORITY_COLORS: Record<Priority, string> = { 1: '#ef4444', 2: '#f59e0b', 3: 'var(--muted)', 4: 'var(--faint)' };

/** Natural language quick add. */
export function QuickAdd({ open, onClose, defaults, initialText }: { open: boolean; onClose: () => void; defaults?: Partial<Task>; initialText?: string }) {
  const [text, setText] = useState('');
  const projects = useCol('projects');
  const goals = useCol('goals').filter((g) => g.status === 'active');
  const [projectId, setProjectId] = useState<string>('');
  const [goalId, setGoalId] = useState<string>('');
  const parsed = useMemo(() => parseTask(text), [text]);
  useEffect(() => {
    if (open) {
      setText(initialText ?? '');
      setProjectId(defaults?.projectId ?? '');
      setGoalId(defaults?.goalId ?? '');
    }
  }, [open, defaults?.projectId, defaults?.goalId, initialText]);

  const save = async (keepOpen = false) => {
    if (!parsed.title) return;
    await upsert('tasks', {
      title: parsed.title,
      status: 'todo',
      priority: parsed.priority,
      due: parsed.due ?? defaults?.due,
      dueTime: parsed.dueTime,
      tags: parsed.tags,
      context: parsed.context,
      estimate: parsed.estimate,
      recurrence: parsed.recurrence,
      frog: parsed.frog,
      list: parsed.due || defaults?.due || projectId || goalId ? 'next' : (defaults?.list ?? 'inbox'),
      projectId: projectId || undefined,
      goalId: goalId || undefined,
      parentId: defaults?.parentId,
      order: Date.now(),
    });
    toast('Task added', parsed.title, 'success');
    setText('');
    if (!keepOpen) onClose();
  };

  return (
    <Modal open={open} onClose={onClose} title="Quick add" size="lg">
      <div className="space-y-3">
        <Input
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void save(e.shiftKey);
          }}
          placeholder="e.g. Ship landing page tomorrow 3pm #work @computer !1 90m"
          className="!text-base !py-3"
        />
        <div className="flex flex-wrap gap-1.5 min-h-[26px]">
          {parsed.due && (
            <Chip>
              <Calendar size={12} /> {parsed.due === todayStr() ? 'Today' : format(new Date(parsed.due + 'T00:00'), 'EEE, MMM d')}
            </Chip>
          )}
          {parsed.dueTime && (
            <Chip>
              <Clock size={12} /> {parsed.dueTime}
            </Chip>
          )}
          {parsed.priority < 4 && (
            <Chip color={PRIORITY_COLORS[parsed.priority]}>
              <Flag size={12} /> P{parsed.priority}
            </Chip>
          )}
          {parsed.tags.map((t) => (
            <Chip key={t}>
              <Hash size={12} />
              {t}
            </Chip>
          ))}
          {parsed.context && (
            <Chip>
              <AtSign size={12} />
              {parsed.context}
            </Chip>
          )}
          {parsed.recurrence && (
            <Chip>
              <Repeat size={12} /> {describeRecurrence(parsed.recurrence)}
            </Chip>
          )}
          {parsed.estimate && (
            <Chip>
              <Hourglass size={12} /> {parsed.estimate}m
            </Chip>
          )}
          {parsed.frog && <Chip>🐸 Frog</Chip>}
        </div>
        <div className="grid grid-cols-1 sm:grid-cols-[1fr_1fr_auto] gap-2">
          <Select value={goalId} onChange={(e) => setGoalId(e.target.value)}>
            <option value="">No goal</option>
            {goals.map((g) => (
              <option key={g.id} value={g.id}>
                {g.title}
              </option>
            ))}
          </Select>
          <Select value={projectId} onChange={(e) => setProjectId(e.target.value)}>
            <option value="">No project</option>
            {projects.filter((p) => p.status !== 'done').map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </Select>
          <Button variant="primary" onClick={() => void save()} disabled={!parsed.title} icon={<Plus size={16} />}>
            Add
          </Button>
        </div>
        <p className="text-xs text-faint flex items-start gap-1.5">
          <Sparkles size={12} className="mt-0.5 shrink-0" />
          Understands: today, tomorrow, fri, dec 25, in 3 days, 5pm, every mon,wed, daily, #tag, @context, !1–!4, 30m/2h, frog. Shift+Enter adds another.
        </p>
      </div>
    </Modal>
  );
}

/** Full task editor sheet. */
export function TaskEditor({ task, onClose }: { task: Task | null; onClose: () => void }) {
  const [t, setT] = useState<Task | null>(task);
  const projects = useCol('projects');
  const goals = useCol('goals');
  const allTasks = useCol('tasks');
  const [sub, setSub] = useState('');
  useEffect(() => setT(task), [task]);
  if (!t) return <Modal open={false} onClose={onClose}>{null}</Modal>;
  const subtasks = allTasks.filter((x) => x.parentId === t.id).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
  const set = (p: Partial<Task>) => setT({ ...t, ...p });
  const save = async () => {
    await patch('tasks', t.id, t);
    onClose();
  };
  return (
    <Modal
      open={!!task}
      onClose={() => void save()}
      title="Edit task"
      size="lg"
      footer={
        <>
          <Button
            variant="danger"
            icon={<Trash2 size={15} />}
            onClick={() => {
              void removeWithUndo('tasks', t, 'task');
              onClose();
            }}
          >
            Delete
          </Button>
          <div className="flex-1" />
          <Button variant="primary" onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input value={t.title} onChange={(e) => set({ title: e.target.value })} className="!text-lg font-semibold" />
        <Textarea value={t.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} placeholder="Notes (markdown supported)" rows={3} />
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
          <Field label="Due date">
            <Input type="date" value={t.due ?? ''} onChange={(e) => set({ due: e.target.value || undefined })} />
          </Field>
          <Field label="Time">
            <Input type="time" value={t.dueTime ?? ''} onChange={(e) => set({ dueTime: e.target.value || undefined })} />
          </Field>
          <Field label="Priority">
            <Select value={t.priority} onChange={(e) => set({ priority: Number(e.target.value) as Priority })}>
              <option value={1}>P1 — Critical</option>
              <option value={2}>P2 — High</option>
              <option value={3}>P3 — Medium</option>
              <option value={4}>P4 — Low</option>
            </Select>
          </Field>
          <Field label="Project">
            <Select value={t.projectId ?? ''} onChange={(e) => set({ projectId: e.target.value || undefined })}>
              <option value="">None</option>
              {projects.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Goal">
            <Select value={t.goalId ?? ''} onChange={(e) => set({ goalId: e.target.value || undefined })}>
              <option value="">None</option>
              {goals.filter((g) => g.status === 'active').map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="GTD list">
            <Select value={t.list ?? 'inbox'} onChange={(e) => set({ list: e.target.value as Task['list'] })}>
              <option value="inbox">Inbox</option>
              <option value="next">Next action</option>
              <option value="waiting">Waiting for</option>
              <option value="someday">Someday / maybe</option>
            </Select>
          </Field>
          <Field label="Estimate (min)">
            <Input type="number" min={0} value={t.estimate ?? ''} onChange={(e) => set({ estimate: e.target.value ? Number(e.target.value) : undefined })} />
          </Field>
          <Field label="Actual (min)">
            <Input type="number" min={0} value={t.actual ?? ''} onChange={(e) => set({ actual: e.target.value ? Number(e.target.value) : undefined })} />
          </Field>
          <Field label="Repeat">
            <Select value={t.recurrence ?? ''} onChange={(e) => set({ recurrence: e.target.value || undefined })}>
              <option value="">Never</option>
              <option value="daily">Daily</option>
              <option value="weekdays">Weekdays</option>
              <option value={`weekly:${new Date(t.due ?? Date.now()).getDay()}`}>Weekly</option>
              <option value="monthly">Monthly</option>
              {t.recurrence && !['daily', 'weekdays', 'monthly'].includes(t.recurrence) && !t.recurrence.startsWith('weekly:' + new Date(t.due ?? Date.now()).getDay()) && (
                <option value={t.recurrence}>{describeRecurrence(t.recurrence)}</option>
              )}
            </Select>
          </Field>
          <Field label="Context">
            <Input value={t.context ?? ''} onChange={(e) => set({ context: e.target.value || undefined })} placeholder="computer, phone…" />
          </Field>
          <Field label="Tags">
            <Input value={(t.tags ?? []).join(', ')} onChange={(e) => set({ tags: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} placeholder="work, deep" />
          </Field>
          {t.list === 'waiting' && (
            <Field label="Waiting for">
              <Input value={t.waitingFor ?? ''} onChange={(e) => set({ waitingFor: e.target.value })} />
            </Field>
          )}
        </div>
        <div className="flex flex-wrap gap-2">
          <Chip active={!!t.urgent} onClick={() => set({ urgent: !t.urgent })}>
            ⚡ Urgent
          </Chip>
          <Chip active={!!t.important} onClick={() => set({ important: !t.important })}>
            ⭐ Important
          </Chip>
          <Chip active={!!t.frog} onClick={() => set({ frog: !t.frog })}>
            🐸 Eat the frog
          </Chip>
          <Chip active={t.mit === todayStr()} onClick={() => set({ mit: t.mit === todayStr() ? undefined : todayStr() })}>
            🎯 Today&apos;s MIT
          </Chip>
        </div>
        <div>
          <div className="text-xs font-medium text-muted uppercase tracking-wide mb-2">Subtasks</div>
          <div className="space-y-1.5">
            {subtasks.map((s) => (
              <div key={s.id} className="flex items-center gap-2.5 px-2 py-1.5 rounded-xl bg-surface-2">
                <CheckCircle size={20} checked={s.status === 'done'} onClick={() => void completeTask(s)} />
                <span className={cn('text-sm flex-1', s.status === 'done' && 'line-through text-muted')}>{s.title}</span>
              </div>
            ))}
            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!sub.trim()) return;
                void upsert('tasks', { title: sub.trim(), parentId: t.id, status: 'todo', priority: 4, projectId: t.projectId, list: 'next', order: Date.now() });
                setSub('');
              }}
            >
              <Input value={sub} onChange={(e) => setSub(e.target.value)} placeholder="+ Add subtask" className="!py-1.5 text-sm" />
            </form>
          </div>
        </div>
        {(t.completions ?? 0) > 0 && <div className="text-xs text-muted">Completed {t.completions} times</div>}
      </div>
    </Modal>
  );
}
