import { useEffect, useMemo, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { Bot, Send, Square, Trash2, KeyRound } from 'lucide-react';
import { useCol } from '../lib/store';
import { useSettings } from '../lib/settings';
import { buildDays, insights } from '../lib/metrics';
import { streamCoach, aiErrorMessage, hasApiKey, type ChatMsg } from '../lib/ai';
import { useLocal } from '../lib/hooks';
import { renderMarkdown } from '../lib/markdown';
import { avg, cn, fmtMin, sum, todayStr } from '../lib/utils';
import { cycleWeek } from '../lib/cycle';
import { Card, PageHeader, Button, Empty } from '../components/ui';

const QUICK = [
  { label: 'Summarize my week', prompt: 'Summarize my last 7 days: what went well, what slipped, and 3 specific things to focus on next week.' },
  { label: 'Plan my day', prompt: 'Based on my open tasks, goals and energy patterns, help me plan today. Pick my top 3 priorities and suggest when to do deep work.' },
  { label: 'Break down a goal', prompt: 'Pick my most important active goal and break it into weekly tactics for a 12 Week Year plan. Make each tactic specific and measurable.' },
  { label: 'Analyze my habits', prompt: 'Look at my habits and streaks. Which are working, which are failing, and how can I redesign the failing ones using Atomic Habits principles?' },
  { label: 'Why am I tired?', prompt: 'Look at my sleep, mood, energy and workout data. What patterns do you see, and what should I change?' },
  { label: 'Hold me accountable', prompt: 'Be a tough but kind accountability coach. Review my 12-week execution score and tell me honestly where I am falling short.' },
];

export default function Coach() {
  const [s] = useSettings();
  const [msgs, setMsgs] = useLocal<ChatMsg[]>('lifeos.coachChat', []);
  const [input, setInput] = useState('');
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState('');
  const [error, setError] = useState('');
  const abort = useRef<AbortController | null>(null);
  const end = useRef<HTMLDivElement>(null);
  const ctx = useContextSummary();
  useEffect(() => end.current?.scrollIntoView({ behavior: 'smooth' }), [msgs, draft]);

  if (!hasApiKey())
    return (
      <div>
        <PageHeader icon={<Bot size={20} />} title="AI Coach" subtitle="A coach that knows your goals, habits and data." />
        <Card>
          <Empty
            icon={<KeyRound size={36} className="mx-auto text-muted" />}
            title="Add your Anthropic API key"
            body="The coach runs on Claude using your own API key. The key stays on this device and is never synced."
            action={
              <Link to="/settings#ai">
                <Button variant="primary">Open settings</Button>
              </Link>
            }
          />
        </Card>
      </div>
    );

  const send = async (text: string) => {
    if (!text.trim() || busy) return;
    const next: ChatMsg[] = [...msgs, { role: 'user', content: text.trim() }];
    setMsgs(next);
    setInput('');
    setBusy(true);
    setError('');
    setDraft('');
    abort.current = new AbortController();
    let acc = '';
    try {
      const system = `You are LifeOS Coach, a warm, direct and practical personal productivity and life coach inside the user's LifeOS app. You draw on Ali Abdaal (Feel-Good Productivity), James Clear (Atomic Habits), Cal Newport (Deep Work), David Allen (GTD) and The 12 Week Year. Be specific and use the user's real data below. Keep answers concise and skimmable with short headings or bullets. Never invent data that is not shown. Today is ${todayStr()}.\n\nUSER DATA SNAPSHOT:\n${ctx}`;
      const full = await streamCoach(system, next.slice(-20), (t) => {
        acc += t;
        setDraft(acc);
      }, abort.current.signal);
      setMsgs([...next, { role: 'assistant', content: full }]);
    } catch (e) {
      if (abort.current?.signal.aborted) {
        if (acc) setMsgs([...next, { role: 'assistant', content: acc + '\n\n_(stopped)_' }]);
      } else setError(aiErrorMessage(e));
    } finally {
      setBusy(false);
      setDraft('');
    }
  };

  return (
    <div className="flex flex-col h-[calc(100vh-8rem)] md:h-[calc(100vh-6rem)] max-w-3xl mx-auto">
      <PageHeader
        icon={<Bot size={20} />}
        title="AI Coach"
        subtitle={`${s.aiModel} · reads a summary of your data`}
        actions={
          msgs.length > 0 && (
            <Button size="sm" variant="ghost" icon={<Trash2 size={14} />} onClick={() => setMsgs([])}>
              Clear
            </Button>
          )
        }
      />
      <div className="flex-1 overflow-y-auto space-y-4 pb-4">
        {!msgs.length && !busy && (
          <div className="grid sm:grid-cols-2 gap-2 pt-4">
            {QUICK.map((q) => (
              <button key={q.label} onClick={() => void send(q.prompt)} className="text-left p-4 rounded-2xl border border-line hover:bg-surface-2 transition">
                <div className="font-semibold text-sm">{q.label}</div>
                <div className="text-xs text-muted mt-1 line-clamp-2">{q.prompt}</div>
              </button>
            ))}
          </div>
        )}
        {msgs.map((m, i) => (
          <Bubble key={i} m={m} />
        ))}
        {busy && <Bubble m={{ role: 'assistant', content: draft || '…' }} />}
        {error && <div className="text-sm text-rose-400 p-3 rounded-xl bg-rose-500/10">{error}</div>}
        <div ref={end} />
      </div>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void send(input);
        }}
        className="flex gap-2 pt-2 border-t border-line"
      >
        <textarea
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void send(input);
            }
          }}
          rows={1}
          placeholder="Ask your coach anything…"
          className="input flex-1 resize-none"
        />
        {busy ? (
          <Button type="button" onClick={() => abort.current?.abort()} aria-label="Stop">
            <Square size={16} />
          </Button>
        ) : (
          <Button type="submit" variant="primary" disabled={!input.trim()} aria-label="Send">
            <Send size={16} />
          </Button>
        )}
      </form>
    </div>
  );
}

