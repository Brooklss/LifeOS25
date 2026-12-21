import { useEffect, useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import { addDays, format } from 'date-fns';
import { Timer, Play, Pause, X, Plus, Volume2, Headphones, SkipForward } from 'lucide-react';
import { BarChart, Bar, XAxis, ResponsiveContainer, Tooltip, Cell } from 'recharts';
import { useTimer, timer, type TimerMode } from '../lib/timer';
import { useCol, patch } from '../lib/store';
import { useSettings } from '../lib/settings';
import { playAmbient, setAmbientVolume, type Ambient } from '../lib/audio';
import { on } from '../lib/bus';
import { useLocal } from '../lib/hooks';
import { award } from '../lib/xp';
import { requestNotifications } from '../lib/notify';
import { cn, dstr, fmtClock, fmtMin, sum, todayStr } from '../lib/utils';
import { Card, PageHeader, Button, Tabs, Select, Modal, Textarea, Chip, Heatmap, Section, Stat } from '../components/ui';
import { Plant } from '../components/Plant';

const MODES: { key: TimerMode; label: string }[] = [
  { key: 'focus', label: 'Pomodoro' },
  { key: 'short', label: 'Short break' },
  { key: 'long', label: 'Long break' },
  { key: 'deep', label: 'Deep 90' },
  { key: 'custom', label: 'Custom' },
];
const SOUNDS: { key: Ambient; label: string; emoji: string }[] = [
  { key: 'off', label: 'Silence', emoji: '🔇' },
  { key: 'rain', label: 'Rain', emoji: '🌧️' },
  { key: 'ocean', label: 'Ocean', emoji: '🌊' },
  { key: 'fire', label: 'Fireplace', emoji: '🔥' },
  { key: 'brown', label: 'Brown noise', emoji: '🟤' },
  { key: 'pink', label: 'Pink noise', emoji: '🩷' },
  { key: 'white', label: 'White noise', emoji: '⚪' },
];
const DISTRACTIONS = ['Phone', 'Social media', 'Email', 'Chat', 'People', 'Hunger', 'Noise', 'Wandering mind', 'Tiredness'];

export default function Focus() {
  const t = useTimer();
  const [s] = useSettings();
  const tasks = useCol('tasks');
  const goals = useCol('goals').filter((g) => g.status === 'active');
  const sessions = useCol('focusSessions');
  const [sound, setSound] = useLocal<Ambient>('lifeos.ambient', 'off');
  const [vol, setVol] = useLocal('lifeos.ambientVol', 0.5);
  const [custom, setCustom] = useLocal('lifeos.customMin', 50);
  const [after, setAfter] = useState<{ id: string; minutes: number } | null>(null);

  useEffect(() => on('focusDone', ({ sessionId, minutes }) => setAfter({ id: sessionId, minutes })), []);
  useEffect(() => () => playAmbient('off'), []);
  useEffect(() => {
    if (t.running && t.isFocus && sound !== 'off') playAmbient(sound, vol);
    if (!t.running) playAmbient('off');
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [t.running, t.isFocus, sound]);

  const progress = 1 - t.left / t.total;
  const today = todayStr();
  const completed = sessions.filter((x) => x.completed);
  const todayMin = sum(completed.filter((x) => dstr(new Date(x.start)) === today).map((x) => x.minutes));
  const heat = useMemo(() => {
    const m: Record<string, number> = {};
    for (const x of completed) {
      const k = dstr(new Date(x.start));
      m[k] = (m[k] ?? 0) + x.minutes;
    }
    return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, Math.min(1, v / s.focusGoal)]));
  }, [completed, s.focusGoal]);
  const week = Array.from({ length: 7 }, (_, i) => {
    const d = addDays(new Date(), i - 6);
    const k = dstr(d);
    return { day: format(d, 'EEE'), min: sum(completed.filter((x) => dstr(new Date(x.start)) === k).map((x) => x.minutes)), today: k === today };
  });
  let streak = 0;
  for (let i = 0; i < 365; i++) {
    const k = dstr(addDays(new Date(), -i));
    if (heat[k]) streak++;
    else if (i > 0) break;
  }
  const garden = sessions.filter((x) => Date.now() - x.start < 7 * 86400000).sort((a, b) => a.start - b.start);
  const totalHours = sum(completed.map((x) => x.minutes)) / 60;
  const avgFlow = completed.filter((x) => x.flow).length ? sum(completed.filter((x) => x.flow).map((x) => x.flow!)) / completed.filter((x) => x.flow).length : 0;
  const openTasks = tasks.filter((x) => x.status !== 'done' && !x.parentId);
  const task = tasks.find((x) => x.id === t.taskId);
  const goal = goals.find((x) => x.id === (t.goalId ?? task?.goalId));

  return (
    <div className="space-y-6">
      <PageHeader
        icon={<Timer size={20} />}
        title="Focus"
        subtitle={s.minimalMode ? 'Single-task deep work. Hours count toward your linked goal.' : 'One task. Full attention. Grow your garden, one session at a time.'}
      />
      <div className="grid lg:grid-cols-[1.3fr_1fr] gap-6">
        <Card className="!p-6 sm:!p-8 flex flex-col items-center relative overflow-hidden">
          {t.running && t.isFocus && <div className="absolute inset-0 grad-bg opacity-[0.06] breathe" />}
          <Tabs value={t.mode} onChange={(m) => timer.setMode(m, m === 'custom' ? custom : undefined)} tabs={MODES} size="sm" className="relative mb-6" />
          <div className="relative">
            <svg width={280} height={280} className="-rotate-90 max-w-[76vw] h-auto" viewBox="0 0 300 300">
              <defs>
                <linearGradient id="fg" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0" stopColor={t.isFocus ? 'var(--accent)' : '#10b981'} />
                  <stop offset="1" stopColor={t.isFocus ? 'var(--accent-2)' : '#84cc16'} />
                </linearGradient>
              </defs>
              <circle cx="150" cy="150" r="138" fill="none" stroke="var(--surface-3)" strokeWidth="10" />
              <circle cx="150" cy="150" r="138" fill="none" stroke="url(#fg)" strokeWidth="10" strokeLinecap="round" strokeDasharray={2 * Math.PI * 138} strokeDashoffset={2 * Math.PI * 138 * (1 - progress)} style={{ transition: 'stroke-dashoffset 0.5s linear' }} />
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              {!s.minimalMode && (t.isFocus ? <Plant kind={t.plant} growth={progress} size={120} /> : <div className="text-6xl mb-4">☕</div>)}
              <div className="text-5xl sm:text-6xl font-black tabular-nums tracking-tight">{fmtClock(t.left)}</div>
              <div className="text-xs text-muted mt-1 uppercase tracking-widest">{t.isFocus ? `Session ${t.cycle + 1}` : 'Break time'}</div>
              {goal && <div className="text-xs text-muted mt-2 max-w-[180px] truncate">{goal.title}</div>}
            </div>
          </div>
          <div className="relative flex items-center gap-3 mt-6">
            {t.running ? (
              <Button size="lg" onClick={() => timer.pause()} icon={<Pause size={18} />}>
                Pause
              </Button>
            ) : (
              <Button
                size="lg"
                variant="primary"
                className="!px-10"
                onClick={() => {
                  void requestNotifications();
                  timer.start();
                }}
                icon={<Play size={18} />}
              >
                {t.left < t.total ? 'Resume' : 'Start'}
              </Button>
            )}
            <Button size="lg" variant="ghost" onClick={() => timer.addMinutes(5)} title="Add 5 minutes" icon={<Plus size={16} />}>
              5
            </Button>
            {t.isFocus ? (
              (t.running || t.left < t.total) && (
                <Button size="lg" variant="ghost" onClick={() => void timer.abandon()} title="Give up (your plant withers)" icon={<X size={16} />} />
              )
            ) : (
              <Button size="lg" variant="ghost" onClick={() => timer.skip()} title="Skip break" icon={<SkipForward size={16} />} />
            )}
          </div>
          {t.mode === 'custom' && !t.running && (
            <div className="relative flex items-center gap-3 mt-4 w-64">
              <input
                type="range"
                min={5}
                max={180}
                step={5}
                value={custom}
                onChange={(e) => {
                  setCustom(Number(e.target.value));
                  timer.setMode('custom', Number(e.target.value));
                }}
                className="flex-1"
              />
              <span className="text-sm tabular-nums w-14">{custom} min</span>
            </div>
          )}
          <div className="relative w-full max-w-md mt-6 space-y-2">
            <div className="grid sm:grid-cols-2 gap-2">
              <Select
                value={t.goalId ?? ''}
                onChange={(e) => timer.setGoal(e.target.value || undefined)}
              >
                <option value="">Goal (optional)</option>
                {goals.map((g) => (
                  <option key={g.id} value={g.id}>
                    {g.title}
                  </option>
                ))}
              </Select>
              <Select
                value={t.taskId ?? ''}
                onChange={(e) => {
                  const id = e.target.value || undefined;
                  timer.setTask(id);
                  const picked = openTasks.find((x) => x.id === id);
                  if (picked?.goalId && !t.goalId) timer.setGoal(picked.goalId);
                }}
              >
                <option value="">Task (optional)</option>
                {openTasks.map((x) => (
                  <option key={x.id} value={x.id}>
                    {x.title}
                  </option>
                ))}
              </Select>
            </div>
            {(task || goal) && t.running && (
              <p className="text-center text-sm mt-1 text-muted">
                Working on <b className="text-fg">{task?.title ?? goal?.title}</b>
              </p>
            )}
          </div>
        </Card>

        <div className="space-y-4">
          <Card>
            <div className="flex items-center gap-2 font-semibold mb-3">
              <Headphones size={16} className="text-accent" /> Soundscape
            </div>
            <div className="grid grid-cols-4 gap-2">
              {SOUNDS.map((x) => (
                <button
                  key={x.key}
                  onClick={() => {
                    setSound(x.key);
                    playAmbient(t.running || x.key === 'off' ? x.key : x.key, vol);
                    if (!t.running && x.key !== 'off') setTimeout(() => !timer.get().running && playAmbient('off'), 4000);
                  }}
                  className={cn('p-2 rounded-xl text-center text-[11px] border transition', sound === x.key ? 'border-accent bg-accent/15 text-fg' : 'border-line bg-surface-2 text-muted')}
                >
                  <div className="text-xl">{x.emoji}</div>
                  {x.label}
                </button>
              ))}
            </div>
            <div className="flex items-center gap-2 mt-3">
              <Volume2 size={15} className="text-muted" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={vol}
                onChange={(e) => {
                  setVol(Number(e.target.value));
                  setAmbientVolume(Number(e.target.value));
                }}
                className="flex-1"
              />
            </div>
            <p className="text-[11px] text-faint mt-2">Plays during focus sessions. Tap a sound to preview it.</p>
          </Card>
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Today" value={fmtMin(todayMin)} sub={`goal ${fmtMin(s.focusGoal)}`} />
            <Stat label="Streak" value={`${streak}🔥`} sub="days with focus" />
            <Stat label="All time" value={`${totalHours.toFixed(1)}h`} sub={`${completed.length} sessions`} />
            <Stat label="Avg flow" value={avgFlow ? avgFlow.toFixed(1) : '–'} sub="out of 5" />
          </div>
          <Card>
            <div className="text-sm font-semibold mb-2">This week</div>
            <div className="h-32">
              <ResponsiveContainer>
                <BarChart data={week}>
                  <XAxis dataKey="day" tick={{ fill: 'var(--muted)', fontSize: 11 }} axisLine={false} tickLine={false} />
                  <Tooltip formatter={(v) => fmtMin(Number(v))} cursor={{ fill: 'var(--surface-2)' }} contentStyle={{ background: 'var(--surface)', border: '1px solid var(--line)', borderRadius: 12 }} />
                  <Bar dataKey="min" radius={[6, 6, 0, 0]}>
                    {week.map((w, i) => (
                      <Cell key={i} fill={w.today ? 'var(--accent)' : 'color-mix(in srgb, var(--accent) 45%, transparent)'} />
                    ))}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </Card>
        </div>
      </div>

      {!s.minimalMode && (
        <Card>
          <Section title={`Your garden · last 7 days · ${garden.filter((g) => g.completed).length} grown, ${garden.filter((g) => !g.completed).length} withered`}>
            {garden.length ? (
              <div className="flex flex-wrap gap-1 p-3 rounded-2xl bg-gradient-to-b from-transparent to-emerald-900/20">
                {garden.map((g) => (
                  <motion.div key={g.id} initial={{ scale: 0, y: 10 }} animate={{ scale: 1, y: 0 }} title={`${format(g.start, 'EEE HH:mm')} · ${g.minutes}m${g.flow ? ` · flow ${g.flow}/5` : ''}`}>
                    <Plant kind={g.plant} withered={!g.completed} size={56} />
                  </motion.div>
                ))}
              </div>
            ) : (
              <p className="text-sm text-muted">Complete a session to plant your first tree. 🌱</p>
            )}
          </Section>
        </Card>
      )}

      <Card>
        <Section title="Deep work heatmap">
          <Heatmap values={heat} weeks={30} />
        </Section>
      </Card>

      <AfterSession data={after} onClose={() => setAfter(null)} />
    </div>
  );
}

