import { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, CornerDownLeft, Plus, ListChecks, BookOpen, Brain, Target, Timer, Moon, Sun } from 'lucide-react';
import { ALL_NAV, CORE_NAV, SETTINGS_NAV, chosenTools } from '../lib/nav';
import { isLifeGoal } from '../lib/goals';
import { useCol } from '../lib/store';
import { emit, on } from '../lib/bus';
import { timer } from '../lib/timer';
import { useSettings } from '../lib/settings';
import { cn } from '../lib/utils';
import { Kbd } from './ui';

interface Item {
  id: string;
  label: string;
  hint?: string;
  icon: React.ReactNode;
  run: () => void;
}

export function CommandPalette() {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');
  const [sel, setSel] = useState(0);
  const nav = useNavigate();
  const tasks = useCol('tasks');
  const notes = useCol('notes');
  const journal = useCol('journal');
  const goals = useCol('goals');
  const [settings, update] = useSettings();

  useEffect(() => {
    const k = (e: KeyboardEvent) => {
      const typing = /input|textarea|select/i.test((e.target as HTMLElement)?.tagName) || (e.target as HTMLElement)?.isContentEditable;
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setOpen((o) => !o);
      } else if (!typing && e.key.toLowerCase() === 'q' && !e.ctrlKey && !e.metaKey) {
        e.preventDefault();
        emit('openQuickAdd', {});
      }
    };
    window.addEventListener('keydown', k);
    const off = on('openPalette', () => setOpen(true));
    return () => {
      window.removeEventListener('keydown', k);
      off();
    };
  }, []);
  useEffect(() => {
    if (open) {
      setQ('');
      setSel(0);
    }
  }, [open]);

  const items = useMemo<Item[]>(() => {
    const ql = q.toLowerCase().trim();
    const close = (f: () => void) => () => {
      setOpen(false);
      f();
    };
    const actions: Item[] = [
      { id: 'a-add', label: q ? `Add task: "${q}"` : 'Add task', hint: 'Q', icon: <Plus size={16} />, run: close(() => emit('openQuickAdd', { text: q })) },
      { id: 'a-focus', label: 'Start focus session', icon: <Timer size={16} />, run: close(() => (nav('/focus'), timer.start())) },
      {
        id: 'a-theme',
        label: settings.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme',
        icon: settings.theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />,
        run: close(() => void update({ theme: settings.theme === 'dark' ? 'light' : 'dark' })),
      },
    ];
    const pages: Item[] = [...CORE_NAV, ...chosenTools(settings.tools), SETTINGS_NAV].map((n) => ({ id: 'p' + n.to, label: n.label, hint: 'Page', icon: <n.icon size={16} />, run: close(() => nav(n.to)) }));
    const match = (s: string) => s.toLowerCase().includes(ql);
    if (!ql) return [...actions, ...pages];
    // what already exists comes first, so Enter opens it. Adding a task is there when nothing fits
    const res: Item[] = [
      ...ALL_NAV.filter((n) => match(n.label) || match(n.keywords ?? '')).map((n) => ({ id: 'p' + n.to, label: n.label, hint: 'Page', icon: <n.icon size={16} />, run: close(() => nav(n.to)) })),
      ...tasks.filter((t) => match(t.title) || match(t.notes ?? '')).slice(0, 8).map((t) => ({ id: t.id, label: t.title, hint: t.status === 'done' ? 'Done task' : 'Task', icon: <ListChecks size={16} />, run: close(() => nav(`/tasks?open=${t.id}`)) })),
      ...goals
        .filter((g) => match(g.title) && g.status !== 'carried')
        .sort((a, b) => Number(b.status === 'active') - Number(a.status === 'active'))
        .slice(0, 5)
        .map((g) => ({ id: g.id, label: g.title, hint: isLifeGoal(g) ? 'Life goal' : 'Goal', icon: <Target size={16} />, run: close(() => nav(`${isLifeGoal(g) ? '/life' : '/'}?open=${g.id}`)) })),
      ...notes.filter((n) => match(n.title) || match(n.content)).slice(0, 6).map((n) => ({ id: n.id, label: n.title || 'Untitled', hint: 'Note', icon: <Brain size={16} />, run: close(() => nav(`/notes?open=${n.id}`)) })),
      ...actions.filter((a) => a.id !== 'a-add' && match(a.label)),
      ...journal
        .filter((j) => match(j.content ?? '') || Object.values(j.fields ?? {}).some(match))
        .slice(0, 5)
        .map((j) => ({ id: j.id, label: `Journal, ${j.date}`, hint: (j.content ?? Object.values(j.fields ?? {}).join(' ')).slice(0, 40), icon: <BookOpen size={16} />, run: close(() => nav(`/journal?date=${j.date}`)) })),
      actions[0],
    ];
    return res;
  }, [q, tasks, notes, journal, goals, nav, settings.theme, settings.tools, update]);

  useEffect(() => setSel(0), [q]);

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[90] flex items-start justify-center pt-[12vh] px-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setOpen(false)} />
          <motion.div initial={{ scale: 0.96, y: -10 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.96 }} className="relative w-full max-w-xl card !bg-surface overflow-hidden !p-0">
            <div className="flex items-center gap-3 px-4 border-b border-line">
              <Search size={18} className="text-muted" />
              <input
                autoFocus
                value={q}
                onChange={(e) => setQ(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'ArrowDown') {
                    e.preventDefault();
                    setSel((s) => Math.min(items.length - 1, s + 1));
                  } else if (e.key === 'ArrowUp') {
                    e.preventDefault();
                    setSel((s) => Math.max(0, s - 1));
                  } else if (e.key === 'Enter') items[sel]?.run();
                  else if (e.key === 'Escape') setOpen(false);
                }}
                placeholder="Search everything"
                className="flex-1 bg-transparent py-4 outline-none text-base"
              />
              <Kbd>Esc</Kbd>
            </div>
            <div className="max-h-[55vh] overflow-y-auto p-2">
              {items.map((it, i) => (
                <button
                  key={it.id + i}
                  onMouseEnter={() => setSel(i)}
                  onClick={it.run}
                  className={cn('w-full flex items-center gap-3 px-3 py-2.5 rounded-xl text-left text-sm', i === sel ? 'bg-accent/15 text-fg' : 'text-muted')}
                >
                  <span className={cn(i === sel && 'text-accent')}>{it.icon}</span>
                  <span className="flex-1 truncate">{it.label}</span>
                  {it.hint && <span className="text-[11px] text-faint truncate max-w-[40%]">{it.hint}</span>}
                  {i === sel && <CornerDownLeft size={14} className="text-faint" />}
                </button>
              ))}
              {!items.length && <div className="text-center text-sm text-muted py-8">No results</div>}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
