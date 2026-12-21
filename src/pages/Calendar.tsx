import { useMemo, useRef, useState } from 'react';
import { addDays, format, isSameDay } from 'date-fns';
import { CalendarDays, ChevronLeft, ChevronRight, Wand2, Upload, Trash2, Plus } from 'lucide-react';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, BarChart, Bar, XAxis, YAxis, Legend } from 'recharts';
import { useCol, upsert, patch, remove } from '../lib/store';
import { autoSchedule, evDate, evMin } from '../lib/schedule';
import { useMedia } from '../lib/hooks';
import { toast } from '../lib/bus';
import { award } from '../lib/xp';
import { removeWithUndo } from '../lib/actions';
import { dstr, fmtMin, minToTime, mondayOf, timeToMin, todayStr, cn, sum } from '../lib/utils';
import { Card, PageHeader, Tabs, Button, Modal, Input, Field, Select, Empty, Section } from '../components/ui';
import { TimeGrid, type GridItem } from '../components/TimeGrid';
import { TaskItem } from '../components/TaskItem';
import type { CalEvent } from '../lib/types';

const BLOCKS: Record<NonNullable<CalEvent['block']>, { label: string; color: string; hint: string }> = {
  normal: { label: 'Event', color: '#3b82f6', hint: '' },
  strategic: { label: 'Strategic block', color: '#8b5cf6', hint: '3 hours of uninterrupted, high-value work' },
  buffer: { label: 'Buffer block', color: '#f59e0b', hint: 'Batch email, calls and admin' },
  breakout: { label: 'Breakout block', color: '#10b981', hint: '3 hours for anything but work' },
};

export const CATEGORIES = [
  { key: 'deep', label: 'Deep work', color: '#8b5cf6' },
  { key: 'meetings', label: 'Meetings', color: '#3b82f6' },
  { key: 'admin', label: 'Admin', color: '#64748b' },
  { key: 'learning', label: 'Learning', color: '#06b6d4' },
  { key: 'exercise', label: 'Exercise', color: '#10b981' },
  { key: 'social', label: 'Social', color: '#f97316' },
  { key: 'leisure', label: 'Leisure', color: '#d946ef' },
  { key: 'chores', label: 'Chores', color: '#84cc16' },
  { key: 'commute', label: 'Commute', color: '#a3a3a3' },
  { key: 'wasted', label: 'Wasted', color: '#f43f5e' },
];
const catOf = (k?: string) => CATEGORIES.find((c) => c.key === k);

export default function Calendar() {
  const [tab, setTab] = useState<'week' | 'ideal' | 'audit'>('week');
  return (
    <div>
      <PageHeader icon={<CalendarDays size={20} />} title="Calendar" subtitle="Give every hour a job. Time-block your week, design your ideal one, and audit where time really goes." />
      <Tabs
        className="mb-5"
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'week', label: 'Time blocking' },
          { key: 'ideal', label: 'Ideal week' },
          { key: 'audit', label: 'Time audit' },
        ]}
      />
      {tab === 'week' && <WeekTab />}
      {tab === 'ideal' && <IdealTab />}
      {tab === 'audit' && <AuditTab />}
    </div>
  );
}

