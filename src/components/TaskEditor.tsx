import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Calendar, Clock, Flag, Hash, AtSign, Repeat, Hourglass, Trash2 } from 'lucide-react';
import { Modal, Button, Input, Textarea, Select, Field, Chip, CheckCircle } from './ui';
import { parseTask, describeRecurrence } from '../lib/nlp';
import { upsert, useCol, patch } from '../lib/store';
import { completeTask, removeWithUndo } from '../lib/actions';
import { isLifeGoal } from '../lib/goals';
import { toast } from '../lib/bus';
import { cn, todayStr } from '../lib/utils';
import type { Priority, Task } from '../lib/types';

export const PRIORITY_COLORS: Record<Priority, string> = { 1: '#ef4444', 2: '#f59e0b', 3: 'var(--muted)', 4: 'var(--faint)' };

/** Natural language quick add. */
export function QuickAdd({ open, onClose, defaults, initialText }: { open: boolean; onClose: () => void; defaults?: Partial<Task>; initialText?: string }) {
  const [text, setText] = useState('');
  const current = useCol('projects').filter((p) => p.status !== 'done' && !p.template);
  const goals = useCol('goals').filter((g) => g.status === 'active' && !isLifeGoal(g));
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
    <Modal open={open} onClose={onClose} title="Add a task" size="lg">
      <div className="space-y-3">
        <Input
          autoFocus
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter') void save(e.shiftKey);
          }}
          placeholder="Call home friday 5pm"
          className="!text-base !py-3"
        />
        <div className="flex flex-wrap gap-1.5 empty:hidden">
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
        <div className="flex flex-wrap sm:flex-nowrap gap-2">
          {goals.length > 0 && (
            <Select value={goalId} onChange={(e) => setGoalId(e.target.value)} aria-label="Goal">
              <option value="">No goal</option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </Select>
          )}
          {current.length > 0 && (
            <Select value={projectId} onChange={(e) => setProjectId(e.target.value)} aria-label="Project">
              <option value="">No project</option>
              {current.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </Select>
          )}
          <Button variant="primary" className="ml-auto" onClick={() => void save()} disabled={!parsed.title}>
            Add
          </Button>
        </div>
        <p className="text-sm text-muted">Days, times, repeats and lengths work in plain words: tomorrow, dec 25, every mon, 30m. Also #tag, @place and !1 to !4.</p>
      </div>
    </Modal>
  );
}

