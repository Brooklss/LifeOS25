import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { addDays, format } from 'date-fns';
import { ChevronDown, Copy, Plus, Trash2, X } from 'lucide-react';
import { useCol, upsert, patch } from '../lib/store';
import { completeTask, removeWithUndo } from '../lib/actions';
import { toast } from '../lib/bus';
import { parseTask } from '../lib/nlp';
import { dayLabel } from '../lib/weeks';
import { cn, dstr, pd, todayStr } from '../lib/utils';
import { HABIT_COLORS } from '../lib/habits';
import { Card, Tabs, Button, IconBtn, Modal, Input, Field, Select, ColorPicker, Textarea, Toggle } from '../components/ui';
import { TaskItem } from '../components/TaskItem';
import { TaskEditor } from '../components/TaskEditor';
import type { Project, Task } from '../lib/types';

type Tab = 'today' | 'upcoming' | 'anytime' | 'done';
type Filter = Tab | 'inbox' | 'next' | 'waiting' | 'someday' | 'all' | `p:${string}` | `t:${string}` | `c:${string}`;
type View = 'list' | 'board' | 'matrix' | 'timeline';

const TABS: { key: Tab; label: string }[] = [
  { key: 'today', label: 'Today' },
  { key: 'upcoming', label: 'Soon' },
  { key: 'anytime', label: 'Anytime' },
  { key: 'done', label: 'Done' },
];
const LISTS: { key: Filter; label: string }[] = [
  { key: 'inbox', label: 'Inbox' },
  { key: 'next', label: 'Next actions' },
  { key: 'waiting', label: 'Waiting for' },
  { key: 'someday', label: 'Someday' },
  { key: 'all', label: 'Everything open' },
];
const VIEWS: { key: View; label: string }[] = [
  { key: 'list', label: 'List' },
  { key: 'board', label: 'Board' },
  { key: 'matrix', label: 'Urgent and important' },
  { key: 'timeline', label: 'Next 14 days' },
];
const EMPTY: Partial<Record<Filter, string>> = { today: 'Nothing for today', upcoming: 'Nothing with a date coming up', anytime: 'Nothing without a date', done: 'Nothing ticked off yet' };

const isUrgent = (t: Task) => t.urgent || (!!t.due && t.due <= dstr(addDays(new Date(), 2)));
const isImportant = (t: Task) => t.important || t.priority <= 2 || !!t.frog;