function Bubble({ m }: { m: ChatMsg }) {
  return (
    <div className={cn('flex', m.role === 'user' ? 'justify-end' : 'justify-start')}>
      <div className={cn('max-w-[85%] rounded-2xl px-4 py-3 text-sm', m.role === 'user' ? 'bg-fg text-bg' : 'bg-surface-2')}>
        {m.role === 'user' ? <div className="whitespace-pre-wrap">{m.content}</div> : <div className="prose-lite" dangerouslySetInnerHTML={{ __html: renderMarkdown(m.content) }} />}
      </div>
    </div>
  );
}

/** Compact, privacy-conscious text summary of the user's data for the coach. */
function useContextSummary() {
  const [s] = useSettings();
  const tasks = useCol('tasks');
  const habits = useCol('habits');
  const habitLogs = useCol('habitLogs');
  const focus = useCol('focusSessions');
  const moods = useCol('moods');
  const sleep = useCol('sleep');
  const metrics = useCol('metrics');
  const journal = useCol('journal');
  const workouts = useCol('workouts');
  const goals = useCol('goals');
  const cycles = useCol('cycles');
  const tactics = useCol('tactics');
  const docs = useCol('docs');
  return useMemo(() => {
    const days = buildDays({ tasks, habits, habitLogs, focus, moods, sleep, metrics, journal, workouts }, 30, s);
    const last7 = days.slice(-7);
    const vision = docs.find((d) => d.id === 'vision') as Record<string, unknown> | undefined;
    const open = tasks.filter((t) => t.status !== 'done' && !t.parentId).sort((a, b) => a.priority - b.priority).slice(0, 25);
    const cycle = cycles.find((c) => c.status === 'active');
    const lines = [
      `Name: ${s.name || 'unknown'}. Daily method: ${s.dailyMethod}. Work hours ${s.workStart}-${s.workEnd}. Focus goal ${s.focusGoal}m/day.`,
      vision ? `Vision: ${String(vision.vision ?? '').slice(0, 400)} | Values: ${String(vision.values ?? '').slice(0, 200)}` : '',
      `Goals: ${goals.filter((g) => g.status === 'active').map((g) => `${g.title} [${g.horizon}${g.deadline ? `, due ${g.deadline}` : ''}]`).join('; ') || 'none'}`,
      cycle ? `Active 12 Week Year: "${cycle.name}" week ${cycleWeek(cycle)}/12. Tactics: ${tactics.filter((t) => t.cycleId === cycle.id).map((t) => t.title).slice(0, 15).join('; ')}` : 'No active 12-week cycle.',
      `Open tasks (top 25 by priority): ${open.map((t) => `${t.title}${t.due ? ` (due ${t.due})` : ''} P${t.priority}`).join('; ') || 'none'}`,
      `Habits: ${habits.filter((h) => !h.archived).map((h) => `${h.name} (${h.kind})`).join('; ') || 'none'}`,
      `Last 7 days (date | score | tasks | habits% | focus | mood | sleep | exercised):`,
      ...last7.map((d) => `${d.date} | ${d.score} | ${d.tasksDone} | ${d.habitsPct == null ? '-' : Math.round(d.habitsPct * 100)} | ${fmtMin(d.focusMin)} | ${d.mood ?? '-'} | ${d.sleep ?? '-'} | ${d.exercised ? 'y' : 'n'}`),
      `30-day averages: score ${Math.round(avg(days.map((d) => d.score)))}, focus ${fmtMin(sum(days.map((d) => d.focusMin)) / 30)}/day, tasks ${sum(days.map((d) => d.tasksDone))} total.`,
      `Correlations found: ${insights(buildDays({ tasks, habits, habitLogs, focus, moods, sleep, metrics, journal, workouts }, 120, s)).map((i) => i.text).join(' ') || 'not enough data'}`,
    ];
    return lines.filter(Boolean).join('\n');
  }, [s, tasks, habits, habitLogs, focus, moods, sleep, metrics, journal, workouts, goals, cycles, tactics, docs]);
}
