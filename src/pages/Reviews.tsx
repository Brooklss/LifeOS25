import { useEffect, useMemo, useRef, useState } from 'react';
import { addDays, addMonths, addWeeks, addYears, endOfMonth, endOfQuarter, endOfYear, format, startOfMonth, startOfQuarter, startOfYear } from 'date-fns';
import { ClipboardCheck, ChevronLeft, ChevronRight, CheckCircle2 } from 'lucide-react';
import { useCol, upsert } from '../lib/store';
import { useSettings } from '../lib/settings';
import { buildDays } from '../lib/metrics';
import { award } from '../lib/xp';
import { confetti } from '../lib/confetti';
import { toast } from '../lib/bus';
import { avg, cn, dstr, fmtMin, mondayOf, sum, weekKey } from '../lib/utils';
import { Card, PageHeader, Tabs, Button, Textarea, Stars, Stat } from '../components/ui';
import type { Review } from '../lib/types';

type RType = Review['type'];

const QUESTIONS: Record<RType, { key: string; q: string; ph?: string }[]> = {
  daily: [
    { key: 'wins', q: 'What were my wins today?' },
    { key: 'lessons', q: 'What did I learn?' },
    { key: 'grateful', q: 'What am I grateful for?' },
    { key: 'tomorrow', q: 'What are my top 3 priorities tomorrow?' },
  ],
  weekly: [
    { key: 'wins', q: '🏆 What went well this week?' },
    { key: 'challenges', q: "🧗 What didn't go well? Why?" },
    { key: 'lessons', q: '💡 What did I learn?' },
    { key: 'inbox', q: '📥 Inbox zero: is everything captured and processed? Any loose ends?' },
    { key: 'goals', q: '🎯 Am I on track with my goals and 12-week plan? What needs adjusting?' },
    { key: 'energy', q: '⚡ What gave me energy, and what drained it?' },
    { key: 'people', q: '❤️ Who did I connect with? Who should I reach out to?' },
    { key: 'next', q: '🗓️ What are the 3 big outcomes for next week?' },
  ],
  monthly: [
    { key: 'highlights', q: '✨ Highlights of the month' },
    { key: 'progress', q: '📈 Progress on goals' },
    { key: 'habits', q: '🔁 Which habits stuck? Which should I drop or change?' },
    { key: 'money', q: '💰 How did I do with money?' },
    { key: 'health', q: '💪 How was my health, sleep and energy?' },
    { key: 'stop', q: '🛑 What should I stop doing?' },
    { key: 'start', q: '🚀 What should I start doing?' },
    { key: 'focus', q: '🎯 One theme or focus for next month' },
  ],
  quarterly: [
    { key: 'wins', q: '🏆 Biggest accomplishments this quarter' },
    { key: 'goals', q: '🎯 Goal review: hit, missed, and why' },
    { key: 'wheel', q: '🎡 Which life areas are thriving, and which are neglected?' },
    { key: 'lessons', q: '💡 The key lessons' },
    { key: 'next', q: '🗺️ Goals for next quarter (next 12-week year)' },
  ],
  annual: [
    { key: 'proud', q: '🏆 What am I most proud of this year?' },
    { key: 'moments', q: '📸 Best moments and memories' },
    { key: 'hard', q: '🌧️ What was hard, and how did I grow from it?' },
    { key: 'lessons', q: '💡 The top 5 lessons of the year' },
    { key: 'people', q: '❤️ The people who mattered most' },
    { key: 'word', q: '🔤 One word to describe this year' },
    { key: 'theme', q: '🧭 Theme for next year' },
    { key: 'vision', q: '🔭 Where do I want to be in one year? Write it as if it already happened.' },
  ],
};
const XP: Record<RType, number> = { daily: 15, weekly: 50, monthly: 75, quarterly: 100, annual: 200 };