export default function Tasks() {
  const tasks = useCol('tasks');
  const projects = useCol('projects');
  const goals = useCol('goals');
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>('today');
  const [view, setView] = useState<View>('list');
  const [more, setMore] = useState(false);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<Task | null>(null);
  const [projEdit, setProjEdit] = useState<Partial<Project> | null>(null);
  const today = todayStr();

  useEffect(() => {
    const id = params.get('open');
    if (id) {
      const t = tasks.find((x) => x.id === id);
      if (t) {
        setEditing(t);
        params.delete('open');
        setParams(params, { replace: true });
      }
    }
  }, [params, tasks, setParams]);

  const top = tasks.filter((t) => !t.parentId);
  const open = top.filter((t) => t.status !== 'done');
  const goalOf = (t: Task) => goals.find((g) => g.id === t.goalId);
  const tags = Array.from(new Set(top.flatMap((t) => t.tags ?? []))).sort();
  const contexts = Array.from(new Set(top.map((t) => t.context).filter(Boolean) as string[])).sort();
  const current = projects.filter((p) => p.status !== 'done' && !p.template);

  const shown = useMemo(() => {
    let list: Task[];
    if (filter === 'done') return top.filter((t) => t.status === 'done').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
    if (filter === 'today') list = open.filter((t) => (t.due && t.due <= today) || t.mit === today);
    else if (filter === 'upcoming') list = open.filter((t) => t.due && t.due > today);
    // steps of goals that are over stay findable under "Everything open", but stop asking for attention
    else if (filter === 'anytime') list = open.filter((t) => !t.due && t.mit !== today && t.list !== 'someday' && t.list !== 'waiting' && (goalOf(t)?.status ?? 'active') === 'active');
    else if (filter === 'inbox') list = open.filter((t) => (t.list ?? 'inbox') === 'inbox' && !t.due && !t.projectId);
    else if (filter === 'next' || filter === 'waiting' || filter === 'someday') list = open.filter((t) => t.list === filter);
    else if (filter.startsWith('p:')) list = top.filter((t) => t.projectId === filter.slice(2) && (view !== 'list' || t.status !== 'done'));
    else if (filter.startsWith('t:')) list = open.filter((t) => t.tags?.includes(filter.slice(2)));
    else if (filter.startsWith('c:')) list = open.filter((t) => t.context === filter.slice(2));
    else list = open;
    return [...list].sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.priority - b.priority || (a.order ?? 0) - (b.order ?? 0));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filter, tasks, goals, today, view]);

  const project = filter.startsWith('p:') ? projects.find((p) => p.id === filter.slice(2)) : undefined;
  const isTab = TABS.some((t) => t.key === filter);
  const name = project?.name ?? LISTS.find((l) => l.key === filter)?.label ?? (filter.startsWith('t:') ? `#${filter.slice(2)}` : `@${filter.slice(2)}`);

  const subCount = (id: string) => tasks.filter((x) => x.parentId === id && x.status !== 'done').length;
  const projOf = (t: Task) => projects.find((p) => p.id === t.projectId);

  /** Goes where you are looking: today, this project, this tag. Dates and tags in the text win. */
  const add = async (e: React.FormEvent) => {
    e.preventDefault();
    const p = parseTask(text);
    if (!p.title) return;
    setText('');
    const list = filter === 'waiting' || filter === 'someday' ? filter : 'next';
    const due = p.due ?? (filter === 'today' ? today : undefined);
    const tag = filter.startsWith('t:') ? [filter.slice(2)] : [];
    await upsert('tasks', { ...p, due, tags: Array.from(new Set([...p.tags, ...tag])), context: p.context ?? (filter.startsWith('c:') ? filter.slice(2) : undefined), projectId: project?.id, status: 'todo', list, order: Date.now() });
    if (filter === 'done') setFilter(due ? 'upcoming' : 'anytime');
    else if (due && due > today && filter !== 'upcoming') toast(p.title, `On the list for ${dayLabel(due)}`, 'success');
  };

  const pick = (label: string, on: boolean, go: () => void) => (
    <button key={label} onClick={go} aria-pressed={on} className={cn('px-3 py-1.5 rounded-xl text-sm border transition', on ? 'grad-bg border-transparent font-medium' : 'border-line bg-surface-2 text-muted hover:text-fg')}>
      {label}
    </button>
  );
  const go = (f: Filter) => () => setFilter(filter === f ? 'today' : f);

  return (
    <div className="max-w-3xl mx-auto space-y-4">
      <h1 className="text-3xl font-bold tracking-tight">Tasks</h1>
      <form onSubmit={(e) => void add(e)}>
        <Input value={text} onChange={(e) => setText(e.target.value)} placeholder={filter === 'today' ? 'Add something for today, or write a day: call home friday 5pm' : 'Add a task, with a day if it has one'} aria-label="Add a task" enterKeyHint="done" className="!py-3" />
      </form>
      <div className="flex items-center justify-between gap-1">
        <Tabs value={filter as Tab} onChange={setFilter} tabs={TABS} />
        <Button variant="ghost" className="!px-2 sm:!px-3.5" onClick={() => setMore(!more)} aria-expanded={more}>
          More <ChevronDown size={15} className={cn('transition-transform', more && 'rotate-180')} />
        </Button>
      </div>

      {more && (
        <Card className="space-y-4">
          <Group label="Lists">{LISTS.map((l) => pick(l.label, filter === l.key, go(l.key)))}</Group>
          <Group label="Projects">
            {current.map((p) => pick(p.name, filter === `p:${p.id}`, go(`p:${p.id}`)))}
            <Button variant="ghost" size="sm" className="!text-sm" icon={<Plus size={14} />} onClick={() => setProjEdit({ color: HABIT_COLORS[projects.length % HABIT_COLORS.length], status: 'active' })}>
              New project
            </Button>
          </Group>
          {tags.length + contexts.length > 0 && (
            <Group label="Tags">
              {tags.map((t) => pick(`#${t}`, filter === `t:${t}`, go(`t:${t}`)))}
              {contexts.map((c) => pick(`@${c}`, filter === `c:${c}`, go(`c:${c}`)))}
            </Group>
          )}
          <Group label="Show as">{VIEWS.map((v) => pick(v.label, view === v.key, () => setView(v.key)))}</Group>
        </Card>
      )}

      {!isTab && (
        <div className="flex items-center gap-1">
          <h2 className="text-xl font-semibold min-w-0 break-words">{name}</h2>
          <IconBtn title="Back to today" onClick={() => setFilter('today')}>
            <X size={16} />
          </IconBtn>
          {project && (
            <Button size="sm" variant="ghost" className="!text-sm ml-auto" onClick={() => setProjEdit(project)}>
              Edit project
            </Button>
          )}
        </div>
      )}

      {view === 'list' && <ListView groups={group(filter, shown, goalOf)} empty={EMPTY[filter] ?? 'Nothing here'} projOf={projOf} subCount={subCount} onOpen={setEditing} />}
      {view === 'board' && <BoardView tasks={filter === 'done' ? shown : [...shown, ...(filter.startsWith('p:') ? [] : top.filter((t) => t.status === 'done' && t.completedAt && Date.now() - t.completedAt < 86400000 * 2))]} onOpen={setEditing} projOf={projOf} />}
      {view === 'matrix' && <MatrixView tasks={shown.filter((t) => t.status !== 'done')} onOpen={setEditing} />}
      {view === 'timeline' && <TimelineView tasks={open} onOpen={setEditing} projOf={projOf} />}

      <TaskEditor task={editing} onClose={() => setEditing(null)} />
      <ProjectEditor project={projEdit} onClose={() => setProjEdit(null)} onOpen={(id) => setFilter(`p:${id}`)} />
    </div>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="sm:grid sm:grid-cols-[6rem_1fr] gap-3">
      <div className="text-sm text-muted sm:pt-1.5 mb-1.5 sm:mb-0">{label}</div>
      <div className="flex flex-wrap gap-1.5">{children}</div>
    </div>
  );
}

