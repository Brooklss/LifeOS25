import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { addDays, format, getDaysInMonth } from 'date-fns';
import { BookOpen, ChevronLeft, ChevronRight, Eye, Pencil, Bold, Italic, List, Heading, Quote, CheckSquare, Zap, BatteryLow, Plus, Trash2 } from 'lucide-react';
import { useCol, upsert, remove } from '../lib/store';
import { award } from '../lib/xp';
import { renderMarkdown } from '../lib/markdown';
import { avg, cn, dstr, pd, todayStr, groupBy } from '../lib/utils';
import { Card, PageHeader, Tabs, Button, Textarea, Input, Empty, Section, Chip } from '../components/ui';
import { MoodCheckin, MOODS, moodOf } from '../components/Mood';
import type { JournalEntry, EnergyLog } from '../lib/types';

type Tab = 'write' | 'mood' | 'energy' | 'memories';
type JType = JournalEntry['type'];

const TEMPLATES: Record<Exclude<JType, 'free'>, { title: string; sections: { title: string; fields: { key: string; label: string; ph?: string }[] }[] }> = {
  fiveminute: {
    title: '5-Minute Journal',
    sections: [
      {
        title: '🌅 Morning',
        fields: [
          { key: 'g1', label: 'I am grateful for…' },
          { key: 'g2', label: '' },
          { key: 'g3', label: '' },
          { key: 'great', label: 'What would make today great?' },
          { key: 'affirm', label: 'Daily affirmation: I am…' },
        ],
      },
      {
        title: '🌙 Evening',
        fields: [
          { key: 'amazing', label: '3 amazing things that happened today' },
          { key: 'better', label: 'How could I have made today even better?' },
        ],
      },
    ],
  },
  stoic: {
    title: 'Stoic Journal',
    sections: [
      {
        title: '🌅 Morning premeditation',
        fields: [
          { key: 'challenge', label: 'What challenges might I face today?' },
          { key: 'response', label: 'How will I respond with virtue (wisdom, courage, justice, temperance)?' },
          { key: 'control', label: 'What is in my control today, and what is not?' },
        ],
      },
      {
        title: '🌙 Evening review (Seneca)',
        fields: [
          { key: 'well', label: 'What did I do well?' },
          { key: 'wrong', label: 'Where did I fall short?' },
          { key: 'improve', label: 'What will I do better tomorrow?' },
        ],
      },
    ],
  },
};

export default function Journal() {
  const [params] = useSearchParams();
  const [tab, setTab] = useState<Tab>('write');
  const [date, setDate] = useState(params.get('date') ?? todayStr());
  return (
    <div className="space-y-5">
      <PageHeader icon={<BookOpen size={20} />} title="Journal" subtitle="Reflect, track your mood, and learn what gives you energy." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'write', label: 'Write' },
          { key: 'mood', label: 'Mood' },
          { key: 'energy', label: 'Energy' },
          { key: 'memories', label: 'On this day' },
        ]}
      />
      {tab === 'write' && <WriteTab date={date} setDate={setDate} />}
      {tab === 'mood' && <MoodTab />}
      {tab === 'energy' && <EnergyTab />}
      {tab === 'memories' && <MemoriesTab />}
    </div>
  );
}

