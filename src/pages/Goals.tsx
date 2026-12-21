import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { differenceInCalendarDays, format } from 'date-fns';
import { Target, Plus, Trash2, Check, Timer, Sparkles, SlidersHorizontal, FileText, ListChecks, ChevronRight } from 'lucide-react';
import { useCol, upsert, patch } from '../lib/store';
import { LIFE_AREAS, areaOf } from '../lib/settings';
import { removeWithUndo, completeTask } from '../lib/actions';
import { award } from '../lib/xp';
import { parseTask } from '../lib/nlp';
import { timer } from '../lib/timer';
import {
  GOAL_TEMPLATES,
  goalProgress,
  isGoalInQuarter,
  krProgress,
  makeKRs,
  resolveKeyResultValue,
  type GoalCtx,
  type GoalTemplate,
} from '../lib/goals';
import {
  quarterBounds,
  quarterKey,
  recentQuarters,
  saveTracker,
  useTrackers,
} from '../lib/trackers';
import { cn, pd, uid } from '../lib/utils';
import {
  Card,
  PageHeader,
  Tabs,
  Button,
  Modal,
  Input,
  Textarea,
  Select,
  Field,
  ProgressBar,
  ProgressRing,
  Empty,
  Chip,
  CheckCircle,
} from '../components/ui';
import type { Goal, KeyResult, KeyResultSource, TrackerDef } from '../lib/types';

type TabKey = 'quarter' | 'active' | 'done' | 'tree';

const HORIZONS: { key: Goal['horizon']; label: string }[] = [
  { key: 'quarter', label: 'Quarter' },
  { key: 'month', label: 'Month' },
  { key: '1y', label: '1 Year' },
  { key: '3y', label: '3 Years' },
  { key: '10y', label: '10 Years' },
];

