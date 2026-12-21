import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { AnimatePresence } from 'framer-motion';
import { addDays, format } from 'date-fns';
import { ListChecks, Plus, Inbox, Sun, CalendarClock, ArrowRightCircle, Hourglass, Moon, Layers, CheckCircle2, List, Columns3, Grid2x2, CalendarRange, FolderKanban, Trash2, Copy } from 'lucide-react';
import { useCol, upsert, patch } from '../lib/store';
import { completeTask, removeWithUndo } from '../lib/actions';
import { emit, toast } from '../lib/bus';
import { cn, dstr, pd, todayStr } from '../lib/utils';
import { HABIT_COLORS } from '../lib/habits';
import { Card, PageHeader, Tabs, Button, Modal, Input, Field, Select, Empty, ColorPicker, Textarea, Toggle } from '../components/ui';
import { TaskItem } from '../components/TaskItem';
import { TaskEditor } from '../components/TaskEditor';
import type { Project, Task } from '../lib/types';

type Filter = 'inbox' | 'today' | 'upcoming' | 'next' | 'waiting' | 'someday' | 'all' | 'done' | `p:${string}` | `t:${string}` | `c:${string}`;
type View = 'list' | 'board' | 'matrix' | 'timeline';

const isUrgent = (t: Task) => t.urgent || (!!t.due && t.due <= dstr(addDays(new Date(), 2)));
const isImportant = (t: Task) => t.important || t.priority <= 2 || !!t.frog;

