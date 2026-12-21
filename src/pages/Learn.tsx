import { useMemo, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { addDays, format } from 'date-fns';
import { GraduationCap, Plus, Trash2, BookOpen, Layers, Target, MonitorPlay, Quote, RotateCcw } from 'lucide-react';
import { useCol, upsert, patch, remove } from '../lib/store';
import { useSettings } from '../lib/settings';
import { review, previewInterval, type Grade } from '../lib/sm2';
import { award } from '../lib/xp';
import { confetti } from '../lib/confetti';
import { sfx } from '../lib/audio';
import { toast } from '../lib/bus';
import { removeWithUndo } from '../lib/actions';
import { cn, dstr, sum, todayStr, uid, fmtMin } from '../lib/utils';
import { Card, PageHeader, Tabs, Button, Input, Textarea, Field, Modal, Empty, ProgressBar, ProgressRing, Section, Stars, ColorPicker, Select, Chip, Heatmap } from '../components/ui';
import type { Book, Course, Skill } from '../lib/types';

const COLORS = ['#8b5cf6', '#3b82f6', '#06b6d4', '#10b981', '#f59e0b', '#f97316', '#f43f5e', '#d946ef'];
type Tab = 'books' | 'cards' | 'skills' | 'courses';

export default function Learn() {
  const [tab, setTab] = useState<Tab>('books');
  const cards = useCol('cards');
  const due = cards.filter((c) => c.due <= todayStr()).length;
  return (
    <div className="space-y-5">
      <PageHeader icon={<GraduationCap size={20} />} title="Learn" subtitle="Compound your knowledge. Read, remember, and master skills." />
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'books', label: 'Books', icon: <BookOpen size={14} /> },
          { key: 'cards', label: <>Flashcards {due > 0 && <span className="ml-1 px-1.5 rounded-full bg-rose-500 text-white text-[10px]">{due}</span>}</>, icon: <Layers size={14} /> },
          { key: 'skills', label: 'Skills', icon: <Target size={14} /> },
          { key: 'courses', label: 'Courses', icon: <MonitorPlay size={14} /> },
        ]}
      />
      {tab === 'books' && <BooksTab />}
      {tab === 'cards' && <CardsTab />}
      {tab === 'skills' && <SkillsTab />}
      {tab === 'courses' && <CoursesTab />}
    </div>
  );
}