function AfterSession({ data, onClose }: { data: { id: string; minutes: number } | null; onClose: () => void }) {
  const [flow, setFlow] = useState(0);
  const [dist, setDist] = useState<string[]>([]);
  const [note, setNote] = useState('');
  const save = async () => {
    if (data) {
      await patch('focusSessions', data.id, { flow: flow || undefined, distractions: dist, note: note || undefined });
      if (flow) await award(2, 'Session reflection', 'wisdom');
    }
    setFlow(0);
    setDist([]);
    setNote('');
    onClose();
  };
  return (
    <Modal open={!!data} onClose={() => void save()} title="🌳 Session complete!" footer={<Button variant="primary" onClick={() => void save()}>Save & take a break</Button>}>
      <div className="space-y-5">
        <p className="text-sm text-muted">
          {data?.minutes} minutes of focus. +{data?.minutes} XP. How did it go?
        </p>
        <div>
          <div className="text-xs font-medium text-muted uppercase tracking-wide mb-2">Flow state</div>
          <div className="flex gap-2">
            {[1, 2, 3, 4, 5].map((n) => (
              <button key={n} onClick={() => setFlow(n)} className={cn('flex-1 py-3 rounded-xl text-xl border transition', flow === n ? 'border-accent bg-accent/15' : 'border-line bg-surface-2')}>
                {['😵', '😕', '😐', '😌', '🚀'][n - 1]}
              </button>
            ))}
          </div>
        </div>
        <div>
          <div className="text-xs font-medium text-muted uppercase tracking-wide mb-2">What pulled you away?</div>
          <div className="flex flex-wrap gap-1.5">
            {DISTRACTIONS.map((d) => (
              <Chip key={d} active={dist.includes(d)} onClick={() => setDist(dist.includes(d) ? dist.filter((x) => x !== d) : [...dist, d])}>
                {d}
              </Chip>
            ))}
          </div>
        </div>
        <Textarea rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you get done?" />
      </div>
    </Modal>
  );
}