function WeekTab() {
  const events = useCol('events');
  const tasks = useCol('tasks');
  const mobile = useMedia('(max-width: 767px)');
  const [anchor, setAnchor] = useState(new Date());
  const [editing, setEditing] = useState<Partial<CalEvent> | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const days = mobile ? [anchor] : Array.from({ length: 7 }, (_, i) => addDays(mondayOf(anchor), i));
  const dayKeys = days.map(dstr);
  const items: GridItem[] = events
    .filter((e) => dayKeys.includes(evDate(e)))
    .map((e) => ({
      id: e.id,
      col: dayKeys.indexOf(evDate(e)),
      start: evMin(e.start),
      end: evMin(e.end) || 24 * 60,
      title: e.title,
      color: e.color ?? BLOCKS[e.block ?? 'normal'].color,
      sub: e.block && e.block !== 'normal' ? BLOCKS[e.block].label : catOf(e.category)?.label,
      done: e.done || (!!e.taskId && tasks.find((t) => t.id === e.taskId)?.status === 'done'),
    }));
  const unscheduled = tasks.filter((t) => t.status !== 'done' && !t.parentId && !events.some((e) => e.taskId === t.id)).sort((a, b) => (a.due ?? '9').localeCompare(b.due ?? '9') || a.priority - b.priority);
  const nowCol = dayKeys.indexOf(todayStr());

  const importIcs = async (file: File) => {
    const text = (await file.text()).replace(/\r?\n[ \t]/g, '');
    const blocks = text.split('BEGIN:VEVENT').slice(1);
    const parse = (v?: string) => {
      if (!v) return null;
      const m = v.match(/(\d{4})(\d{2})(\d{2})(?:T(\d{2})(\d{2}))?(Z)?/);
      if (!m) return null;
      const d = m[6] ? new Date(Date.UTC(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0))) : new Date(+m[1], +m[2] - 1, +m[3], +(m[4] ?? 0), +(m[5] ?? 0));
      return format(d, "yyyy-MM-dd'T'HH:mm");
    };
    let n = 0;
    for (const b of blocks) {
      const get = (k: string) => b.match(new RegExp(`\\n${k}[^:]*:([^\\n\\r]*)`))?.[1];
      const start = parse(get('DTSTART'));
      const end = parse(get('DTEND')) ?? start;
      const uidv = get('UID');
      if (!start || !end) continue;
      await upsert('events', { id: uidv ? `ics_${uidv.replace(/[^\w-]/g, '').slice(0, 80)}` : undefined, title: (get('SUMMARY') ?? 'Event').replace(/\\,/g, ','), start, end: end > start ? end : start.slice(0, 11) + '23:59', source: 'ics', block: 'normal', color: '#64748b' });
      n++;
    }
    toast(`Imported ${n} events`, undefined, 'success');
  };

  return (
    <div className="grid xl:grid-cols-[1fr_280px] gap-5">
      <div className="space-y-3 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => setAnchor(addDays(anchor, mobile ? -1 : -7))} aria-label="Previous">
            <ChevronLeft size={16} />
          </Button>
          <Button size="sm" onClick={() => setAnchor(new Date())}>
            Today
          </Button>
          <Button size="sm" onClick={() => setAnchor(addDays(anchor, mobile ? 1 : 7))} aria-label="Next">
            <ChevronRight size={16} />
          </Button>
          <span className="font-semibold ml-2">{mobile ? format(anchor, 'EEEE, MMM d') : `${format(days[0], 'MMM d')} – ${format(days[6], 'MMM d, yyyy')}`}</span>
          <div className="flex-1" />
          <Button size="sm" variant="soft" icon={<Wand2 size={14} />} onClick={async () => toast(`Scheduled ${await autoSchedule(dstr(isSameDay(anchor, new Date()) || mobile ? anchor : new Date()))} tasks`, undefined, 'success')}>
            Auto-schedule
          </Button>
          <Button size="sm" icon={<Upload size={14} />} onClick={() => fileRef.current?.click()}>
            Import .ics
          </Button>
          <input ref={fileRef} type="file" accept=".ics,text/calendar" hidden onChange={(e) => e.target.files?.[0] && void importIcs(e.target.files[0])} />
        </div>
        <div className="flex flex-wrap gap-3 text-[11px] text-muted">
          {Object.entries(BLOCKS).map(([k, b]) => (
            <span key={k} className="flex items-center gap-1.5" title={b.hint}>
              <span className="w-2.5 h-2.5 rounded-sm" style={{ background: b.color }} /> {b.label}
            </span>
          ))}
          <span className="text-faint">· drag on the grid to create a block, drag tasks in from the side</span>
        </div>
        <TimeGrid
          columns={days.map((d) => ({ key: dstr(d), label: format(d, 'EEE'), sub: format(d, 'd'), highlight: dstr(d) === todayStr() }))}
          items={items}
          nowCol={nowCol >= 0 ? nowCol : undefined}
          onCreate={(col, a, b) => setEditing({ start: `${dayKeys[col]}T${minToTime(a)}`, end: `${dayKeys[col]}T${minToTime(b)}`, block: 'normal', title: '' })}
          onChange={(id, col, a, b) => void patch('events', id, { start: `${dayKeys[col]}T${minToTime(a)}`, end: `${dayKeys[col]}T${minToTime(b)}` })}
          onClick={(id) => setEditing(events.find((e) => e.id === id) ?? null)}
          onDropTask={async (col, m, taskId) => {
            const t = tasks.find((x) => x.id === taskId);
            if (!t) return;
            const dur = t.estimate ?? 30;
            await upsert('events', { title: t.title, start: `${dayKeys[col]}T${minToTime(m)}`, end: `${dayKeys[col]}T${minToTime(Math.min(m + dur, 1439))}`, taskId, block: 'normal', source: 'manual' });
            if (!t.due || t.due !== dayKeys[col]) await patch('tasks', taskId, { due: dayKeys[col] });
          }}
        />
      </div>
      <Card className="!p-3 h-max xl:sticky xl:top-20">
        <div className="font-semibold text-sm px-2 mb-1">Unscheduled tasks</div>
        <div className="text-[11px] text-muted px-2 mb-2">Drag onto the calendar to time-block</div>
        <div className="max-h-[60vh] overflow-y-auto">
          {unscheduled.slice(0, 40).map((t) => (
            <TaskItem key={t.id} task={t} draggable compact />
          ))}
          {!unscheduled.length && <div className="text-sm text-muted px-2 py-4">Everything has a time. 🎉</div>}
        </div>
      </Card>
      <EventEditor ev={editing} onClose={() => setEditing(null)} />
    </div>
  );
}