export default function Tasks() {
  const tasks = useCol('tasks');
  const projects = useCol('projects');
  const [params, setParams] = useSearchParams();
  const [filter, setFilter] = useState<Filter>('today');
  const [view, setView] = useState<View>('list');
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
  const counts = {
    inbox: open.filter((t) => (t.list ?? 'inbox') === 'inbox' && !t.due && !t.projectId).length,
    today: open.filter((t) => (t.due && t.due <= today) || t.mit === today).length,
    upcoming: open.filter((t) => t.due && t.due > today).length,
    next: open.filter((t) => t.list === 'next').length,
    waiting: open.filter((t) => t.list === 'waiting').length,
    someday: open.filter((t) => t.list === 'someday').length,
    all: open.length,
  };
  const tags = Array.from(new Set(top.flatMap((t) => t.tags ?? []))).sort();
  const contexts = Array.from(new Set(top.map((t) => t.context).filter(Boolean) as string[])).sort();

  const shown = useMemo(() => {
    let list: Task[];
    if (filter === 'done') list = top.filter((t) => t.status === 'done').sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0));
    else if (filter === 'inbox') list = open.filter((t) => (t.list ?? 'inbox') === 'inbox' && !t.due && !t.projectId);
    else if (filter === 'today') list = open.filter((t) => (t.due && t.due <= today) || t.mit === today);
    else if (filter === 'upcoming') list = open.filter((t) => t.due && t.due > today);
    else if (filter === 'next' || filter === 'waiting' || filter === 'someday') list = open.filter((t) => t.list === filter);
    else if (filter.startsWith('p:')) list = top.filter((t) => t.projectId === filter.slice(2) && (view !== 'list' || t.status !== 'done'));
    else if (filter.startsWith('t:')) list = open.filter((t) => t.tags?.includes(filter.slice(2)));
    else if (filter.startsWith('c:')) list = open.filter((t) => t.context === filter.slice(2));
    else list = open;
    if (filter !== 'done') list = [...list].sort((a, b) => (a.due ?? '9999').localeCompare(b.due ?? '9999') || a.priority - b.priority || (a.order ?? 0) - (b.order ?? 0));
    return list;
  }, [filter, top, open, today, view]);

  const project = filter.startsWith('p:') ? projects.find((p) => p.id === filter.slice(2)) : undefined;
  const title =
    project?.name ??
    ({ inbox: 'Inbox', today: 'Today', upcoming: 'Upcoming', next: 'Next actions', waiting: 'Waiting for', someday: 'Someday / maybe', all: 'All tasks', done: 'Completed' } as Record<string, string>)[filter] ??
    (filter.startsWith('t:') ? `#${filter.slice(2)}` : `@${filter.slice(2)}`);

  const subCount = (id: string) => tasks.filter((x) => x.parentId === id && x.status !== 'done').length;
  const projOf = (t: Task) => projects.find((p) => p.id === t.projectId);

  const NavBtn = ({ f, icon, label, count }: { f: Filter; icon: React.ReactNode; label: string; count?: number }) => (
    <button onClick={() => setFilter(f)} className={cn('w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-sm transition', filter === f ? 'bg-accent/15 text-fg font-medium' : 'text-muted hover:bg-surface-2 hover:text-fg')}>
      <span className={cn(filter === f && 'text-accent')}>{icon}</span>
      <span className="flex-1 text-left truncate">{label}</span>
      {count ? <span className="text-xs tabular-nums text-faint">{count}</span> : null}
    </button>
  );

  return (
    <div>
      <PageHeader
        icon={<ListChecks size={20} />}
        title="Tasks"
        subtitle="Capture everything. Decide what matters. Do the next action."
        actions={
          <>
            <Tabs
              size="sm"
              value={view}
              onChange={setView}
              tabs={[
                { key: 'list', label: 'List', icon: <List size={14} /> },
                { key: 'board', label: 'Board', icon: <Columns3 size={14} /> },
                { key: 'matrix', label: 'Matrix', icon: <Grid2x2 size={14} /> },
                { key: 'timeline', label: 'Timeline', icon: <CalendarRange size={14} /> },
              ]}
            />
            <Button variant="primary" icon={<Plus size={16} />} onClick={() => emit('openQuickAdd', {})}>
              Add
            </Button>
          </>
        }
      />
      <div className="grid lg:grid-cols-[230px_1fr] gap-6">
        <Card className="!p-2 h-max lg:sticky lg:top-20">
          <div className="flex lg:flex-col gap-0.5 overflow-x-auto no-scrollbar">
            <NavBtn f="inbox" icon={<Inbox size={16} />} label="Inbox" count={counts.inbox} />
            <NavBtn f="today" icon={<Sun size={16} />} label="Today" count={counts.today} />
            <NavBtn f="upcoming" icon={<CalendarClock size={16} />} label="Upcoming" count={counts.upcoming} />
            <NavBtn f="next" icon={<ArrowRightCircle size={16} />} label="Next actions" count={counts.next} />
            <NavBtn f="waiting" icon={<Hourglass size={16} />} label="Waiting for" count={counts.waiting} />
            <NavBtn f="someday" icon={<Moon size={16} />} label="Someday" count={counts.someday} />
            <NavBtn f="all" icon={<Layers size={16} />} label="All" count={counts.all} />
            <NavBtn f="done" icon={<CheckCircle2 size={16} />} label="Completed" />
          </div>
          <div className="hidden lg:block">
            <div className="flex items-center justify-between px-3 pt-4 pb-1">
              <span className="text-[10px] uppercase tracking-widest text-faint font-semibold">Projects</span>
              <button onClick={() => setProjEdit({ color: HABIT_COLORS[projects.length % HABIT_COLORS.length], status: 'active' })} className="text-muted hover:text-accent" aria-label="New project">
                <Plus size={14} />
              </button>
            </div>
            {projects
              .filter((p) => p.status !== 'done' && !p.template)
              .map((p) => (
                <NavBtn key={p.id} f={`p:${p.id}`} icon={<span className="w-2.5 h-2.5 rounded-full inline-block" style={{ background: p.color }} />} label={p.name} count={open.filter((t) => t.projectId === p.id).length} />
              ))}
            {contexts.length > 0 && <div className="px-3 pt-4 pb-1 text-[10px] uppercase tracking-widest text-faint font-semibold">Contexts</div>}
            {contexts.map((c) => (
              <NavBtn key={c} f={`c:${c}`} icon={<span className="text-xs">@</span>} label={c} />
            ))}
            {tags.length > 0 && <div className="px-3 pt-4 pb-1 text-[10px] uppercase tracking-widest text-faint font-semibold">Tags</div>}
            {tags.map((t) => (
              <NavBtn key={t} f={`t:${t}`} icon={<span className="text-xs">#</span>} label={t} />
            ))}
          </div>
        </Card>

        <div className="min-w-0">
          <div className="flex items-center justify-between mb-3">
            <h2 className="text-xl font-bold flex items-center gap-2">
              {project && <span className="w-3 h-3 rounded-full" style={{ background: project.color }} />}
              {title}
            </h2>
            <div className="flex gap-2">
              {project && (
                <Button size="sm" variant="ghost" onClick={() => setProjEdit(project)}>
                  Edit project
                </Button>
              )}
              <Button size="sm" variant="ghost" className="lg:hidden" icon={<FolderKanban size={14} />} onClick={() => setProjEdit({ color: HABIT_COLORS[0], status: 'active' })}>
                Project
              </Button>
            </div>
          </div>
          {filter === 'inbox' && shown.length > 0 && (
            <p className="text-xs text-muted mb-3">Process your inbox: for each item, is it actionable? Do it (&lt;2 min), schedule it, delegate it, or move it to someday.</p>
          )}
          {view === 'list' && <ListView tasks={shown} projOf={projOf} subCount={subCount} onOpen={setEditing} grouped={filter === 'upcoming'} />}
          {view === 'board' && <BoardView tasks={filter === 'done' ? shown : [...shown, ...(filter.startsWith('p:') ? [] : top.filter((t) => t.status === 'done' && t.completedAt && Date.now() - t.completedAt < 86400000 * 2))]} onOpen={setEditing} projOf={projOf} />}
          {view === 'matrix' && <MatrixView tasks={shown.filter((t) => t.status !== 'done')} onOpen={setEditing} />}
          {view === 'timeline' && <TimelineView tasks={open} onOpen={setEditing} projOf={projOf} />}
        </div>
      </div>
      <TaskEditor task={editing} onClose={() => setEditing(null)} />
      <ProjectEditor project={projEdit} onClose={() => setProjEdit(null)} onOpen={(id) => setFilter(`p:${id}`)} />
    </div>
  );
}