export default function Goals() {
  const goals = useCol('goals');
  const tasks = useCol('tasks');
  const focus = useCol('focusSessions');
  const workouts = useCol('workouts');
  const metrics = useCol('metrics');
  const habits = useCol('habits');
  const habitLogs = useCol('habitLogs');
  const trackers = useTrackers();

  const ctx: GoalCtx = useMemo(
    () => ({ tasks, focus, workouts, metrics, habits, habitLogs, trackers }),
    [tasks, focus, workouts, metrics, habits, habitLogs, trackers],
  );

  const curQ = quarterKey();
  const [selectedQ, setSelectedQ] = useState(curQ);
  const [tab, setTab] = useState<TabKey>('quarter');
  const [areaFilter, setAreaFilter] = useState<string>('all');
  const [editing, setEditing] = useState<Partial<Goal> | null>(null);
  const [tplOpen, setTplOpen] = useState(false);
  const [params, setParams] = useSearchParams();

  useEffect(() => {
    const id = params.get('open');
    if (!id) return;
    const found = goals.find((g) => g.id === id);
    if (found) {
      setEditing(found);
      params.delete('open');
      setParams(params, { replace: true });
    }
  }, [params, goals, setParams]);

  const qb = quarterBounds(selectedQ);
  const quarters = useMemo(() => recentQuarters(5), []);

  const visibleGoals = useMemo(() => {
    let list = goals.filter((g) => g.status !== 'dropped');
    if (areaFilter !== 'all') list = list.filter((g) => g.area === areaFilter);
    if (tab === 'quarter') return list.filter((g) => g.status === 'active' && isGoalInQuarter(g, selectedQ));
    if (tab === 'active') return list.filter((g) => g.status === 'active');
    if (tab === 'done') return list.filter((g) => g.status === 'done');
    return list.filter((g) => !g.parentId || !goals.some((p) => p.id === g.parentId));
  }, [goals, areaFilter, tab, selectedQ]);

  const activeGoals = goals.filter((g) => g.status === 'active');
  const usedAreas = Array.from(new Set(goals.filter((g) => g.status !== 'dropped').map((g) => g.area)));

  const startNewGoal = () =>
    setEditing({
      horizon: tab === 'quarter' ? 'quarter' : '1y',
      period: selectedQ,
      deadline: tab === 'quarter' ? qb.endStr : undefined,
      area: areaFilter === 'all' ? 'growth' : areaFilter,
      status: 'active',
      keyResults: [],
    });

  const applyTemplate = async (tpl: GoalTemplate) => {
    const goal = await upsert('goals', {
      title: tpl.title || 'New goal',
      why: tpl.why,
      notes: tpl.notes,
      area: tpl.area,
      horizon: tpl.horizon,
      period: selectedQ,
      deadline: qb.endStr,
      status: 'active',
      keyResults: makeKRs(tpl.keyResults),
    });
    for (const title of tpl.tasks) {
      await upsert('tasks', { title, status: 'todo', priority: 3, goalId: goal.id, list: 'next' });
    }
    if (tpl.tracker) {
      await saveTracker({ ...tpl.tracker, goalId: goal.id, pinnedToday: true });
    }
    setTplOpen(false);
    setEditing(goal);
  };

  return (
    <div className="space-y-5">
      <PageHeader
        icon={<Target size={20} />}
        title="Goals"
        subtitle="Track anything — gym, scholarship applications, school, or life milestones — in one quiet place."
        actions={
          <>
            <Button variant="secondary" icon={<Sparkles size={15} />} onClick={() => setTplOpen(true)}>
              Templates
            </Button>
            <Button variant="primary" icon={<Plus size={16} />} onClick={startNewGoal}>
              New goal
            </Button>
          </>
        }
      />

      <div className="flex flex-wrap items-center justify-between gap-3">
        <Tabs
          value={tab}
          onChange={setTab}
          tabs={[
            { key: 'quarter', label: `Quarter · ${qb.label}` },
            { key: 'active', label: `Active (${activeGoals.length})` },
            { key: 'done', label: 'Completed' },
            { key: 'tree', label: 'Hierarchy' },
          ]}
        />
        {tab === 'quarter' && (
          <Select value={selectedQ} onChange={(e) => setSelectedQ(e.target.value)} className="!w-auto text-sm">
            {quarters.map((q) => (
              <option key={q.key} value={q.key}>
                {q.label} {q.key === curQ ? '(Current)' : ''}
              </option>
            ))}
          </Select>
        )}
      </div>

      {usedAreas.length > 1 && (
        <div className="flex flex-wrap gap-1.5">
          <Chip active={areaFilter === 'all'} onClick={() => setAreaFilter('all')}>
            All areas
          </Chip>
          {usedAreas.map((aKey) => {
            const a = areaOf(aKey);
            return (
              <Chip key={aKey} active={areaFilter === aKey} onClick={() => setAreaFilter(areaFilter === aKey ? 'all' : aKey)}>
                {a.emoji} {a.label}
              </Chip>
            );
          })}
        </div>
      )}

      {visibleGoals.length ? (
        <div className={cn(tab === 'tree' ? 'space-y-3' : 'grid md:grid-cols-2 gap-4')}>
          {visibleGoals.map((g) => (
            <GoalCard
              key={g.id}
              goal={g}
              all={goals}
              ctx={ctx}
              tree={tab === 'tree'}
              depth={0}
              onOpen={setEditing}
            />
          ))}
        </div>
      ) : (
        <Card className="!p-8">
          <Empty
            icon="🎯"
            title={tab === 'quarter' ? `No goals for ${qb.label}` : 'No goals here yet'}
            body="Start with 1–3 clear goals (e.g. Gym & Bulking, Scholarship Application, School) or use a quick template."
            action={
              <div className="flex flex-wrap gap-2 justify-center">
                <Button variant="secondary" icon={<Sparkles size={15} />} onClick={() => setTplOpen(true)}>
                  Use template
                </Button>
                <Button variant="primary" icon={<Plus size={15} />} onClick={startNewGoal}>
                  New goal
                </Button>
              </div>
            }
          />
        </Card>
      )}

      <GoalEditor goal={editing} goals={goals} ctx={ctx} onClose={() => setEditing(null)} />

      <Modal open={tplOpen} onClose={() => setTplOpen(false)} title="Quick-start templates" size="md">
        <div className="space-y-2.5">
          <p className="text-sm text-muted mb-3">Pick a starter for {qb.label}. Everything created is fully editable.</p>
          {GOAL_TEMPLATES.map((t) => (
            <button
              key={t.key}
              onClick={() => void applyTemplate(t)}
              className="w-full flex items-start gap-3 p-3.5 rounded-2xl border border-line bg-surface-2 hover:border-fg/30 text-left transition"
            >
              <span className="text-2xl mt-0.5">{t.emoji}</span>
              <div className="flex-1 min-w-0">
                <div className="font-semibold text-sm">{t.label}</div>
                <div className="text-xs text-muted mt-0.5">
                  {t.keyResults.length} target{t.keyResults.length !== 1 ? 's' : ''}
                  {t.tasks.length ? ` · ${t.tasks.length} starter tasks` : ''}
                  {t.tracker ? ` · "${t.tracker.name}" tracker` : ''}
                </div>
              </div>
              <ChevronRight size={16} className="text-faint mt-1" />
            </button>
          ))}
        </div>
      </Modal>
    </div>
  );
}