/* ───────────── Books ───────────── */
function BooksTab() {
  const [s] = useSettings();
  const books = useCol('books');
  const [editing, setEditing] = useState<Partial<Book> | null>(null);
  const [open, setOpen] = useState<Book | null>(null);
  const year = String(new Date().getFullYear());
  const doneThisYear = books.filter((b) => b.status === 'done' && b.finishedAt?.startsWith(year)).length;
  const dayOfYear = Math.ceil((Date.now() - new Date(+year, 0, 1).getTime()) / 86400000);
  const expected = (s.readingGoal * dayOfYear) / 365;
  const pagesHeat = useMemo(() => {
    const m: Record<string, number> = {};
    for (const b of books) for (const l of b.pageLog ?? []) m[l.date] = (m[l.date] ?? 0) + l.pages;
    return Object.fromEntries(Object.entries(m).map(([k, v]) => [k, Math.min(1, v / 30)]));
  }, [books]);
  const groups: { key: Book['status']; label: string }[] = [
    { key: 'reading', label: '📖 Currently reading' },
    { key: 'want', label: '📚 Want to read' },
    { key: 'done', label: '✅ Finished' },
  ];
  return (
    <div className="space-y-5">
      <div className="grid md:grid-cols-[auto_1fr] gap-4">
        <Card className="flex items-center gap-4">
          <ProgressRing value={doneThisYear / Math.max(1, s.readingGoal)} size={86} stroke={9}>
            <div className="text-lg font-black">
              {doneThisYear}/{s.readingGoal}
            </div>
          </ProgressRing>
          <div>
            <div className="text-xs text-muted uppercase tracking-widest">{year} reading goal</div>
            <div className={cn('text-sm font-semibold mt-1', !books.length ? 'text-muted' : doneThisYear >= expected ? 'text-win' : 'text-muted')}>
              {!books.length ? 'Add the book you are reading' : doneThisYear >= expected ? 'On track' : `${Math.ceil(expected - doneThisYear)} behind pace`}
            </div>
            <Button size="sm" variant="primary" className="mt-2" icon={<Plus size={14} />} onClick={() => setEditing({ status: 'reading', totalPages: 300, currentPage: 0, color: COLORS[books.length % COLORS.length] })}>
              Add book
            </Button>
          </div>
        </Card>
        <Card>
          <div className="text-xs text-muted uppercase tracking-widest mb-2">Pages read</div>
          <Heatmap values={pagesHeat} weeks={26} cell={11} />
        </Card>
      </div>
      {groups.map((g) => {
        const list = books.filter((b) => b.status === g.key);
        if (!list.length) return null;
        return (
          <Section key={g.key} title={g.label}>
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-6 gap-4">
              {list.map((b) => (
                <motion.button key={b.id} whileHover={{ y: -4, rotate: -1 }} onClick={() => setOpen(b)} className="text-left">
                  <div className="aspect-[2/3] rounded-r-xl rounded-l-sm p-3 flex flex-col justify-between shadow-lg relative overflow-hidden" style={{ background: `linear-gradient(135deg, ${b.color}, color-mix(in srgb, ${b.color} 50%, black))` }}>
                    <div className="absolute left-0 inset-y-0 w-2 bg-black/20" />
                    <div className="font-bold text-white text-sm leading-tight line-clamp-4 pl-1">{b.title}</div>
                    <div className="text-white/70 text-[11px] pl-1">{b.author}</div>
                  </div>
                  {b.status === 'reading' && <ProgressBar value={b.currentPage / Math.max(1, b.totalPages)} className="mt-2" height={5} color={b.color} />}
                  {b.status === 'done' && b.rating ? <div className="text-xs mt-1 text-amber-400">{'★'.repeat(b.rating)}</div> : null}
                </motion.button>
              ))}
            </div>
          </Section>
        );
      })}
      {!books.length && (
        <Card>
          <Empty icon="📚" title="Your library is empty" body="Add the book you're reading now. Track pages, save highlights, and hit your yearly reading goal." />
        </Card>
      )}
      <BookEditor book={editing} onClose={() => setEditing(null)} />
      <BookDetail book={open ? books.find((b) => b.id === open.id) ?? null : null} onClose={() => setOpen(null)} onEdit={(b) => { setOpen(null); setEditing(b); }} />
    </div>
  );
}

function BookEditor({ book, onClose }: { book: Partial<Book> | null; onClose: () => void }) {
  const [b, setB] = useState<Partial<Book>>({});
  const [key, setKey] = useState('');
  const k = book ? book.id ?? 'new' : '';
  if (k !== key) {
    setKey(k);
    if (book) setB(book);
  }
  return (
    <Modal
      open={!!book}
      onClose={onClose}
      title={book?.id ? 'Edit book' : 'Add book'}
      footer={
        <>
          {book?.id && (
            <Button
              variant="danger"
              icon={<Trash2 size={15} />}
              onClick={() => {
                void removeWithUndo('books', book as Book, 'book');
                onClose();
              }}
            />
          )}
          <div className="flex-1" />
          <Button
            variant="primary"
            onClick={async () => {
              if (!b.title?.trim()) return;
              await upsert('books', { ...b, startedAt: b.startedAt ?? (b.status === 'reading' ? todayStr() : undefined) } as Book);
              onClose();
            }}
          >
            Save
          </Button>
        </>
      }
    >
      <div className="space-y-3">
        <Input autoFocus value={b.title ?? ''} onChange={(e) => setB({ ...b, title: e.target.value })} placeholder="Title" className="font-semibold" />
        <Input value={b.author ?? ''} onChange={(e) => setB({ ...b, author: e.target.value })} placeholder="Author" />
        <div className="grid grid-cols-2 gap-3">
          <Field label="Total pages">
            <Input type="number" value={b.totalPages ?? ''} onChange={(e) => setB({ ...b, totalPages: Number(e.target.value) })} />
          </Field>
          <Field label="Status">
            <Select value={b.status} onChange={(e) => setB({ ...b, status: e.target.value as Book['status'] })}>
              <option value="want">Want to read</option>
              <option value="reading">Reading</option>
              <option value="done">Finished</option>
            </Select>
          </Field>
        </div>
        <Field label="Cover color">
          <ColorPicker colors={COLORS} value={b.color ?? COLORS[0]} onChange={(color) => setB({ ...b, color })} />
        </Field>
      </div>
    </Modal>
  );
}