function EventEditor({ ev, onClose }: { ev: Partial<CalEvent> | null; onClose: () => void }) {
  const [e, setE] = useState<Partial<CalEvent>>({});
  const [key, setKey] = useState('');
  const k = ev ? ev.id ?? ev.start ?? 'new' : '';
  if (k !== key) {
    setKey(k);
    if (ev) setE(ev);
  }
  const save = async () => {
    if (!e.title?.trim()) return;
    if (e.done && !ev?.done) await award(5, 'Completed time block', 'discipline');
    await upsert('events', { ...e, title: e.title.trim() } as CalEvent);
    onClose();
  };
  return (
    <Modal
      open={!!ev}
      onClose={onClose}
      title={ev?.id ? 'Edit block' : 'New block'}
      footer={
        <>
          {ev?.id && (
            <Button
              variant="danger"
              icon={<Trash2 size={15} />}
              onClick={() => {
                void removeWithUndo('events', ev as CalEvent, 'event');
                onClose();
              }}
            >
              Delete
            </Button>
          )}
          <div className="flex-1" />
          <Button variant="primary" onClick={() => void save()}>
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-4">
        <Input autoFocus value={e.title ?? ''} onChange={(x) => setE({ ...e, title: x.target.value })} placeholder="What will you do?" onKeyDown={(x) => x.key === 'Enter' && void save()} className="!text-lg font-semibold" />
        <div className="grid grid-cols-3 gap-3">
          <Field label="Date">
            <Input type="date" value={e.start?.slice(0, 10) ?? ''} onChange={(x) => setE({ ...e, start: `${x.target.value}T${e.start?.slice(11) ?? '09:00'}`, end: `${x.target.value}T${e.end?.slice(11) ?? '10:00'}` })} />
          </Field>
          <Field label="Start">
            <Input type="time" value={e.start?.slice(11) ?? ''} onChange={(x) => setE({ ...e, start: `${e.start?.slice(0, 10)}T${x.target.value}` })} />
          </Field>
          <Field label="End">
            <Input type="time" value={e.end?.slice(11) ?? ''} onChange={(x) => setE({ ...e, end: `${e.end?.slice(0, 10)}T${x.target.value}` })} />
          </Field>
        </div>
        <Field label="Block type (12 Week Year performance blocks)">
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(BLOCKS).map(([k, b]) => (
              <button key={k} type="button" onClick={() => setE({ ...e, block: k as CalEvent['block'] })} className={cn('p-2.5 rounded-xl border text-left text-sm', e.block === k ? 'border-transparent' : 'border-line bg-surface-2')} style={e.block === k ? { background: `color-mix(in srgb, ${b.color} 20%, transparent)`, boxShadow: `0 0 0 1.5px ${b.color}` } : undefined}>
                <div className="font-semibold" style={{ color: b.color }}>
                  {b.label}
                </div>
                {b.hint && <div className="text-[11px] text-muted">{b.hint}</div>}
              </button>
            ))}
          </div>
        </Field>
        <Field label="Category (for time tracking)">
          <Select value={e.category ?? ''} onChange={(x) => setE({ ...e, category: x.target.value || undefined })}>
            <option value="">None</option>
            {CATEGORIES.map((c) => (
              <option key={c.key} value={c.key}>
                {c.label}
              </option>
            ))}
          </Select>
        </Field>
        {ev?.id && (
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={!!e.done} onChange={(x) => setE({ ...e, done: x.target.checked })} /> Mark as done
          </label>
        )}
      </div>
    </Modal>
  );
}