interface TaskGroup {
  key: string;
  label?: string;
  tasks: Task[];
}

/** Coming up by day, Anytime by goal, Done by the day it got done. Everything else is one list. */
function group(filter: Filter, tasks: Task[], goalOf: (t: Task) => { id: string; title: string } | undefined): TaskGroup[] {
  const by = (key: (t: Task) => string, label: (t: Task) => string | undefined) => {
    const out = new Map<string, TaskGroup>();
    for (const t of tasks) {
      const k = key(t);
      if (!out.has(k)) out.set(k, { key: k, label: label(t), tasks: [] });
      out.get(k)!.tasks.push(t);
    }
    return [...out.values()];
  };
  if (filter === 'upcoming') return by((t) => t.due!, (t) => dayLabel(t.due!));
  if (filter === 'done') return by((t) => (t.completedAt ? dstr(new Date(t.completedAt)) : ''), (t) => (t.completedAt ? doneLabel(dstr(new Date(t.completedAt))) : 'earlier'));
  if (filter === 'anytime') return by((t) => goalOf(t)?.id ?? '', (t) => goalOf(t)?.title).sort((a, b) => Number(!!a.key) - Number(!!b.key));
  return tasks.length ? [{ key: 'all', tasks }] : [];
}

const doneLabel = (day: string) => (day === dstr(addDays(new Date(), -1)) ? 'yesterday' : day === todayStr() ? 'today' : format(pd(day), 'EEEE, MMM d'));

const PAGE = 60;

function ListView({ groups, empty, projOf, subCount, onOpen }: { groups: TaskGroup[]; empty: string; projOf: (t: Task) => Project | undefined; subCount: (id: string) => number; onOpen: (t: Task) => void }) {
  const [limit, setLimit] = useState(PAGE);
  if (!groups.length) return <p className="card px-5 py-12 text-center text-muted">{empty}</p>;
  let left = limit;
  const total = groups.reduce((n, g) => n + g.tasks.length, 0);
  return (
    <div className="space-y-4">
      {groups.map((g) => {
        const tasks = g.tasks.slice(0, Math.max(0, left));
        left -= g.tasks.length;
        if (!tasks.length) return null;
        return (
          <section key={g.key}>
            {g.label && <h2 className="text-sm text-muted mb-1.5 px-1 first-letter:uppercase">{g.label}</h2>}
            <Card className="!p-2">
              <AnimatePresence initial={false}>
                {tasks.map((t) => (
                  <TaskItem key={t.id} task={t} project={projOf(t)} onOpen={onOpen} subCount={subCount(t.id)} draggable />
                ))}
              </AnimatePresence>
            </Card>
          </section>
        );
      })}
      {total > limit && (
        <Button variant="ghost" onClick={() => setLimit(limit + PAGE)}>
          Show more
        </Button>
      )}
    </div>
  );
}