function WriteTab({ date, setDate }: { date: string; setDate: (d: string) => void }) {
  const entries = useCol('journal');
  const [type, setType] = useState<JType>('free');
  const id = `j_${date}_${type}`;
  const entry = entries.find((e) => e.id === id);
  const written = new Set(entries.map((e) => e.date));
  const streak = (() => {
    let n = 0;
    for (let i = 0; i < 3650; i++) {
      const k = dstr(addDays(new Date(), -i));
      if (written.has(k)) n++;
      else if (i > 0) break;
    }
    return n;
  })();
  return (
    <div className="grid lg:grid-cols-[1fr_260px] gap-6">
      <div className="space-y-4 min-w-0">
        <div className="flex flex-wrap items-center gap-2">
          <Button size="sm" onClick={() => setDate(dstr(addDays(pd(date), -1)))} aria-label="Previous day">
            <ChevronLeft size={16} />
          </Button>
          <div className="font-semibold px-2">{format(pd(date), 'EEEE, MMMM d, yyyy')}</div>
          <Button size="sm" onClick={() => setDate(dstr(addDays(pd(date), 1)))} disabled={date >= todayStr()} aria-label="Next day">
            <ChevronRight size={16} />
          </Button>
          {date !== todayStr() && (
            <Button size="sm" variant="ghost" onClick={() => setDate(todayStr())}>
              Today
            </Button>
          )}
          <div className="flex-1" />
          <Tabs
            size="sm"
            value={type}
            onChange={setType}
            tabs={[
              { key: 'free', label: 'Free write' },
              { key: 'fiveminute', label: '5-Minute' },
              { key: 'stoic', label: 'Stoic' },
            ]}
          />
        </div>
        {type === 'free' ? <FreeEditor key={id} id={id} date={date} entry={entry} /> : <TemplateEditor key={id} id={id} date={date} type={type} entry={entry} />}
      </div>
      <div className="space-y-4">
        <Card className="text-center">
          <div className="text-4xl font-black text-streak">{streak}</div>
          <div className="text-xs text-muted">day journaling streak</div>
          <div className="text-xs text-muted mt-1">{written.size} days written</div>
        </Card>
        <Card className="!p-3">
          <div className="text-xs font-semibold text-muted uppercase tracking-wider px-1 mb-2">Recent</div>
          <div className="space-y-1 max-h-[50vh] overflow-y-auto">
            {[...entries]
              .sort((a, b) => b.date.localeCompare(a.date))
              .slice(0, 30)
              .map((e) => (
                <button
                  key={e.id}
                  onClick={() => {
                    setDate(e.date);
                    setType(e.type);
                  }}
                  className={cn('w-full text-left p-2 rounded-xl hover:bg-surface-2', e.id === id && 'bg-accent/10')}
                >
                  <div className="text-xs text-muted">
                    {format(pd(e.date), 'MMM d')} · {e.type === 'free' ? 'Free' : TEMPLATES[e.type].title}
                  </div>
                  <div className="text-sm truncate">{e.content?.slice(0, 60) || Object.values(e.fields ?? {}).find(Boolean)?.slice(0, 60) || '…'}</div>
                </button>
              ))}
          </div>
        </Card>
      </div>
    </div>
  );
}

async function saveEntry(id: string, date: string, type: JType, data: Partial<JournalEntry>, isNew: boolean) {
  await upsert('journal', { id, date, type, ...data });
  if (isNew) await award(15, 'Journal entry', 'wisdom');
}