function periodOf(type: RType, anchor: Date) {
  switch (type) {
    case 'daily':
      return { key: dstr(anchor), label: format(anchor, 'EEEE, MMM d'), start: anchor, end: anchor };
    case 'weekly': {
      const s = mondayOf(anchor);
      return { key: weekKey(anchor), label: `Week of ${format(s, 'MMM d')}`, start: s, end: addDays(s, 6) };
    }
    case 'monthly':
      return { key: format(anchor, 'yyyy-MM'), label: format(anchor, 'MMMM yyyy'), start: startOfMonth(anchor), end: endOfMonth(anchor) };
    case 'quarterly':
      return { key: `${format(anchor, 'yyyy')}-Q${Math.floor(anchor.getMonth() / 3) + 1}`, label: `Q${Math.floor(anchor.getMonth() / 3) + 1} ${format(anchor, 'yyyy')}`, start: startOfQuarter(anchor), end: endOfQuarter(anchor) };
    case 'annual':
      return { key: format(anchor, 'yyyy'), label: format(anchor, 'yyyy'), start: startOfYear(anchor), end: endOfYear(anchor) };
  }
}
const shift = (type: RType, d: Date, n: number) => (type === 'daily' ? addDays(d, n) : type === 'weekly' ? addWeeks(d, n) : type === 'monthly' ? addMonths(d, n) : type === 'quarterly' ? addMonths(d, 3 * n) : addYears(d, n));

export default function Reviews() {
  const [type, setType] = useState<RType>('weekly');
  const [anchor, setAnchor] = useState(new Date());
  const reviews = useCol('reviews');
  const p = periodOf(type, anchor);
  const id = `rv_${type}_${p.key}`;
  const existing = reviews.find((r) => r.id === id);
  const done = reviews.filter((r) => r.type === type);
  return (
    <div className="space-y-5">
      <PageHeader icon={<ClipboardCheck size={20} />} title="Reviews" subtitle="Reflection turns experience into insight. A weekly review is the most important habit in any productivity system." />
      <Tabs
        value={type}
        onChange={(t) => {
          setType(t);
          setAnchor(new Date());
        }}
        tabs={[
          { key: 'daily', label: 'Daily' },
          { key: 'weekly', label: 'Weekly' },
          { key: 'monthly', label: 'Monthly' },
          { key: 'quarterly', label: 'Quarterly' },
          { key: 'annual', label: 'Annual' },
        ]}
      />
      <div className="flex items-center gap-2">
        <Button size="sm" onClick={() => setAnchor(shift(type, anchor, -1))} aria-label="Previous">
          <ChevronLeft size={16} />
        </Button>
        <div className="font-semibold text-lg px-2">{p.label}</div>
        <Button size="sm" onClick={() => setAnchor(shift(type, anchor, 1))} disabled={p.end >= new Date()} aria-label="Next">
          <ChevronRight size={16} />
        </Button>
        {existing && (
          <span className="ml-2 text-emerald-400 text-sm flex items-center gap-1">
            <CheckCircle2 size={15} /> Completed
          </span>
        )}
        <span className="ml-auto text-xs text-muted">
          {done.length} {type} review{done.length === 1 ? '' : 's'} done
        </span>
      </div>
      <div className="grid lg:grid-cols-[1fr_300px] gap-6">
        <ReviewForm key={id} id={id} type={type} period={p.key} existing={existing} />
        <PeriodStats start={p.start} end={p.end} />
      </div>
    </div>
  );
}