function IdealTab() {
  const blocks = useCol('idealBlocks');
  const events = useCol('events');
  const [editing, setEditing] = useState<Partial<(typeof blocks)[number]> | null>(null);
  const DAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
  const toCol = (day: number) => (day + 6) % 7; // 0=Sun stored → col 6
  const items: GridItem[] = blocks.map((b) => ({ id: b.id, col: toCol(b.day), start: timeToMin(b.start), end: timeToMin(b.end), title: b.title, color: catOf(b.category)?.color ?? '#8b5cf6', sub: catOf(b.category)?.label }));
  const mon = mondayOf(new Date());
  const weekKeys = Array.from({ length: 7 }, (_, i) => dstr(addDays(mon, i)));
  const comparison = CATEGORIES.map((c) => ({
    name: c.label,
    ideal: sum(blocks.filter((b) => b.category === c.key).map((b) => timeToMin(b.end) - timeToMin(b.start))) / 60,
    actual: sum(events.filter((e) => e.category === c.key && weekKeys.includes(evDate(e))).map((e) => evMin(e.end) - evMin(e.start))) / 60,
  })).filter((x) => x.ideal || x.actual);
  return (
    <div className="space-y-5">
      <p className="text-sm text-muted max-w-3xl">Design the week you would live if you were fully in control. Then compare it against reality and close the gap, one block at a time.</p>
      <TimeGrid
        columns={DAYS.map((d) => ({ key: d, label: d }))}
        items={items}
        onCreate={(col, a, b) => setEditing({ day: (col + 1) % 7, start: minToTime(a), end: minToTime(b), category: 'deep', title: '' })}
        onChange={(id, col, a, b) => void patch('idealBlocks', id, { day: (col + 1) % 7, start: minToTime(a), end: minToTime(b) })}
        onClick={(id) => setEditing(blocks.find((b) => b.id === id) ?? null)}
      />
      {comparison.length > 0 && (
        <Card>
          <Section title="Ideal vs this week (hours)">
            <div className="h-64">
              <ResponsiveContainer>
                <BarChart data={comparison}>
                  <XAxis dataKey="name" tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <YAxis tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip cursor={{ fill: 'var(--surface-2)' }} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12 }} />
                  <Legend />
                  <Bar dataKey="ideal" fill="var(--accent)" radius={[6, 6, 0, 0]} />
                  <Bar dataKey="actual" fill="var(--accent-2)" radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Section>
        </Card>
      )}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title="Ideal week block"
        footer={
          <>
            {editing?.id && (
              <Button
                variant="danger"
                icon={<Trash2 size={15} />}
                onClick={() => {
                  void remove('idealBlocks', editing.id!);
                  setEditing(null);
                }}
              />
            )}
            <div className="flex-1" />
            <Button
              variant="primary"
              onClick={async () => {
                if (!editing?.title?.trim()) return;
                await upsert('idealBlocks', editing as never);
                setEditing(null);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        {editing && (
          <div className="space-y-3">
            <Input autoFocus value={editing.title ?? ''} onChange={(e) => setEditing({ ...editing, title: e.target.value })} placeholder="Deep work, Study session, Family dinner…" />
            <div className="grid grid-cols-3 gap-3">
              <Field label="Category">
                <Select value={editing.category} onChange={(e) => setEditing({ ...editing, category: e.target.value })}>
                  {CATEGORIES.map((c) => (
                    <option key={c.key} value={c.key}>
                      {c.label}
                    </option>
                  ))}
                </Select>
              </Field>
              <Field label="Start">
                <Input type="time" value={editing.start} onChange={(e) => setEditing({ ...editing, start: e.target.value })} />
              </Field>
              <Field label="End">
                <Input type="time" value={editing.end} onChange={(e) => setEditing({ ...editing, end: e.target.value })} />
              </Field>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}

function AuditTab() {
  const logs = useCol('timeLogs');
  const [date, setDate] = useState(todayStr());
  const now = new Date();
  const [start, setStart] = useState(minToTime(Math.max(0, now.getHours() * 60 - 60)));
  const [end, setEnd] = useState(minToTime(now.getHours() * 60));
  const [cat, setCat] = useState('deep');
  const [note, setNote] = useState('');
  const day = logs.filter((l) => l.date === date).sort((a, b) => a.start.localeCompare(b.start));
  const week = useMemo(() => {
    const keys = Array.from({ length: 7 }, (_, i) => dstr(addDays(new Date(), -i)));
    return CATEGORIES.map((c) => ({ ...c, value: sum(logs.filter((l) => keys.includes(l.date) && l.category === c.key).map((l) => l.minutes)) })).filter((c) => c.value > 0);
  }, [logs]);
  const add = async () => {
    const minutes = timeToMin(end) - timeToMin(start);
    if (minutes <= 0) return toast('End must be after start', undefined, 'error');
    await upsert('timeLogs', { date, start, end, minutes, category: cat, note: note || undefined });
    await award(2, 'Time audit entry', 'wisdom');
    setStart(end);
    setNote('');
  };
  const total = sum(week.map((w) => w.value));
  return (
    <div className="grid lg:grid-cols-2 gap-6">
      <div className="space-y-4">
        <Card>
          <div className="font-semibold mb-3">Log time</div>
          <div className="grid grid-cols-3 gap-2">
            <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
            <Input type="time" value={start} onChange={(e) => setStart(e.target.value)} />
            <Input type="time" value={end} onChange={(e) => setEnd(e.target.value)} />
          </div>
          <div className="flex flex-wrap gap-1.5 my-3">
            {CATEGORIES.map((c) => (
              <button key={c.key} onClick={() => setCat(c.key)} className={cn('px-2.5 py-1 rounded-lg text-xs font-medium border transition', cat === c.key ? 'text-white border-transparent' : 'border-line text-muted')} style={cat === c.key ? { background: c.color } : undefined}>
                {c.label}
              </button>
            ))}
          </div>
          <div className="flex gap-2">
            <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="Note (optional)" onKeyDown={(e) => e.key === 'Enter' && void add()} />
            <Button variant="primary" icon={<Plus size={15} />} onClick={() => void add()}>
              Log
            </Button>
          </div>
        </Card>
        <Card className="!p-3">
          <div className="font-semibold text-sm px-2 mb-2">{format(new Date(date + 'T00:00'), 'EEEE, MMM d')}</div>
          {day.length ? (
            day.map((l) => (
              <div key={l.id} className="flex items-center gap-3 px-2 py-2 rounded-xl hover:bg-surface-2 group">
                <span className="w-2 h-8 rounded-full" style={{ background: catOf(l.category)?.color }} />
                <span className="text-xs text-muted tabular-nums w-24">
                  {l.start}–{l.end}
                </span>
                <span className="flex-1 text-sm">
                  {catOf(l.category)?.label} {l.note && <span className="text-muted">· {l.note}</span>}
                </span>
                <span className="text-xs text-muted">{fmtMin(l.minutes)}</span>
                <button className="opacity-0 group-hover:opacity-100 text-muted hover:text-rose-400" onClick={() => void remove('timeLogs', l.id)} aria-label="Delete entry">
                  <Trash2 size={14} />
                </button>
              </div>
            ))
          ) : (
            <Empty icon="⏱️" title="Nothing logged" body="Log what you did in each block. After a week, the truth about your time appears." />
          )}
        </Card>
      </div>
      <Card>
        <div className="font-semibold mb-1">Last 7 days</div>
        <div className="text-xs text-muted mb-3">{fmtMin(total)} tracked</div>
        {week.length ? (
          <>
            <div className="h-64">
              <ResponsiveContainer>
                <PieChart>
                  <Pie data={week} dataKey="value" nameKey="label" innerRadius="55%" outerRadius="85%" paddingAngle={2} stroke="none">
                    {week.map((w) => (
                      <Cell key={w.key} fill={w.color} />
                    ))}
                  </Pie>
                  <Tooltip formatter={(v) => fmtMin(Number(v))} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12 }} />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="space-y-1.5 mt-2">
              {week
                .sort((a, b) => b.value - a.value)
                .map((w) => (
                  <div key={w.key} className="flex items-center gap-2 text-sm">
                    <span className="w-2.5 h-2.5 rounded-sm" style={{ background: w.color }} />
                    <span className="flex-1">{w.label}</span>
                    <span className="text-muted tabular-nums">{fmtMin(w.value)}</span>
                    <span className="text-faint text-xs w-10 text-right">{Math.round((w.value / total) * 100)}%</span>
                  </div>
                ))}
            </div>
          </>
        ) : (
          <Empty icon="🥧" title="No data yet" />
        )}
      </Card>
    </div>
  );
}