function BookDetail({ book, onClose, onEdit }: { book: Book | null; onClose: () => void; onEdit: (b: Book) => void }) {
  const [page, setPage] = useState('');
  const [hl, setHl] = useState('');
  if (!book) return null;
  const updatePage = async (p: number) => {
    const np = Math.min(book.totalPages, Math.max(0, p));
    const delta = np - book.currentPage;
    const log = [...(book.pageLog ?? [])];
    if (delta > 0) {
      const i = log.findIndex((l) => l.date === todayStr());
      if (i >= 0) log[i] = { ...log[i], pages: log[i].pages + delta };
      else log.push({ date: todayStr(), pages: delta });
    }
    const finished = np >= book.totalPages && book.status !== 'done';
    await patch('books', book.id, { currentPage: np, pageLog: log, status: finished ? 'done' : book.status === 'want' ? 'reading' : book.status, finishedAt: finished ? todayStr() : book.finishedAt, startedAt: book.startedAt ?? todayStr() });
    if (delta > 0) await award(Math.min(20, Math.ceil(delta / 5)), `Read ${delta} pages`, 'intellect');
    if (finished) {
      await award(100, `Finished “${book.title}”`, 'intellect');
      confetti(2.5);
      toast('Book finished! 📚', 'Rate it and save your key takeaways.', 'success');
    }
    setPage('');
  };
  return (
    <Modal open onClose={onClose} title={book.title} size="lg" footer={<Button onClick={() => onEdit(book)}>Edit</Button>}>
      <div className="space-y-5">
        <div>
          <div className="flex justify-between text-sm mb-1">
            <span className="text-muted">
              Page {book.currentPage} of {book.totalPages}
            </span>
            <span className="font-semibold">{Math.round((book.currentPage / Math.max(1, book.totalPages)) * 100)}%</span>
          </div>
          <ProgressBar value={book.currentPage / Math.max(1, book.totalPages)} color={book.color} height={10} glow />
          <div className="flex gap-2 mt-3">
            <Input type="number" value={page} onChange={(e) => setPage(e.target.value)} placeholder="Now on page…" className="!w-40" onKeyDown={(e) => e.key === 'Enter' && page && void updatePage(Number(page))} />
            <Button variant="primary" onClick={() => page && void updatePage(Number(page))}>
              Update
            </Button>
            {[10, 25, 50].map((n) => (
              <Button key={n} size="sm" variant="ghost" onClick={() => void updatePage(book.currentPage + n)}>
                +{n}
              </Button>
            ))}
          </div>
        </div>
        {book.status === 'done' && (
          <Field label="Your rating">
            <Stars value={book.rating ?? 0} onChange={(r) => void patch('books', book.id, { rating: r })} size={24} />
          </Field>
        )}
        <div>
          <div className="text-xs font-medium text-muted uppercase tracking-wide mb-2">Highlights & quotes</div>
          <div className="space-y-2">
            {(book.highlights ?? []).map((h) => (
              <div key={h.id} className="flex gap-2 p-3 rounded-xl bg-surface-2 group">
                <Quote size={14} className="text-accent shrink-0 mt-1" />
                <div className="flex-1 text-sm italic">{h.text}</div>
                <button className="opacity-0 group-hover:opacity-100 text-muted hover:text-rose-400" onClick={() => void patch('books', book.id, { highlights: (book.highlights ?? []).filter((x) => x.id !== h.id) })} aria-label="Remove highlight">
                  <Trash2 size={13} />
                </button>
              </div>
            ))}
          </div>
          <div className="flex gap-2 mt-2">
            <Input value={hl} onChange={(e) => setHl(e.target.value)} placeholder="Add a highlight…" onKeyDown={async (e) => {
              if (e.key === 'Enter' && hl.trim()) {
                await patch('books', book.id, { highlights: [...(book.highlights ?? []), { id: uid(), text: hl.trim(), page: book.currentPage }] });
                setHl('');
              }
            }} />
          </div>
        </div>
        <Field label="Notes & key takeaways">
          <Textarea rows={4} defaultValue={book.notes ?? ''} onBlur={(e) => void patch('books', book.id, { notes: e.target.value })} placeholder="What will you apply from this book?" />
        </Field>
      </div>
    </Modal>
  );
}