function BoardView({ tasks, onOpen, projOf }: { tasks: Task[]; onOpen: (t: Task) => void; projOf: (t: Task) => Project | undefined }) {
  const cols: { key: Task['status']; label: string; color: string }[] = [
    { key: 'todo', label: 'To do', color: '#8b5cf6' },
    { key: 'doing', label: 'In progress', color: '#f59e0b' },
    { key: 'done', label: 'Done', color: '#10b981' },
  ];
  const [over, setOver] = useState<string | null>(null);
  return (
    <div className="grid md:grid-cols-3 gap-4">
      {cols.map((c) => {
        const items = tasks.filter((t) => t.status === c.key);
        return (
          <div
            key={c.key}
            onDragOver={(e) => {
              e.preventDefault();
              setOver(c.key);
            }}
            onDragLeave={() => setOver(null)}
            onDrop={async (e) => {
              setOver(null);
              const id = e.dataTransfer.getData('text/task');
              const t = tasks.find((x) => x.id === id);
              if (!t || t.status === c.key) return;
              if (c.key === 'done') await completeTask(t);
              else if (t.status === 'done') await completeTask(t).then(() => patch('tasks', id, { status: c.key }));
              else await patch('tasks', id, { status: c.key });
            }}
            className={cn('card !p-3 min-h-[300px] transition', over === c.key && 'ring-accent')}
          >
            <div className="flex items-center gap-2 px-2 pb-2 mb-1 border-b border-line">
              <span className="w-2.5 h-2.5 rounded-full" style={{ background: c.color }} />
              <span className="font-semibold text-sm">{c.label}</span>
              <span className="text-xs text-muted ml-auto">{items.length}</span>
            </div>
            {items.map((t) => (
              <TaskItem key={t.id} task={t} project={projOf(t)} onOpen={onOpen} draggable />
            ))}
          </div>
        );
      })}
    </div>
  );
}

function MatrixView({ tasks, onOpen }: { tasks: Task[]; onOpen: (t: Task) => void }) {
  const quads = [
    { key: 'do', title: 'Do first', sub: 'Urgent & important', color: '#f43f5e', test: (t: Task) => isUrgent(t) && isImportant(t), set: { urgent: true, important: true } },
    { key: 'plan', title: 'Schedule', sub: 'Important, not urgent', color: '#3b82f6', test: (t: Task) => !isUrgent(t) && isImportant(t), set: { urgent: false, important: true } },
    { key: 'delegate', title: 'Delegate', sub: 'Urgent, not important', color: '#f59e0b', test: (t: Task) => isUrgent(t) && !isImportant(t), set: { urgent: true, important: false } },
    { key: 'drop', title: 'Eliminate', sub: 'Neither', color: '#64748b', test: (t: Task) => !isUrgent(t) && !isImportant(t), set: { urgent: false, important: false } },
  ];
  return (
    <div className="grid sm:grid-cols-2 gap-4">
      {quads.map((q) => (
        <div
          key={q.key}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            const id = e.dataTransfer.getData('text/task');
            const t = tasks.find((x) => x.id === id);
            if (!t) return;
            const changes: Partial<Task> = { ...q.set };
            if (!q.set.important && t.priority <= 2) changes.priority = 3;
            if (q.set.important && t.priority > 2) changes.priority = 2;
            if (!q.set.urgent && t.due && t.due <= dstr(addDays(new Date(), 2))) changes.due = undefined;
            void patch('tasks', id, changes);
          }}
          className="card !p-3 min-h-[220px]"
          style={{ borderColor: `color-mix(in srgb, ${q.color} 40%, var(--line))` }}
        >
          <div className="px-2 pb-2">
            <div className="font-bold" style={{ color: q.color }}>
              {q.title}
            </div>
            <div className="text-xs text-muted">{q.sub}</div>
          </div>
          {tasks.filter(q.test).map((t) => (
            <TaskItem key={t.id} task={t} onOpen={onOpen} draggable compact />
          ))}
        </div>
      ))}
    </div>
  );
}

function TimelineView({ tasks, onOpen, projOf }: { tasks: Task[]; onOpen: (t: Task) => void; projOf: (t: Task) => Project | undefined }) {
  const days = Array.from({ length: 14 }, (_, i) => addDays(new Date(), i));
  const today = todayStr();
  return (
    <div className="overflow-x-auto">
      <div className="flex gap-3 w-max pb-2">
        {days.map((d) => {
          const ds = dstr(d);
          const items = tasks.filter((t) => (ds === today ? t.due && t.due <= ds : t.due === ds));
          return (
            <div
              key={ds}
              className="w-60 card !p-2 min-h-[320px]"
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                const id = e.dataTransfer.getData('text/task');
                if (id) void patch('tasks', id, { due: ds });
              }}
            >
              <div className={cn('px-2 py-1 mb-1 text-sm font-semibold', ds === today && 'text-accent')}>
                {format(d, 'EEE d')} <span className="text-xs text-muted font-normal">{items.length || ''}</span>
              </div>
              {items.map((t) => (
                <TaskItem key={t.id} task={t} project={projOf(t)} onOpen={onOpen} draggable compact />
              ))}
            </div>
          );
        })}
      </div>
    </div>
  );
}