function FreeEditor({ id, date, entry }: { id: string; date: string; entry?: JournalEntry }) {
  const [text, setText] = useState(entry?.content ?? '');
  const [preview, setPreview] = useState(false);
  const ref = useRef<HTMLTextAreaElement>(null);
  const saved = useRef(entry?.content ?? '');
  const existed = useRef(!!entry);
  useEffect(() => {
    const t = setTimeout(async () => {
      if (text === saved.current || !text.trim()) return;
      await saveEntry(id, date, 'free', { content: text }, !existed.current);
      existed.current = true;
      saved.current = text;
    }, 800);
    return () => clearTimeout(t);
  }, [text, id, date]);
  const wrap = (before: string, after = before, linePrefix = false) => {
    const el = ref.current;
    if (!el) return;
    const { selectionStart: a, selectionEnd: b } = el;
    const sel = text.slice(a, b);
    const next = linePrefix ? text.slice(0, a) + before + sel + text.slice(b) : text.slice(0, a) + before + sel + after + text.slice(b);
    setText(next);
    requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(a + before.length, b + before.length);
    });
  };
  const words = text.trim() ? text.trim().split(/\s+/).length : 0;
  return (
    <Card className="!p-0 overflow-hidden">
      <div className="flex items-center gap-1 px-3 py-2 border-b border-line">
        {[
          { i: <Bold size={15} />, f: () => wrap('**'), t: 'Bold' },
          { i: <Italic size={15} />, f: () => wrap('*'), t: 'Italic' },
          { i: <Heading size={15} />, f: () => wrap('## ', '', true), t: 'Heading' },
          { i: <List size={15} />, f: () => wrap('- ', '', true), t: 'List' },
          { i: <CheckSquare size={15} />, f: () => wrap('- [ ] ', '', true), t: 'Checklist' },
          { i: <Quote size={15} />, f: () => wrap('> ', '', true), t: 'Quote' },
        ].map((b) => (
          <button key={b.t} onClick={b.f} title={b.t} className="w-8 h-8 rounded-lg flex items-center justify-center text-muted hover:text-fg hover:bg-surface-2" disabled={preview}>
            {b.i}
          </button>
        ))}
        <div className="flex-1" />
        <span className="text-xs text-faint mr-2">{words} words · autosaves</span>
        <Button size="sm" variant="ghost" icon={preview ? <Pencil size={14} /> : <Eye size={14} />} onClick={() => setPreview(!preview)}>
          {preview ? 'Edit' : 'Preview'}
        </Button>
      </div>
      {preview ? (
        <div className="prose-lite p-5 min-h-[50vh]" dangerouslySetInnerHTML={{ __html: renderMarkdown(text) || '<p class="text-muted">Nothing yet.</p>' }} />
      ) : (
        <textarea
          ref={ref}
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder="What's on your mind? Write freely. No one else will read this."
          className="w-full min-h-[50vh] bg-transparent p-5 outline-none resize-y leading-relaxed text-[15px]"
        />
      )}
    </Card>
  );
}

function TemplateEditor({ id, date, type, entry }: { id: string; date: string; type: Exclude<JType, 'free'>; entry?: JournalEntry }) {
  const tpl = TEMPLATES[type];
  const [fields, setFields] = useState<Record<string, string>>(entry?.fields ?? {});
  const existed = useRef(!!entry);
  const saved = useRef(JSON.stringify(entry?.fields ?? {}));
  useEffect(() => {
    const t = setTimeout(async () => {
      const s = JSON.stringify(fields);
      if (s === saved.current || !Object.values(fields).some((v) => v.trim())) return;
      await saveEntry(id, date, type, { fields }, !existed.current);
      existed.current = true;
      saved.current = s;
    }, 800);
    return () => clearTimeout(t);
  }, [fields, id, date, type]);
  return (
    <div className="space-y-4">
      {tpl.sections.map((s) => (
        <Card key={s.title}>
          <div className="font-semibold mb-3">{s.title}</div>
          <div className="space-y-3">
            {s.fields.map((f) => (
              <div key={f.key}>
                {f.label && <div className="text-sm text-muted mb-1.5">{f.label}</div>}
                {f.key === 'amazing' ? (
                  <Textarea rows={3} value={fields[f.key] ?? ''} onChange={(e) => setFields({ ...fields, [f.key]: e.target.value })} />
                ) : (
                  <Input value={fields[f.key] ?? ''} onChange={(e) => setFields({ ...fields, [f.key]: e.target.value })} placeholder={f.key.startsWith('g') ? `${f.key.slice(1)}.` : undefined} />
                )}
              </div>
            ))}
          </div>
        </Card>
      ))}
      <p className="text-xs text-faint text-right">Autosaves as you type</p>
    </div>
  );
}