function GoalCard({
  goal,
  all,
  ctx,
  tree,
  depth,
  onOpen,
}: {
  goal: Goal;
  all: Goal[];
  ctx: GoalCtx;
  tree: boolean;
  depth: number;
  onOpen: (g: Goal) => void;
}) {
  const nav = useNavigate();
  const [expanded, setExpanded] = useState(true);
  const kids = tree ? all.filter((x) => x.parentId === goal.id && x.status !== 'dropped') : [];
  const p = goalProgress(goal, all, ctx);
  const area = areaOf(goal.area);
  const left = goal.deadline ? differenceInCalendarDays(pd(goal.deadline), new Date()) : null;
  const linkedTasks = ctx.tasks.filter((t) => t.goalId === goal.id && !t.parentId);
  const doneTasks = linkedTasks.filter((t) => t.status === 'done').length;
  const focusMins = ctx.focus
    .filter((f) => f.completed && (f.goalId === goal.id || linkedTasks.some((t) => t.id === f.taskId)))
    .reduce((s, f) => s + f.minutes, 0);

  return (
    <div style={{ marginLeft: depth ? 18 : 0 }} className={cn(depth > 0 && 'border-l border-line pl-3')}>
      <Card hover onClick={() => onOpen(goal)} className={cn('!p-5 flex flex-col gap-3', goal.status === 'done' && 'opacity-70')}>
        <div className="flex items-start gap-3.5">
          {kids.length > 0 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setExpanded((v) => !v);
              }}
              className="text-muted mt-1"
              aria-label="Toggle child goals"
            >
              <ChevronRight size={16} className={cn('transition', expanded && 'rotate-90')} />
            </button>
          )}
          <ProgressRing value={p} size={50} stroke={5}>
            <span className="text-[11px] font-bold tabular-nums">{Math.round(p * 100)}%</span>
          </ProgressRing>
          <div className="flex-1 min-w-0">
            <div className="flex items-center gap-2 flex-wrap">
              <h3 className={cn('font-semibold text-base leading-snug', goal.status === 'done' && 'line-through')}>{goal.title}</h3>
            </div>
            <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-muted">
              <Chip>{area.emoji} {area.label}</Chip>
              <Chip>{goal.horizon === 'quarter' ? goal.period || 'Quarter' : HORIZONS.find((x) => x.key === goal.horizon)?.label}</Chip>
              {left != null && goal.status === 'active' && (
                <span className={cn('px-1.5', left < 0 && 'text-danger', left >= 0 && left <= 14 && 'text-amber-400')}>
                  {left < 0 ? `${-left}d overdue` : `${left}d left`}
                </span>
              )}
              {goal.status === 'done' && <Chip color="#22c55e">Done</Chip>}
            </div>
          </div>
          {goal.status === 'active' && (
            <button
              title="Start focus session on this goal"
              onClick={(e) => {
                e.stopPropagation();
                timer.setGoal(goal.id);
                nav('/focus');
              }}
              className="w-8 h-8 rounded-xl bg-surface-2 hover:bg-surface-3 text-muted hover:text-fg flex items-center justify-center shrink-0"
            >
              <Timer size={15} />
            </button>
          )}
        </div>

        {goal.keyResults && goal.keyResults.length > 0 && (
          <div className="space-y-2 pt-1" onClick={(e) => e.stopPropagation()}>
            {goal.keyResults.map((kr) => {
              const val = resolveKeyResultValue(kr, goal, ctx);
              const pct = krProgress(kr, val);
              const isAuto = kr.source && kr.source !== 'manual';
              return (
                <div key={kr.id} className="space-y-1">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="text-muted truncate flex items-center gap-1.5">
                      {kr.title}
                      {isAuto && <span className="px-1.5 py-0.5 rounded bg-surface-3 text-[10px] text-faint">Auto</span>}
                    </span>
                    <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                      {!isAuto && goal.status === 'active' ? (
                        <>
                          <button
                            className="w-5 h-5 rounded bg-surface-2 hover:bg-surface-3 text-muted"
                            onClick={() =>
                              void patch('goals', goal.id, {
                                keyResults: goal.keyResults!.map((x) => (x.id === kr.id ? { ...x, current: x.current - 1 } : x)),
                              })
                            }
                            aria-label="Decrement"
                          >
                            −
                          </button>
                          <span className="font-medium text-fg">
                            {val} / {kr.target} {kr.unit}
                          </span>
                          <button
                            className="w-5 h-5 rounded bg-surface-2 hover:bg-surface-3 text-fg"
                            onClick={() =>
                              void patch('goals', goal.id, {
                                keyResults: goal.keyResults!.map((x) => (x.id === kr.id ? { ...x, current: x.current + 1 } : x)),
                              })
                            }
                            aria-label="Increment"
                          >
                            +
                          </button>
                        </>
                      ) : (
                        <span className="font-medium text-fg">
                          {val} / {kr.target} {kr.unit}
                        </span>
                      )}
                    </div>
                  </div>
                  <ProgressBar value={pct} height={5} />
                </div>
              );
            })}
          </div>
        )}

        <div className="flex items-center gap-4 text-[11px] text-muted pt-1 border-t border-line/60">
          <span>
            {doneTasks}/{linkedTasks.length} tasks
          </span>
          {focusMins > 0 && <span>{(focusMins / 60).toFixed(1)}h focused</span>}
          {goal.notes && <span className="truncate flex-1 text-faint">📝 {goal.notes.split('\n')[0]}</span>}
        </div>
      </Card>
      {expanded && kids.length > 0 && (
        <div className="mt-2 space-y-2">
          {kids.map((k) => (
            <GoalCard key={k.id} goal={k} all={all} ctx={ctx} tree={tree} depth={depth + 1} onOpen={onOpen} />
          ))}
        </div>
      )}
    </div>
  );
}