function ProjectEditor({ project, onClose, onOpen }: { project: Partial<Project> | null; onClose: () => void; onOpen: (id: string) => void }) {
  const goals = useCol('goals');
  const projects = useCol('projects');
  const tasks = useCol('tasks');
  const [p, setP] = useState<Partial<Project>>({});
  const [key, setKey] = useState<string>('');
  const k = project ? project.id ?? 'new' : '';
  if (k !== key) {
    setKey(k);
    if (project) setP(project);
  }
  const templates = projects.filter((x) => x.template);
  const save = async () => {
    if (!p.name?.trim()) return;
    const r = await upsert('projects', { ...p, name: p.name.trim(), status: p.status ?? 'active' } as Project);
    if (!project?.id) onOpen(r.id);
    onClose();
  };
  const fromTemplate = async (tpl: Project) => {
    const r = await upsert('projects', { name: tpl.name.replace(/ \(template\)$/, ''), color: tpl.color, status: 'active', description: tpl.description });
    for (const t of tasks.filter((x) => x.projectId === tpl.id)) await upsert('tasks', { title: t.title, notes: t.notes, priority: t.priority, estimate: t.estimate, tags: t.tags, status: 'todo', projectId: r.id, list: 'next', order: t.order });
    toast('Project created from template', undefined, 'success');
    onOpen(r.id);
    onClose();
  };
  const saveAsTemplate = async () => {
    if (!project?.id) return;
    const r = await upsert('projects', { name: `${p.name} (template)`, color: p.color, status: 'active', template: true, description: p.description });
    for (const t of tasks.filter((x) => x.projectId === project.id && !x.parentId)) await upsert('tasks', { title: t.title, notes: t.notes, priority: t.priority, estimate: t.estimate, tags: t.tags, status: 'todo', projectId: r.id, order: t.order });
    toast('Saved as template', undefined, 'success');
  };
  return (
    <Modal
      open={!!project}
      onClose={onClose}
      title={project?.id ? 'Edit project' : 'New project'}
      footer={
        <>
          {project?.id && (
            <>
              <Button
                variant="danger"
                icon={<Trash2 size={15} />}
                onClick={() => {
                  void removeWithUndo('projects', project as Project, 'project');
                  onClose();
                }}
              />
              <Button icon={<Copy size={15} />} onClick={() => void saveAsTemplate()}>
                Save as template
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
        {!project?.id && templates.length > 0 && (
          <div>
            <div className="text-sm text-muted mb-2">Start from a template</div>
            <div className="flex flex-wrap gap-2">
              {templates.map((t) => (
                <Button key={t.id} size="sm" onClick={() => void fromTemplate(t)}>
                  {t.name}
                </Button>
              ))}
            </div>
          </div>
        )}
        <Input autoFocus value={p.name ?? ''} onChange={(e) => setP({ ...p, name: e.target.value })} placeholder="Project name" className="!text-lg font-semibold" />
        <Textarea rows={2} value={p.description ?? ''} onChange={(e) => setP({ ...p, description: e.target.value })} placeholder="Outcome: what does done look like?" />
        <Field label="Color">
          <ColorPicker colors={HABIT_COLORS} value={p.color ?? HABIT_COLORS[0]} onChange={(c) => setP({ ...p, color: c })} />
        </Field>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Linked goal">
            <Select value={p.goalId ?? ''} onChange={(e) => setP({ ...p, goalId: e.target.value || undefined })}>
              <option value="">None</option>
              {goals.map((g) => (
                <option key={g.id} value={g.id}>
                  {g.title}
                </option>
              ))}
            </Select>
          </Field>
          <Field label="Status">
            <Select value={p.status ?? 'active'} onChange={(e) => setP({ ...p, status: e.target.value as Project['status'] })}>
              <option value="active">Active</option>
              <option value="paused">Paused</option>
              <option value="done">Done</option>
            </Select>
          </Field>
        </div>
        {project?.template && <Toggle checked={!!p.template} onChange={(v) => setP({ ...p, template: v })} label="Template" />}
      </div>
    </Modal>
  );
}