/* ───────────── Flashcards ───────────── */
function CardsTab() {
  const decks = useCol('decks');
  const cards = useCol('cards');
  const [studying, setStudying] = useState<string | null>(null); // deck id or 'all'
  const [deckEdit, setDeckEdit] = useState<{ id?: string; name: string; color: string } | null>(null);
  const [adding, setAdding] = useState<string | null>(null);
  const today = todayStr();
  const reviewed = cards.filter((c) => c.reps > 0).length;
  if (studying) return <Study deckId={studying} onExit={() => setStudying(null)} />;
  const dueAll = cards.filter((c) => c.due <= today).length;
  return (
    <div className="space-y-5">
      <div className="flex flex-wrap gap-3 items-center">
        <Card className="!py-3 flex items-center gap-4">
          <div>
            <div className="text-2xl font-black grad-text">{dueAll}</div>
            <div className="text-xs text-muted">due today</div>
          </div>
          <Button variant="primary" disabled={!dueAll} onClick={() => setStudying('all')}>
            Study all
          </Button>
        </Card>
        <div className="text-sm text-muted">
          {cards.length} cards · {reviewed} learned
        </div>
        <div className="flex-1" />
        <Button icon={<Plus size={15} />} onClick={() => setDeckEdit({ name: '', color: COLORS[decks.length % COLORS.length] })}>
          New deck
        </Button>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {decks.map((d) => {
          const dc = cards.filter((c) => c.deckId === d.id);
          const due = dc.filter((c) => c.due <= today).length;
          const mature = dc.filter((c) => c.interval >= 21).length;
          return (
            <Card key={d.id} className="relative overflow-hidden">
              <div className="absolute top-0 inset-x-0 h-1" style={{ background: d.color }} />
              <div className="flex items-start justify-between">
                <div>
                  <div className="font-bold text-lg">{d.name}</div>
                  <div className="text-xs text-muted">
                    {dc.length} cards · {mature} mature
                  </div>
                </div>
                <button className="text-xs text-muted hover:text-fg" onClick={() => setDeckEdit(d)}>
                  Edit
                </button>
              </div>
              <ProgressBar value={dc.length ? mature / dc.length : 0} color={d.color} className="my-3" height={5} />
              <div className="flex gap-2">
                <Button size="sm" variant="primary" disabled={!due} onClick={() => setStudying(d.id)}>
                  Study {due > 0 && `(${due})`}
                </Button>
                <Button size="sm" variant="ghost" icon={<Plus size={13} />} onClick={() => setAdding(d.id)}>
                  Cards
                </Button>
              </div>
            </Card>
          );
        })}
        {!decks.length && (
          <Card className="col-span-full">
            <Empty icon="🧠" title="Never forget what you learn" body="Spaced repetition shows each card right before you'd forget it. 10 minutes a day beats hours of cramming." action={<Button variant="primary" onClick={() => setDeckEdit({ name: '', color: COLORS[0] })}>Create a deck</Button>} />
          </Card>
        )}
      </div>
      <Modal
        open={!!deckEdit}
        onClose={() => setDeckEdit(null)}
        title={deckEdit?.id ? 'Edit deck' : 'New deck'}
        footer={
          <>
            {deckEdit?.id && (
              <Button
                variant="danger"
                icon={<Trash2 size={15} />}
                onClick={async () => {
                  if (!confirm('Delete this deck and all its cards?')) return;
                  for (const c of cards.filter((x) => x.deckId === deckEdit.id)) await remove('cards', c.id);
                  await remove('decks', deckEdit.id!);
                  setDeckEdit(null);
                }}
              />
            )}
            <div className="flex-1" />
            <Button
              variant="primary"
              onClick={async () => {
                if (!deckEdit?.name.trim()) return;
                await upsert('decks', deckEdit);
                setDeckEdit(null);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        {deckEdit && (
          <div className="space-y-3">
            <Input autoFocus value={deckEdit.name} onChange={(e) => setDeckEdit({ ...deckEdit, name: e.target.value })} placeholder="Spanish, AWS, Anatomy…" />
            <ColorPicker colors={COLORS} value={deckEdit.color} onChange={(color) => setDeckEdit({ ...deckEdit, color })} />
          </div>
        )}
      </Modal>
      <AddCards deckId={adding} onClose={() => setAdding(null)} />
    </div>
  );
}

function AddCards({ deckId, onClose }: { deckId: string | null; onClose: () => void }) {
  const [front, setFront] = useState('');
  const [back, setBack] = useState('');
  const [bulk, setBulk] = useState('');
  const [mode, setMode] = useState<'one' | 'bulk'>('one');
  const cards = useCol('cards').filter((c) => c.deckId === deckId);
  const make = (f: string, b: string) => upsert('cards', { deckId: deckId!, front: f, back: b, ease: 2.5, interval: 0, reps: 0, lapses: 0, due: todayStr() });
  return (
    <Modal open={!!deckId} onClose={onClose} title="Add cards" size="lg">
      <Tabs size="sm" value={mode} onChange={setMode} tabs={[{ key: 'one', label: 'One by one' }, { key: 'bulk', label: 'Bulk import' }]} className="mb-4" />
      {mode === 'one' ? (
        <div className="space-y-3">
          <Textarea rows={2} value={front} onChange={(e) => setFront(e.target.value)} placeholder="Front (question)" autoFocus />
          <Textarea rows={2} value={back} onChange={(e) => setBack(e.target.value)} placeholder="Back (answer)" />
          <Button
            variant="primary"
            onClick={async () => {
              if (!front.trim() || !back.trim()) return;
              await make(front.trim(), back.trim());
              setFront('');
              setBack('');
            }}
          >
            Add card
          </Button>
        </div>
      ) : (
        <div className="space-y-3">
          <p className="text-sm text-muted">One card per line, front and back separated by a tab, “ :: ” or “ | ”.</p>
          <Textarea rows={8} value={bulk} onChange={(e) => setBulk(e.target.value)} placeholder={'hola :: hello\ngracias :: thank you'} />
          <Button
            variant="primary"
            onClick={async () => {
              const rows = bulk.split('\n').map((l) => l.split(/\t| :: | \| /)).filter((p) => p.length >= 2 && p[0].trim() && p[1].trim());
              for (const [f, b] of rows) await make(f.trim(), b.trim());
              toast(`Added ${rows.length} cards`, undefined, 'success');
              setBulk('');
            }}
          >
            Import
          </Button>
        </div>
      )}
      <div className="mt-5 max-h-60 overflow-y-auto space-y-1">
        {cards.map((c) => (
          <div key={c.id} className="flex gap-3 text-sm p-2 rounded-lg hover:bg-surface-2 group">
            <span className="flex-1 truncate">{c.front}</span>
            <span className="flex-1 truncate text-muted">{c.back}</span>
            <span className="text-xs text-faint">{c.due}</span>
            <button className="opacity-0 group-hover:opacity-100 text-muted hover:text-rose-400" onClick={() => void remove('cards', c.id)} aria-label="Delete card">
              <Trash2 size={13} />
            </button>
          </div>
        ))}
      </div>
    </Modal>
  );
}

function Study({ deckId, onExit }: { deckId: string; onExit: () => void }) {
  const all = useCol('cards');
  const [queue] = useState(() => all.filter((c) => (deckId === 'all' || c.deckId === deckId) && c.due <= todayStr()).sort(() => Math.random() - 0.5).map((c) => c.id));
  const [i, setI] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [again, setAgain] = useState<string[]>([]);
  const [count, setCount] = useState(0);
  const ids = [...queue, ...again];
  const card = all.find((c) => c.id === ids[i]);
  if (!card || i >= ids.length) {
    return (
      <Card className="text-center !py-16">
        <div className="text-6xl mb-4">🎉</div>
        <div className="text-2xl font-bold">Session complete</div>
        <p className="text-muted mt-1">{count} reviews done. Come back tomorrow.</p>
        <Button
          variant="primary"
          className="mt-6"
          onClick={async () => {
            if (count) {
              await award(Math.min(50, count * 2), `Reviewed ${count} flashcards`, 'intellect');
              confetti(1);
            }
            onExit();
          }}
        >
          Finish
        </Button>
      </Card>
    );
  }
  const grade = async (g: Grade) => {
    sfx.pop();
    await patch('cards', card.id, review(card, g));
    if (g < 3 && !again.includes(card.id)) setAgain([...again, card.id]);
    setCount(count + 1);
    setFlipped(false);
    setI(i + 1);
  };
  const BTN: { g: Grade; label: string; color: string }[] = [
    { g: 0, label: 'Again', color: '#f43f5e' },
    { g: 3, label: 'Hard', color: '#f59e0b' },
    { g: 4, label: 'Good', color: '#10b981' },
    { g: 5, label: 'Easy', color: '#3b82f6' },
  ];
  return (
    <div className="max-w-2xl mx-auto space-y-5">
      <div className="flex items-center gap-3">
        <Button size="sm" variant="ghost" onClick={onExit}>
          ← Exit
        </Button>
        <ProgressBar value={i / ids.length} className="flex-1" />
        <span className="text-sm text-muted tabular-nums">
          {i}/{ids.length}
        </span>
      </div>
      <div className="[perspective:1200px]">
        <motion.div
          onClick={() => setFlipped(!flipped)}
          animate={{ rotateY: flipped ? 180 : 0 }}
          transition={{ duration: 0.45, type: 'spring', bounce: 0.2 }}
          className="relative h-72 cursor-pointer [transform-style:preserve-3d]"
        >
          <div className="absolute inset-0 card flex items-center justify-center text-center text-2xl font-semibold p-8 [backface-visibility:hidden] whitespace-pre-wrap">{card.front}</div>
          <div className="absolute inset-0 card flex items-center justify-center text-center text-xl p-8 [backface-visibility:hidden] [transform:rotateY(180deg)] whitespace-pre-wrap bg-accent/5">{card.back}</div>
        </motion.div>
      </div>
      <AnimatePresence mode="wait">
        {flipped ? (
          <motion.div key="g" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} className="grid grid-cols-4 gap-2">
            {BTN.map((b) => (
              <button key={b.g} onClick={() => void grade(b.g)} className="py-3 rounded-2xl font-semibold border transition hover:scale-[1.03]" style={{ borderColor: b.color, color: b.color, background: `color-mix(in srgb, ${b.color} 10%, transparent)` }}>
                {b.label}
                <div className="text-[11px] opacity-70 font-normal">{previewInterval(card, b.g)}</div>
              </button>
            ))}
          </motion.div>
        ) : (
          <motion.div key="s" initial={{ opacity: 0 }} animate={{ opacity: 1 }}>
            <Button variant="primary" size="lg" className="w-full" icon={<RotateCcw size={16} />} onClick={() => setFlipped(true)}>
              Show answer
            </Button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/* ───────────── Skills ───────────── */
function SkillsTab() {
  const skills = useCol('skills');
  const logs = useCol('skillLogs');
  const [editing, setEditing] = useState<Partial<Skill> | null>(null);
  const [logFor, setLogFor] = useState<Skill | null>(null);
  const [min, setMin] = useState(30);
  const [note, setNote] = useState('');
  return (
    <div className="space-y-5">
      <div className="flex justify-between items-center">
        <p className="text-sm text-muted max-w-xl">The first 20 hours of deliberate practice take you from clueless to competent. Track your hours toward mastery.</p>
        <Button variant="primary" icon={<Plus size={15} />} onClick={() => setEditing({ goalHours: 20, color: COLORS[skills.length % COLORS.length], icon: '🎯' })}>
          New skill
        </Button>
      </div>
      <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {skills.map((sk) => {
          const sl = logs.filter((l) => l.skillId === sk.id);
          const hours = sum(sl.map((l) => l.minutes)) / 60;
          const week = sum(sl.filter((l) => l.date > dstr(addDays(new Date(), -7))).map((l) => l.minutes));
          return (
            <Card key={sk.id}>
              <div className="flex items-center gap-3">
                <ProgressRing value={hours / sk.goalHours} size={64} stroke={7} color={sk.color}>
                  <span className="text-xl">{sk.icon}</span>
                </ProgressRing>
                <div className="flex-1 min-w-0">
                  <div className="font-bold truncate">{sk.name}</div>
                  <div className="text-sm">
                    <b>{hours.toFixed(1)}</b>
                    <span className="text-muted">/{sk.goalHours}h</span>
                  </div>
                  <div className="text-xs text-muted">{fmtMin(week)} this week</div>
                </div>
                <button className="text-xs text-muted hover:text-fg self-start" onClick={() => setEditing(sk)}>
                  Edit
                </button>
              </div>
              <Button size="sm" variant="soft" className="w-full mt-3" icon={<Plus size={13} />} onClick={() => setLogFor(sk)}>
                Log practice
              </Button>
            </Card>
          );
        })}
        {!skills.length && (
          <Card className="col-span-full">
            <Empty icon="🎸" title="What do you want to master?" body="Guitar, coding, a language, drawing. Log practice and watch the hours stack up." />
          </Card>
        )}
      </div>
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit skill' : 'New skill'}
        footer={
          <>
            {editing?.id && (
              <Button
                variant="danger"
                icon={<Trash2 size={15} />}
                onClick={() => {
                  void removeWithUndo('skills', editing as Skill, 'skill');
                  setEditing(null);
                }}
              />
            )}
            <div className="flex-1" />
            <Button
              variant="primary"
              onClick={async () => {
                if (!editing?.name?.trim()) return;
                await upsert('skills', editing as Skill);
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
            <div className="flex gap-2">
              <Input value={editing.icon ?? ''} onChange={(e) => setEditing({ ...editing, icon: e.target.value })} className="!w-16 text-center text-xl" />
              <Input autoFocus value={editing.name ?? ''} onChange={(e) => setEditing({ ...editing, name: e.target.value })} placeholder="Skill name" />
            </div>
            <Field label="Goal (hours)">
              <div className="flex gap-2">
                {[20, 100, 1000, 10000].map((h) => (
                  <Chip key={h} active={editing.goalHours === h} onClick={() => setEditing({ ...editing, goalHours: h })}>
                    {h.toLocaleString()}h
                  </Chip>
                ))}
                <Input type="number" value={editing.goalHours} onChange={(e) => setEditing({ ...editing, goalHours: Number(e.target.value) })} className="!w-24" />
              </div>
            </Field>
            <ColorPicker colors={COLORS} value={editing.color ?? COLORS[0]} onChange={(color) => setEditing({ ...editing, color })} />
          </div>
        )}
      </Modal>
      <Modal
        open={!!logFor}
        onClose={() => setLogFor(null)}
        title={`Log practice: ${logFor?.name}`}
        footer={
          <Button
            variant="primary"
            onClick={async () => {
              await upsert('skillLogs', { skillId: logFor!.id, date: todayStr(), minutes: min, note: note || undefined });
              await award(Math.ceil(min / 5), `Practiced ${logFor!.name}`, 'intellect');
              setLogFor(null);
              setNote('');
            }}
          >
            Log {min} min
          </Button>
        }
      >
        <div className="space-y-3">
          <div className="flex gap-2 flex-wrap">
            {[15, 30, 45, 60, 90, 120].map((m) => (
              <Chip key={m} active={min === m} onClick={() => setMin(m)}>
                {m}m
              </Chip>
            ))}
            <Input type="number" value={min} onChange={(e) => setMin(Number(e.target.value))} className="!w-24" />
          </div>
          <Input value={note} onChange={(e) => setNote(e.target.value)} placeholder="What did you practice?" />
        </div>
      </Modal>
    </div>
  );
}

/* ───────────── Courses ───────────── */
function CoursesTab() {
  const courses = useCol('courses');
  const [editing, setEditing] = useState<Partial<Course> | null>(null);
  return (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button variant="primary" icon={<Plus size={15} />} onClick={() => setEditing({ totalLessons: 20, doneLessons: 0, status: 'active' })}>
          Add course
        </Button>
      </div>
      <div className="grid md:grid-cols-2 gap-4">
        {courses.map((c) => (
          <Card key={c.id} className={cn(c.status === 'done' && 'opacity-70')}>
            <div className="flex items-start gap-3">
              <div className="flex-1 min-w-0">
                <div className="font-bold truncate">{c.title}</div>
                <div className="text-xs text-muted">
                  {c.platform} {c.url && (
                    <a href={c.url} target="_blank" rel="noopener noreferrer" className="text-accent ml-1">
                      Open ↗
                    </a>
                  )}
                </div>
              </div>
              <button className="text-xs text-muted hover:text-fg" onClick={() => setEditing(c)}>
                Edit
              </button>
            </div>
            <div className="flex items-center gap-3 mt-3">
              <ProgressBar value={c.doneLessons / Math.max(1, c.totalLessons)} className="flex-1" />
              <span className="text-sm tabular-nums">
                {c.doneLessons}/{c.totalLessons}
              </span>
              <Button
                size="sm"
                variant="soft"
                disabled={c.doneLessons >= c.totalLessons}
                onClick={async () => {
                  const n = c.doneLessons + 1;
                  await patch('courses', c.id, { doneLessons: n, status: n >= c.totalLessons ? 'done' : c.status });
                  await award(5, `Lesson: ${c.title}`, 'intellect');
                  if (n >= c.totalLessons) {
                    await award(75, `Completed ${c.title}`, 'intellect');
                    confetti(2);
                  }
                }}
              >
                +1 lesson
              </Button>
            </div>
          </Card>
        ))}
        {!courses.length && (
          <Card className="col-span-full">
            <Empty icon="🎓" title="No courses yet" body="Track online courses lesson by lesson so you actually finish them." />
          </Card>
        )}
      </div>
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit course' : 'Add course'}
        footer={
          <>
            {editing?.id && (
              <Button
                variant="danger"
                icon={<Trash2 size={15} />}
                onClick={() => {
                  void remove('courses', editing.id!);
                  setEditing(null);
                }}
              />
            )}
            <div className="flex-1" />
            <Button
              variant="primary"
              onClick={async () => {
                if (!editing?.title?.trim()) return;
                await upsert('courses', editing as Course);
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
            <Input autoFocus value={editing.title ?? ''} onChange={(e) => setEditing({ ...editing, title: e.target.value })} placeholder="Course title" />
            <div className="grid grid-cols-2 gap-3">
              <Input value={editing.platform ?? ''} onChange={(e) => setEditing({ ...editing, platform: e.target.value })} placeholder="Platform" />
              <Input value={editing.url ?? ''} onChange={(e) => setEditing({ ...editing, url: e.target.value })} placeholder="https://…" />
              <Field label="Total lessons">
                <Input type="number" value={editing.totalLessons} onChange={(e) => setEditing({ ...editing, totalLessons: Number(e.target.value) })} />
              </Field>
              <Field label="Done">
                <Input type="number" value={editing.doneLessons} onChange={(e) => setEditing({ ...editing, doneLessons: Number(e.target.value) })} />
              </Field>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}