function GoalEditor({
  goal,
  goals,
  ctx,
  onClose,
}: {
  goal: Partial<Goal> | null;
  goals: Goal[];
  ctx: GoalCtx;
  onClose: () => void;
}) {
  const nav = useNavigate();
  const [g, setG] = useState<Partial<Goal>>({});
  const [lastId, setLastId] = useState<string>('__none');
  const [tab, setTab] = useState<'targets' | 'tasks' | 'notes'>('targets');
  const [newTask, setNewTask] = useState('');
  const [showTrkForm, setShowTrkForm] = useState(false);
  const [trkName, setTrkName] = useState('');
  const [trkUnit, setTrkUnit] = useState('');
  const [trkKind, setTrkKind] = useState<TrackerDef['kind']>('delta');
  const [trkTarget, setTrkTarget] = useState('');

  const curKey = goal ? goal.id ?? 'new' : '__none';
  if (curKey !== lastId) {
    setLastId(curKey);
    setTab('targets');
    setShowTrkForm(false);
    if (goal) setG(goal);
  }

  const set = (p: Partial<Goal>) => setG((prev) => ({ ...prev, ...p }));
  const krs = g.keyResults ?? [];
  const quarters = useMemo(() => recentQuarters(5), []);
  const liveGoal = goals.find((x) => x.id === g.id);
  const goalTasks = g.id ? ctx.tasks.filter((t) => t.goalId === g.id && !t.parentId).sort((a, b) => Number(a.status === 'done') - Number(b.status === 'done') || a.priority - b.priority) : [];
  const goalTrackers = g.id ? ctx.trackers.filter((t) => t.goalId === g.id) : [];

  const save = async () => {
    if (!g.title?.trim()) return;
    const wasDone = goal?.status === 'done';
    const saved = await upsert('goals', {
      ...g,
      title: g.title.trim(),
      period: g.horizon === 'quarter' ? g.period || quarterKey() : g.period,
    } as Goal);
    if (g.status === 'done' && !wasDone) await award(100, `Goal achieved: ${saved.title}`, 'wisdom');
    else if (!goal?.id) await award(10, 'Set a goal', 'wisdom');
    onClose();
  };

  const addTaskToGoal = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTask.trim() || !g.id) return;
    const parsed = parseTask(newTask);
    if (!parsed.title) return;
    await upsert('tasks', {
      title: parsed.title,
      status: 'todo',
      priority: parsed.priority,
      due: parsed.due,
      dueTime: parsed.dueTime,
      estimate: parsed.estimate,
      recurrence: parsed.recurrence,
      goalId: g.id,
      list: 'next',
      order: Date.now(),
    });
    setNewTask('');
  };

  const addTrackerToGoal = async () => {
    if (!trkName.trim() || !g.id) return;
    const created = await saveTracker({
      name: trkName.trim(),
      unit: trkUnit.trim() || undefined,
      kind: trkKind,
      target: trkTarget ? Number(trkTarget) : undefined,
      goalId: g.id,
      pinnedToday: true,
    });
    setTrkName('');
    setTrkUnit('');
    setTrkTarget('');
    setShowTrkForm(false);
    // Offer convenience by adding it immediately if user wants via source dropdown
    return created;
  };

  const sourceOptions: { value: KeyResultSource; label: string }[] = [
    { value: 'manual', label: 'Manual value' },
    { value: 'tasks', label: 'Auto: Completed tasks (this goal)' },
    { value: 'focusHours', label: 'Auto: Focus hours (this goal)' },
    { value: 'workouts', label: 'Auto: Workouts logged' },
    { value: 'metric:weight', label: 'Auto: Latest body weight' },
    { value: 'metric:calories', label: 'Auto: Avg calories (or days if unit="days")' },
    { value: 'metric:protein', label: 'Auto: Avg protein (or days if unit="days")' },
    ...ctx.habits.filter((h) => h.kind === 'build' && !h.archived).map((h) => ({ value: `habit:${h.id}` as KeyResultSource, label: `Habit: ${h.name}` })),
    ...ctx.trackers.map((tr) => ({ value: `tracker:${tr.id}` as KeyResultSource, label: `Tracker: ${tr.name}` })),
  ];

  return (
    <Modal
      open={!!goal}
      onClose={onClose}
      title={goal?.id ? 'Goal workspace' : 'New goal'}
      size="xl"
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
            <Button icon={<Check size={15} />} onClick={() => set({ status: 'done' })}>
              Mark done
            </Button>
          )}
          <Button variant="primary" onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input
          autoFocus={!goal?.id}
          value={g.title ?? ''}
          onChange={(e) => set({ title: e.target.value })}
          placeholder="e.g. Gym & Lean Bulk / Scholarship Application / Ace Semester"
          className="!text-lg font-semibold"
        />

        {goal?.id && (
          <Tabs
            size="sm"
            value={tab}
            onChange={setTab}
            tabs={[
              { key: 'targets', label: 'Targets & setup', icon: <SlidersHorizontal size={13} /> },
              { key: 'tasks', label: `Tasks (${goalTasks.filter((t) => t.status !== 'done').length})`, icon: <ListChecks size={13} /> },
              { key: 'notes', label: 'Notes', icon: <FileText size={13} /> },
            ]}
          />
        )}

        {tab === 'targets' && (
          <div className="space-y-4">
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
              <Field label="Area">
                <Select value={g.area ?? 'growth'} onChange={(e) => set({ area: e.target.value })}>
                  {LIFE_AREAS.map((a) => (
                    <option key={a.key} value={a.key}>
                      {a.emoji} {a.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Horizon">
                <Select value={g.horizon ?? 'quarter'} onChange={(e) => set({ horizon: e.target.value as Goal['horizon'] })}>
                  {HORIZONS.map((h) => (
                    <option key={h.key} value={h.key}>
                      {h.label}
                    </option>
                  ))}
                </Select>
              </Field>
              {g.horizon === 'quarter' ? (
                <Field label="Quarter">
                  <Select value={g.period || quarterKey()} onChange={(e) => set({ period: e.target.value })}>
                    {quarters.map((q) => (
                      <option key={q.key} value={q.key}>
                        {q.label}
                      </option>
                    ))}
                  </Select>
                </Field>
              ) : (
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
              )}
              <Field label="Deadline">
                <Input type="date" value={g.deadline ?? ''} onChange={(e) => set({ deadline: e.target.value || undefined })} />
              </Field>
            </div>

            <Field label="Why it matters (optional)">
              <Input value={g.why ?? ''} onChange={(e) => set({ why: e.target.value })} placeholder="Keep it simple and concrete" />
            </Field>

            <div>
              <div className="flex items-center justify-between mb-2">
                <span className="text-xs font-medium text-muted uppercase tracking-wide">Measurable targets (Key Results)</span>
                <Button
                  size="sm"
                  variant="soft"
                  icon={<Plus size={13} />}
                  onClick={() => set({ keyResults: [...krs, { id: uid(), title: '', start: 0, current: 0, target: 10, source: 'manual' }] })}
                >
                  Add target
                </Button>
              </div>
              <div className="space-y-2.5">
                {krs.map((k, i) => {
                  const autoVal = liveGoal && k.source && k.source !== 'manual' ? resolveKeyResultValue(k, liveGoal, ctx) : null;
                  return (
                    <div key={k.id} className="p-3 rounded-2xl bg-surface-2 space-y-2">
                      <div className="flex gap-2 items-center">
                        <Input
                          value={k.title}
                          placeholder="e.g. Weight / Applications / Study hours"
                          onChange={(e) => set({ keyResults: krs.map((x, j) => (j === i ? { ...x, title: e.target.value } : x)) })}
                        />
                        <button
                          onClick={() => set({ keyResults: krs.filter((_, j) => j !== i) })}
                          className="text-muted hover:text-rose-400 p-1.5"
                          aria-label="Remove target"
                        >
                          <Trash2 size={15} />
                        </button>
                      </div>
                      <div className="grid grid-cols-2 sm:grid-cols-5 gap-2 items-center">
                        <Select
                          value={k.source ?? 'manual'}
                          onChange={(e) => set({ keyResults: krs.map((x, j) => (j === i ? { ...x, source: e.target.value as KeyResultSource } : x)) })}
                          className="col-span-2 text-xs"
                        >
                          {sourceOptions.map((o) => (
                            <option key={o.value} value={o.value}>
                              {o.label}
                            </option>
                          ))}
                        </Select>
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-faint">Start</span>
                          <Input
                            type="number"
                            step="any"
                            value={k.start ?? 0}
                            onChange={(e) => set({ keyResults: krs.map((x, j) => (j === i ? { ...x, start: Number(e.target.value) } : x)) })}
                            className="!py-1.5 text-xs"
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-faint">Now</span>
                          <Input
                            type="number"
                            step="any"
                            disabled={autoVal !== null}
                            value={autoVal !== null ? autoVal : k.current}
                            onChange={(e) => set({ keyResults: krs.map((x, j) => (j === i ? { ...x, current: Number(e.target.value) } : x)) })}
                            className="!py-1.5 text-xs"
                          />
                        </div>
                        <div className="flex items-center gap-1">
                          <span className="text-[11px] text-faint">Goal</span>
                          <Input
                            type="number"
                            step="any"
                            value={k.target}
                            onChange={(e) => set({ keyResults: krs.map((x, j) => (j === i ? { ...x, target: Number(e.target.value) } : x)) })}
                            className="!py-1.5 text-xs"
                          />
                          <Input
                            value={k.unit ?? ''}
                            placeholder="unit"
                            onChange={(e) => set({ keyResults: krs.map((x, j) => (j === i ? { ...x, unit: e.target.value } : x)) })}
                            className="!py-1.5 text-xs !w-16"
                          />
                        </div>
                      </div>
                    </div>
                  );
                })}
                {!krs.length && (
                  <Field label={`Manual progress: ${g.progress ?? 0}%`}>
                    <input
                      type="range"
                      min={0}
                      max={100}
                      value={g.progress ?? 0}
                      onChange={(e) => set({ progress: Number(e.target.value) })}
                      className="w-full"
                    />
                  </Field>
                )}
              </div>
            </div>

            {g.id && (
              <div className="pt-2 border-t border-line">
                <div className="flex items-center justify-between mb-2">
                  <span className="text-xs font-medium text-muted uppercase tracking-wide">Linked custom trackers</span>
                  <Button size="sm" variant="ghost" icon={<Plus size={13} />} onClick={() => setShowTrkForm((v) => !v)}>
                    Add tracker
                  </Button>
                </div>
                {goalTrackers.length > 0 && (
                  <div className="flex flex-wrap gap-1.5 mb-2">
                    {goalTrackers.map((t) => (
                      <Chip key={t.id}>
                        {t.icon || '📊'} {t.name} {t.unit ? `(${t.unit})` : ''}
                      </Chip>
                    ))}
                  </div>
                )}
                {showTrkForm && (
                  <div className="flex flex-wrap gap-2 p-3 rounded-2xl bg-surface-2">
                    <Input value={trkName} onChange={(e) => setTrkName(e.target.value)} placeholder="Tracker name (e.g. Study hrs)" className="flex-1 min-w-[150px] !py-1.5 text-sm" />
                    <Select value={trkKind} onChange={(e) => setTrkKind(e.target.value as TrackerDef['kind'])} className="!w-32 !py-1.5 text-sm">
                      <option value="delta">Daily counter</option>
                      <option value="number">Daily number</option>
                      <option value="check">Yes / No</option>
                      <option value="rating">1–5 rating</option>
                    </Select>
                    <Input value={trkUnit} onChange={(e) => setTrkUnit(e.target.value)} placeholder="Unit" className="!w-20 !py-1.5 text-sm" />
                    <Input type="number" value={trkTarget} onChange={(e) => setTrkTarget(e.target.value)} placeholder="Daily goal" className="!w-24 !py-1.5 text-sm" />
                    <Button size="sm" variant="primary" onClick={() => void addTrackerToGoal()}>
                      Create
                    </Button>
                  </div>
                )}
              </div>
            )}
          </div>
        )}

        {tab === 'tasks' && g.id && (
          <div className="space-y-3">
            <form onSubmit={(e) => void addTaskToGoal(e)} className="flex gap-2">
              <Input
                value={newTask}
                onChange={(e) => setNewTask(e.target.value)}
                placeholder="Add milestone or task (e.g. Submit transcript fri !1)"
              />
              <Button type="submit" variant="primary" disabled={!newTask.trim()}>
                Add
              </Button>
            </form>
            {goalTasks.length ? (
              <div className="space-y-1">
                {goalTasks.map((t) => (
                  <div key={t.id} className="flex items-center gap-3 px-3 py-2 rounded-xl bg-surface-2">
                    <CheckCircle size={20} checked={t.status === 'done'} onClick={() => void completeTask(t)} />
                    <span className={cn('flex-1 text-sm', t.status === 'done' && 'line-through text-muted')}>{t.title}</span>
                    {t.due && <span className="text-xs text-muted">{t.due}</span>}
                    {t.status !== 'done' && (
                      <button
                        title="Focus on this task"
                        onClick={() => {
                          timer.setTask(t.id);
                          timer.setGoal(g.id);
                          onClose();
                          nav('/focus');
                        }}
                        className="text-muted hover:text-fg p-1"
                      >
                        <Timer size={14} />
                      </button>
                    )}
                    <button
                      onClick={() => void removeWithUndo('tasks', t, 'task')}
                      className="text-muted hover:text-rose-400 p-1"
                      aria-label="Delete task"
                    >
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>
            ) : (
              <Empty icon="📋" title="No tasks linked yet" body="Add concrete steps for this goal right above." />
            )}
          </div>
        )}

        {tab === 'notes' && (
          <Field label="Goal notes & links" hint="Deadlines, workout split, scholarship essay drafts, syllabus...">
            <Textarea
              rows={9}
              value={g.notes ?? ''}
              onChange={(e) => set({ notes: e.target.value })}
              placeholder="Keep all relevant details for this goal in one place..."
            />
          </Field>
        )}

        {goal?.createdAt && <div className="text-xs text-faint">Created {format(goal.createdAt, 'MMM d, yyyy')}</div>}
      </div>
    </Modal>
  );
}