function MoodTab() {
  const moods = useCol('moods');
  const [year, setYear] = useState(new Date().getFullYear());
  const byDay = useMemo(() => {
    const g = groupBy(moods, (m) => m.date);
    return Object.fromEntries(Object.entries(g).map(([d, ms]) => [d, avg(ms.map((m) => m.mood))]));
  }, [moods]);
  const overall = avg(moods.map((m) => m.mood));
  const activityStats = useMemo(() => {
    const acts = Array.from(new Set(moods.flatMap((m) => m.activities)));
    return acts
      .map((a) => {
        const w = moods.filter((m) => m.activities.includes(a));
        return { a, n: w.length, avg: avg(w.map((m) => m.mood)) };
      })
      .filter((x) => x.n >= 2)
      .sort((x, y) => y.avg - x.avg);
  }, [moods]);
  const recent = [...moods].sort((a, b) => b.time - a.time).slice(0, 12);
  return (
    <div className="grid lg:grid-cols-[380px_1fr] gap-6">
      <div className="space-y-4">
        <Card>
          <div className="font-semibold mb-3">Check in</div>
          <MoodCheckin />
        </Card>
        <Card className="!p-3">
          <div className="text-xs font-semibold text-muted uppercase tracking-wider px-1 mb-2">Recent</div>
          {recent.map((m) => (
            <div key={m.id} className="flex items-center gap-3 p-2 rounded-xl hover:bg-surface-2 group">
              <span className="text-2xl">{moodOf(m.mood).emoji}</span>
              <div className="flex-1 min-w-0">
                <div className="text-sm font-medium">
                  {moodOf(m.mood).label} <span className="text-xs text-muted font-normal">· {format(m.time, 'EEE MMM d, h:mm a')}</span>
                </div>
                <div className="text-xs text-muted truncate">{[...m.emotions, ...m.activities].join(', ') || m.note}</div>
              </div>
              <button className="opacity-0 group-hover:opacity-100 text-muted hover:text-rose-400" onClick={() => void remove('moods', m.id)} aria-label="Delete">
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          {!recent.length && <Empty icon="🌈" title="No check-ins yet" />}
        </Card>
      </div>
      <div className="space-y-4 min-w-0">
        <Card>
          <div className="flex items-center justify-between mb-3">
            <div className="font-semibold">Year in pixels</div>
            <div className="flex items-center gap-1">
              <Button size="sm" variant="ghost" onClick={() => setYear(year - 1)} aria-label="Previous year">
                <ChevronLeft size={14} />
              </Button>
              <span className="text-sm font-semibold w-12 text-center">{year}</span>
              <Button size="sm" variant="ghost" onClick={() => setYear(year + 1)} aria-label="Next year">
                <ChevronRight size={14} />
              </Button>
            </div>
          </div>
          <div className="overflow-x-auto">
            <div className="w-max space-y-[3px]">
              {Array.from({ length: 12 }, (_, mi) => (
                <div key={mi} className="flex items-center gap-[3px]">
                  <span className="w-8 text-[10px] text-muted">{format(new Date(year, mi, 1), 'MMM')}</span>
                  {Array.from({ length: 31 }, (_, di) => {
                    const valid = di < getDaysInMonth(new Date(year, mi, 1));
                    const k = dstr(new Date(year, mi, di + 1));
                    const v = byDay[k];
                    return <div key={di} title={valid ? `${k}${v ? ` · ${moodOf(v).label}` : ''}` : ''} className="w-[14px] h-[14px] rounded-[3px]" style={{ background: !valid ? 'transparent' : v ? moodOf(v).color : 'var(--surface-3)' }} />;
                  })}
                </div>
              ))}
            </div>
          </div>
          <div className="flex gap-3 mt-3 text-[11px] text-muted">
            {MOODS.map((m) => (
              <span key={m.v} className="flex items-center gap-1">
                <span className="w-2.5 h-2.5 rounded-sm" style={{ background: m.color }} /> {m.label}
              </span>
            ))}
          </div>
        </Card>
        <Card>
          <Section title={`What lifts your mood · avg ${overall ? overall.toFixed(1) : '–'}`}>
            {activityStats.length ? (
              <div className="space-y-2">
                {activityStats.map((s) => {
                  const diff = s.avg - overall;
                  return (
                    <div key={s.a} className="flex items-center gap-3 text-sm">
                      <span className="w-28 truncate capitalize">{s.a}</span>
                      <div className="flex-1 h-2 rounded-full bg-surface-3 relative">
                        <div className="absolute top-0 h-full rounded-full" style={{ left: '50%', width: `${Math.min(50, Math.abs(diff) * 25)}%`, transform: diff < 0 ? 'translateX(-100%)' : undefined, background: diff >= 0 ? '#10b981' : '#f43f5e' }} />
                      </div>
                      <span className={cn('w-12 text-right tabular-nums text-xs', diff >= 0 ? 'text-emerald-400' : 'text-rose-400')}>
                        {diff >= 0 ? '+' : ''}
                        {diff.toFixed(1)}
                      </span>
                    </div>
                  );
                })}
              </div>
            ) : (
              <p className="text-sm text-muted">Tag activities in your check-ins. After a few days you&apos;ll see what actually makes you happier.</p>
            )}
          </Section>
        </Card>
      </div>
    </div>
  );
}

function EnergyTab() {
  const logs = useCol('energyLogs');
  const [activity, setActivity] = useState('');
  const [effect, setEffect] = useState<EnergyLog['effect']>('energizer');
  const [category, setCategory] = useState<EnergyLog['category']>('play');
  const [level, setLevel] = useState(3);
  const agg = useMemo(() => {
    const g = groupBy(logs, (l) => l.activity.toLowerCase().trim());
    return Object.entries(g).map(([a, ls]) => ({ a, n: ls.length, score: ls.reduce((s, l) => s + (l.effect === 'energizer' ? l.level : -l.level), 0) / ls.length, category: ls[ls.length - 1].category }));
  }, [logs]);
  const energizers = agg.filter((x) => x.score > 0).sort((a, b) => b.score - a.score);
  const drainers = agg.filter((x) => x.score < 0).sort((a, b) => a.score - b.score);
  const add = async () => {
    if (!activity.trim()) return;
    await upsert('energyLogs', { date: todayStr(), activity: activity.trim(), effect, category, level });
    await award(3, 'Energy log', 'wisdom');
    setActivity('');
  };
  const CATS: { key: EnergyLog['category']; label: string; hint: string; color: string }[] = [
    { key: 'play', label: '🎮 Play', hint: 'Adventure, fun, lowering the stakes', color: '#f97316' },
    { key: 'power', label: '⚡ Power', hint: 'Confidence, competence, control', color: '#8b5cf6' },
    { key: 'people', label: '🤝 People', hint: 'Connection, helping, feeling understood', color: '#10b981' },
    { key: 'other', label: '✨ Other', hint: '', color: '#64748b' },
  ];
  return (
    <div className="space-y-5">
      <Card className="!p-5">
        <div className="font-semibold">Feel-good energy audit</div>
        <p className="text-sm text-muted mt-1">Feeling good fuels productivity, not the other way around. The three energizers are Play, Power and People. Log what charges you and what drains you, then do more of the first and less of the second.</p>
        <div className="flex flex-wrap gap-2 mt-4">
          <Input value={activity} onChange={(e) => setActivity(e.target.value)} placeholder="Activity (e.g. 'Team meeting', 'Morning run')" className="!w-auto flex-1 min-w-[200px]" onKeyDown={(e) => e.key === 'Enter' && void add()} />
          <div className="flex rounded-xl overflow-hidden border border-line">
            <button onClick={() => setEffect('energizer')} className={cn('px-3 text-sm flex items-center gap-1', effect === 'energizer' ? 'bg-emerald-500/20 text-emerald-400' : 'text-muted')}>
              <Zap size={14} /> Energizer
            </button>
            <button onClick={() => setEffect('drainer')} className={cn('px-3 text-sm flex items-center gap-1', effect === 'drainer' ? 'bg-rose-500/20 text-rose-400' : 'text-muted')}>
              <BatteryLow size={14} /> Drainer
            </button>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 mt-3">
          {CATS.map((c) => (
            <Chip key={c.key} active={category === c.key} onClick={() => setCategory(c.key)}>
              {c.label}
            </Chip>
          ))}
          <div className="flex items-center gap-2 ml-auto">
            <span className="text-xs text-muted">Intensity</span>
            <input type="range" min={1} max={5} value={level} onChange={(e) => setLevel(Number(e.target.value))} />
            <Button variant="primary" size="sm" icon={<Plus size={14} />} onClick={() => void add()}>
              Log
            </Button>
          </div>
        </div>
      </Card>
      <div className="grid md:grid-cols-2 gap-5">
        <Card>
          <Section title="⚡ Top energizers">
            {energizers.length ? (
              energizers.map((e) => (
                <div key={e.a} className="flex items-center gap-2 text-sm py-1">
                  <span className="flex-1 capitalize">{e.a}</span>
                  <Chip color={CATS.find((c) => c.key === e.category)?.color}>{e.category}</Chip>
                  <span className="text-emerald-400 font-bold w-10 text-right">+{e.score.toFixed(1)}</span>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted">Nothing logged yet.</p>
            )}
          </Section>
        </Card>
        <Card>
          <Section title="🪫 Top drainers">
            {drainers.length ? (
              drainers.map((e) => (
                <div key={e.a} className="flex items-center gap-2 text-sm py-1">
                  <span className="flex-1 capitalize">{e.a}</span>
                  <span className="text-rose-400 font-bold w-10 text-right">{e.score.toFixed(1)}</span>
                </div>
              ))
            ) : (
              <p className="text-sm text-muted">Nothing logged yet.</p>
            )}
            {drainers.length > 0 && <p className="text-xs text-faint mt-3">Can you make a drainer more playful, give yourself more control over it, or do it with someone?</p>}
          </Section>
        </Card>
      </div>
    </div>
  );
}

function MemoriesTab() {
  const entries = useCol('journal');
  const moods = useCol('moods');
  const today = new Date();
  const md = format(today, 'MM-dd');
  const past = entries.filter((e) => e.date.slice(5) === md && e.date !== todayStr()).sort((a, b) => b.date.localeCompare(a.date));
  const pastMoods = moods.filter((m) => m.date.slice(5) === md && m.date !== todayStr());
  if (!past.length && !pastMoods.length)
    return (
      <Card>
        <Empty icon="🕰️" title="No memories from this day yet" body="Keep journaling. A year from now this page will show you what you were thinking today." />
      </Card>
    );
  return (
    <div className="space-y-4">
      {past.map((e) => (
        <Card key={e.id}>
          <div className="text-xs text-muted mb-2">
            {format(pd(e.date), 'MMMM d, yyyy')} · {today.getFullYear() - pd(e.date).getFullYear()} year(s) ago
          </div>
          {e.content ? <div className="prose-lite" dangerouslySetInnerHTML={{ __html: renderMarkdown(e.content) }} /> : <div className="text-sm space-y-1">{Object.values(e.fields ?? {}).filter(Boolean).map((v, i) => <p key={i}>{v}</p>)}</div>}
        </Card>
      ))}
      {pastMoods.map((m) => (
        <Card key={m.id} className="flex items-center gap-3">
          <span className="text-3xl">{moodOf(m.mood).emoji}</span>
          <div className="text-sm">
            <div className="text-xs text-muted">{format(pd(m.date), 'MMMM d, yyyy')}</div>
            You felt <b>{moodOf(m.mood).label}</b> {m.note && `— "${m.note}"`}
          </div>
        </Card>
      ))}
    </div>
  );
}