function ListView({ tasks, projOf, subCount, onOpen, grouped }: { tasks: Task[]; projOf: (t: Task) => Project | undefined; subCount: (id: string) => number; onOpen: (t: Task) => void; grouped?: boolean }) {
  if (!tasks.length)
    return (
      <Card>
        <Empty icon="✨" title="Nothing here" body="Press Q anywhere to capture a task." />
      </Card>
    );
  if (grouped) {
    const groups: Record<string, Task[]> = {};
    for (const t of tasks) (groups[t.due ?? 'none'] ??= []).push(t);
    return (
      <div className="space-y-4">
        {Object.entries(groups).map(([d, ts]) => (
          <div key={d}>
            <div className="text-xs font-semibold text-muted uppercase tracking-wide mb-1 px-1">{d === 'none' ? 'No date' : format(pd(d), 'EEEE, MMM d')}</div>
            <Card className="!p-2">
              {ts.map((t) => (
                <TaskItem key={t.id} task={t} project={projOf(t)} onOpen={onOpen} subCount={subCount(t.id)} />
              ))}
            </Card>
          </div>
        ))}
      </div>
    );
  }
  return (
    <Card className="!p-2">
      <AnimatePresence initial={false}>
        {tasks.map((t) => (
          <TaskItem key={t.id} task={t} project={projOf(t)} onOpen={onOpen} subCount={subCount(t.id)} draggable />
        ))}
      </AnimatePresence>
    </Card>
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
            <div className="text-xs font-medium text-muted uppercase tracking-wide mb-2">Start from a template</div>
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