/** Anything set beyond the basics, so a task never hides what it carries. */
const hasExtras = (t: Task) => !!(t.dueTime || t.recurrence || t.priority < 4 || t.projectId || t.tags?.length || t.context || t.estimate || t.actual || t.urgent || t.important || t.frog || t.mit === todayStr() || t.list === 'waiting' || t.list === 'someday');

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
            variant="ghost"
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
        <Input value={t.title} onChange={(e) => set({ title: e.target.value })} className="!text-lg font-semibold" aria-label="Task" />
        <div className="grid sm:grid-cols-2 gap-3">
          <Field label="Day">
            <Input type="date" value={t.due ?? ''} onChange={(e) => set({ due: e.target.value || undefined })} />
          </Field>
          <Field label="Goal">
            <Select value={t.goalId ?? ''} onChange={(e) => set({ goalId: e.target.value || undefined })}>
              <option value="">None</option>
              {goals
                .filter((g) => g.id === t.goalId || (g.status === 'active' && !isLifeGoal(g)))
                .map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
            </Select>
          </Field>
        </div>
        <Textarea value={t.notes ?? ''} onChange={(e) => set({ notes: e.target.value })} placeholder="Notes" aria-label="Notes" rows={2} />
        <div className="space-y-1.5">
          {subtasks.map((s) => (
            <label key={s.id} className="flex items-center gap-2.5 py-1 cursor-pointer">
              <CheckCircle size={20} checked={s.status === 'done'} onClick={() => void completeTask(s)} />
              <span className={cn('text-sm flex-1', s.status === 'done' && 'line-through text-muted')}>{s.title}</span>
            </label>
          ))}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (!sub.trim()) return;
              void upsert('tasks', { title: sub.trim(), parentId: t.id, status: 'todo', priority: 4, projectId: t.projectId, list: 'next', order: Date.now() });
              setSub('');
            }}
          >
            <Input value={sub} onChange={(e) => setSub(e.target.value)} placeholder="Add a smaller step" aria-label="Add a smaller step" />
          </form>
        </div>
        <details open={hasExtras(task ?? t)} className="group/more">
          <summary className="text-sm text-muted hover:text-fg cursor-pointer py-1 w-max">More options</summary>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3 mt-3">
            <Field label="Time">
              <Input type="time" value={t.dueTime ?? ''} onChange={(e) => set({ dueTime: e.target.value || undefined })} />
            </Field>
            <Field label="Repeat">
              <Select value={t.recurrence ?? ''} onChange={(e) => set({ recurrence: e.target.value || undefined })}>
                <option value="">Never</option>
                <option value="daily">Every day</option>
                <option value="weekdays">Weekdays</option>
                <option value={`weekly:${new Date(t.due ?? Date.now()).getDay()}`}>Every week</option>
                <option value="monthly">Every month</option>
                {t.recurrence && !['daily', 'weekdays', 'monthly'].includes(t.recurrence) && !t.recurrence.startsWith('weekly:' + new Date(t.due ?? Date.now()).getDay()) && (
                  <option value={t.recurrence}>{describeRecurrence(t.recurrence)}</option>
                )}
              </Select>
            </Field>
            <Field label="Priority">
              <Select value={t.priority} onChange={(e) => set({ priority: Number(e.target.value) as Priority })}>
                <option value={1}>Highest</option>
                <option value={2}>High</option>
                <option value={3}>Medium</option>
                <option value={4}>Normal</option>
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
            <Field label="List">
              <Select value={t.list ?? 'inbox'} onChange={(e) => set({ list: e.target.value as Task['list'] })}>
                <option value="inbox">Inbox</option>
                <option value="next">Next actions</option>
                <option value="waiting">Waiting for</option>
                <option value="someday">Someday</option>
              </Select>
            </Field>
            {t.list === 'waiting' && (
              <Field label="Waiting for">
                <Input value={t.waitingFor ?? ''} onChange={(e) => set({ waitingFor: e.target.value })} />
              </Field>
            )}
            <Field label="Tags">
              <Input value={(t.tags ?? []).join(', ')} onChange={(e) => set({ tags: e.target.value.split(',').map((x) => x.trim()).filter(Boolean) })} placeholder="work, deep" />
            </Field>
            <Field label="Place">
              <Input value={t.context ?? ''} onChange={(e) => set({ context: e.target.value || undefined })} placeholder="computer, phone" />
            </Field>
            <Field label="Planned minutes">
              <Input type="number" min={0} value={t.estimate ?? ''} onChange={(e) => set({ estimate: e.target.value ? Number(e.target.value) : undefined })} />
            </Field>
            <Field label="Actual minutes">
              <Input type="number" min={0} value={t.actual ?? ''} onChange={(e) => set({ actual: e.target.value ? Number(e.target.value) : undefined })} />
            </Field>
          </div>
          <div className="flex flex-wrap gap-2 mt-3">
            <Chip active={!!t.urgent} onClick={() => set({ urgent: !t.urgent })}>
              Urgent
            </Chip>
            <Chip active={!!t.important} onClick={() => set({ important: !t.important })}>
              Important
            </Chip>
            <Chip active={t.mit === todayStr()} onClick={() => set({ mit: t.mit === todayStr() ? undefined : todayStr() })}>
              Matters most today
            </Chip>
            <Chip active={!!t.frog} onClick={() => set({ frog: !t.frog })}>
              Do it first
            </Chip>
          </div>
        </details>
        {(t.completions ?? 0) > 0 && <div className="text-sm text-muted">Done {t.completions === 1 ? 'once' : `${t.completions} times`}</div>}
      </div>
    </Modal>
  );
}