function ReviewForm({ id, type, period, existing }: { id: string; type: RType; period: string; existing?: Review }) {
  const [answers, setAnswers] = useState<Record<string, string>>(existing?.answers ?? {});
  const [rating, setRating] = useState(existing?.rating ?? 0);
  const saved = useRef(JSON.stringify([existing?.answers ?? {}, existing?.rating ?? 0]));
  const wasComplete = useRef(!!existing?.rating);
  useEffect(() => {
    const t = setTimeout(async () => {
      const s = JSON.stringify([answers, rating]);
      if (s === saved.current || (!rating && !Object.values(answers).some((v) => v.trim()))) return;
      await upsert('reviews', { id, type, period, answers, rating: rating || undefined });
      saved.current = s;
    }, 700);
    return () => clearTimeout(t);
  }, [answers, rating, id, type, period]);
  const filled = QUESTIONS[type].filter((q) => answers[q.key]?.trim()).length;
  const complete = async () => {
    if (!rating) return toast('Rate the period to finish', undefined, 'error');
    await upsert('reviews', { id, type, period, answers, rating });
    saved.current = JSON.stringify([answers, rating]);
    if (!wasComplete.current) {
      wasComplete.current = true;
      await award(XP[type], `${type[0].toUpperCase() + type.slice(1)} review`, 'wisdom');
      confetti(type === 'annual' ? 3 : 1.5);
      toast('Review complete', 'Clarity unlocked. ✨', 'success');
    } else toast('Review saved', undefined, 'success');
  };
  return (
    <div className="space-y-4">
      {QUESTIONS[type].map((q, i) => (
        <Card key={q.key} className="!p-4">
          <div className="text-sm font-semibold mb-2">
            <span className="text-faint mr-2">{i + 1}.</span>
            {q.q}
          </div>
          <Textarea rows={type === 'daily' ? 2 : 3} value={answers[q.key] ?? ''} onChange={(e) => setAnswers({ ...answers, [q.key]: e.target.value })} placeholder={q.ph ?? 'Write freely…'} />
        </Card>
      ))}
      <Card className="flex flex-wrap items-center gap-4">
        <div>
          <div className="text-sm font-semibold">Overall, how was this {({ daily: 'day', weekly: 'week', monthly: 'month', quarterly: 'quarter', annual: 'year' } as const)[type]}?</div>
          <Stars value={rating} onChange={setRating} size={26} />
        </div>
        <div className="flex-1" />
        <div className="text-xs text-muted">
          {filled}/{QUESTIONS[type].length} answered
        </div>
        <Button variant="primary" onClick={() => void complete()}>
          {wasComplete.current ? 'Save' : `Complete review · +${XP[type]} XP`}
        </Button>
      </Card>
    </div>
  );
}

function PeriodStats({ start, end }: { start: Date; end: Date }) {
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
  const tx = useCol('transactions');
  const books = useCol('books');
  const realEnd = end > new Date() ? new Date() : end;
  const n = Math.max(1, Math.round((realEnd.getTime() - start.getTime()) / 86400000) + 1);
  const days = useMemo(() => buildDays({ tasks, habits, habitLogs, focus, moods, sleep, metrics, journal, workouts }, n, s, realEnd), [tasks, habits, habitLogs, focus, moods, sleep, metrics, journal, workouts, n, s, realEnd]);
  const a = dstr(start);
  const b = dstr(end);
  const inRange = (d: string) => d >= a && d <= b;
  const spent = sum(tx.filter((t) => t.type === 'expense' && inRange(t.date)).map((t) => t.amount));
  const earned = sum(tx.filter((t) => t.type === 'income' && inRange(t.date)).map((t) => t.amount));
  const booksDone = books.filter((x) => x.finishedAt && inRange(x.finishedAt)).length;
  const hp = days.filter((d) => d.habitsPct != null);
  const mood = avg(days.filter((d) => d.mood != null).map((d) => d.mood!));
  const topTasks = tasks.filter((t) => t.completedAt && inRange(dstr(new Date(t.completedAt)))).sort((x, y) => x.priority - y.priority).slice(0, 6);
  return (
    <div className="space-y-3 lg:sticky lg:top-20 h-max">
      <div className="text-xs font-semibold text-muted uppercase tracking-wider">Auto-generated stats</div>
      <div className="grid grid-cols-2 gap-3">
        <Stat label="Tasks done" value={sum(days.map((d) => d.tasksDone))} />
        <Stat label="Deep work" value={fmtMin(sum(days.map((d) => d.focusMin)))} />
        <Stat label="Habits" value={`${Math.round(avg(hp.map((d) => d.habitsPct!)) * 100)}%`} />
        <Stat label="Avg mood" value={mood ? mood.toFixed(1) : '–'} />
        <Stat label="Life Score" value={Math.round(avg(days.map((d) => d.score)))} />
        <Stat label="Active days" value={days.filter((d) => d.exercised).length} />
        <Stat label="Journaled" value={`${days.filter((d) => d.journaled).length}d`} />
        <Stat label="Books" value={booksDone} />
        {(spent > 0 || earned > 0) && (
          <>
            <Stat label="Spent" value={Math.round(spent).toLocaleString()} />
            <Stat label="Earned" value={Math.round(earned).toLocaleString()} />
          </>
        )}
      </div>
      {topTasks.length > 0 && (
        <Card className="!p-3">
          <div className="text-xs font-semibold text-muted mb-2">Completed</div>
          {topTasks.map((t) => (
            <div key={t.id} className={cn('text-sm truncate py-0.5')}>
              ✓ {t.title}
            </div>
          ))}
        </Card>
      )}
    </div>
  );
}
