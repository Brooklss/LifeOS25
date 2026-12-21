import { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { formatDistanceToNow } from 'date-fns';
import { StickyNote, Plus, Pin, Search, Trash2, Eye, Pencil, Link2, FolderKanban, Layers, Library, Archive as ArchiveIcon, ChevronLeft } from 'lucide-react';
import { useCol, upsert, patch } from '../lib/store';
import { renderMarkdown, wikiLinks } from '../lib/markdown';
import { removeWithUndo } from '../lib/actions';
import { award } from '../lib/xp';
import { useMedia } from '../lib/hooks';
import { cn } from '../lib/utils';
import { Button, Input, Empty, Chip } from '../components/ui';
import type { Note } from '../lib/types';

const PARA: { key: Note['para'] | 'all'; label: string; icon: React.ReactNode; hint: string }[] = [
  { key: 'all', label: 'All notes', icon: <StickyNote size={15} />, hint: '' },
  { key: 'projects', label: 'Projects', icon: <FolderKanban size={15} />, hint: 'Short-term efforts with a goal and a deadline' },
  { key: 'areas', label: 'Areas', icon: <Layers size={15} />, hint: 'Ongoing responsibilities to maintain' },
  { key: 'resources', label: 'Resources', icon: <Library size={15} />, hint: 'Topics of interest and reference' },
  { key: 'archive', label: 'Archive', icon: <ArchiveIcon size={15} />, hint: 'Inactive items from the other three' },
];

export default function Notes() {
  const notes = useCol('notes');
  const [params, setParams] = useSearchParams();
  const [folder, setFolder] = useState<Note['para'] | 'all'>('all');
  const [q, setQ] = useState('');
  const [tag, setTag] = useState<string | null>(null);
  const mobile = useMedia('(max-width: 767px)');
  const openId = params.get('open');
  const open = notes.find((n) => n.id === openId) ?? null;
  const setOpen = (id: string | null) => setParams(id ? { open: id } : {}, { replace: true });
  const tags = Array.from(new Set(notes.flatMap((n) => n.tags ?? []))).sort();
  const list = notes
    .filter((n) => (folder === 'all' ? n.para !== 'archive' : n.para === folder))
    .filter((n) => !tag || n.tags?.includes(tag))
    .filter((n) => !q || (n.title + ' ' + n.content).toLowerCase().includes(q.toLowerCase()))
    .sort((a, b) => Number(!!b.pinned) - Number(!!a.pinned) || b.updatedAt - a.updatedAt);
  const create = async (title = '') => {
    const n = await upsert('notes', { title, content: '', para: folder === 'all' ? 'resources' : folder, tags: [] });
    if (notes.length === 0) await award(5, 'First note', 'intellect');
    setOpen(n.id);
    return n;
  };
  const openByTitle = async (title: string) => {
    const existing = notes.find((n) => n.title.toLowerCase() === title.toLowerCase());
    if (existing) setOpen(existing.id);
    else await create(title);
  };

  const showList = !mobile || !open;
  return (
    <div className="flex gap-4 h-[calc(100vh-7rem)] md:h-[calc(100vh-6rem)]">
      {!mobile && (
        <div className="w-48 shrink-0 space-y-1">
          <div className="flex items-center gap-2 px-2 mb-3">
            <StickyNote size={18} className="text-accent" />
            <span className="font-bold text-lg">Notes</span>
          </div>
          {PARA.map((p) => (
            <button key={p.key} title={p.hint} onClick={() => setFolder(p.key)} className={cn('w-full flex items-center gap-2 px-3 py-2 rounded-xl text-sm transition', folder === p.key ? 'bg-accent/15 text-fg font-medium' : 'text-muted hover:bg-surface-2')}>
              {p.icon}
              <span className="flex-1 text-left">{p.label}</span>
              <span className="text-xs text-faint">{p.key === 'all' ? notes.filter((n) => n.para !== 'archive').length : notes.filter((n) => n.para === p.key).length}</span>
            </button>
          ))}
          {tags.length > 0 && (
            <div className="pt-4">
              <div className="text-[11px] uppercase tracking-wider text-faint px-3 mb-1">Tags</div>
              <div className="flex flex-wrap gap-1 px-2">
                {tags.map((t) => (
                  <Chip key={t} active={tag === t} onClick={() => setTag(tag === t ? null : t)}>
                    #{t}
                  </Chip>
                ))}
              </div>
            </div>
          )}
        </div>
      )}
      {showList && (
        <div className={cn('flex flex-col min-h-0', mobile ? 'flex-1' : 'w-72 shrink-0')}>
          <div className="flex gap-2 mb-3">
            <div className="relative flex-1">
              <Search size={15} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
              <Input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search notes" className="!pl-9" />
            </div>
            <Button variant="primary" onClick={() => void create()} aria-label="New note">
              <Plus size={16} />
            </Button>
          </div>
          {mobile && (
            <div className="flex gap-1 overflow-x-auto no-scrollbar mb-2">
              {PARA.map((p) => (
                <Chip key={p.key} active={folder === p.key} onClick={() => setFolder(p.key)}>
                  {p.label}
                </Chip>
              ))}
            </div>
          )}
          <div className="flex-1 overflow-y-auto space-y-1 pr-1">
            {list.map((n) => (
              <button key={n.id} onClick={() => setOpen(n.id)} className={cn('w-full text-left p-3 rounded-2xl transition border', open?.id === n.id ? 'bg-accent/10 border-accent/40' : 'border-transparent hover:bg-surface-2')}>
                <div className="flex items-center gap-1.5">
                  {n.pinned && <Pin size={12} className="text-accent shrink-0" />}
                  <span className="font-semibold text-sm truncate">{n.title || 'Untitled'}</span>
                </div>
                <div className="text-xs text-muted line-clamp-2 mt-0.5">{n.content.replace(/[#*>`[\]-]/g, '').slice(0, 120) || 'Empty note'}</div>
                <div className="text-[10px] text-faint mt-1">{formatDistanceToNow(n.updatedAt, { addSuffix: true })}</div>
              </button>
            ))}
            {!list.length && <Empty icon="🗒️" title="No notes here" body="Capture ideas, link them with [[wikilinks]], and build a second brain." />}
          </div>
        </div>
      )}
      {open ? (
        <Editor key={open.id} note={open} notes={notes} onBack={() => setOpen(null)} onLink={(t) => void openByTitle(t)} onOpen={setOpen} mobile={mobile} />
      ) : (
        !mobile && (
          <div className="flex-1 card flex items-center justify-center">
            <Empty icon="✨" title="Select or create a note" body="Tip: type [[Note title]] to link notes together. Missing notes are created on click." action={<Button variant="primary" icon={<Plus size={15} />} onClick={() => void create()}>New note</Button>} />
          </div>
        )
      )}
    </div>
  );
}

function Editor({ note, notes, onBack, onLink, onOpen, mobile }: { note: Note; notes: Note[]; onBack: () => void; onLink: (t: string) => void; onOpen: (id: string) => void; mobile: boolean }) {
  const [title, setTitle] = useState(note.title);
  const [content, setContent] = useState(note.content);
  const [preview, setPreview] = useState(!!note.content);
  const [tagInput, setTagInput] = useState('');
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const t = setTimeout(() => void patch('notes', note.id, { title, content }), 500);
    return () => clearTimeout(t);
  }, [title, content, note.id]);
  const backlinks = useMemo(() => notes.filter((n) => n.id !== note.id && title && wikiLinks(n.content).some((l) => l.toLowerCase() === title.toLowerCase())), [notes, note.id, title]);
  const outgoing = wikiLinks(content);
  return (
    <div className="flex-1 card !p-0 flex flex-col min-w-0 overflow-hidden">
      <div className="flex items-center gap-1 px-3 py-2 border-b border-line">
        {mobile && (
          <Button size="sm" variant="ghost" onClick={onBack} aria-label="Back">
            <ChevronLeft size={16} />
          </Button>
        )}
        <select value={note.para} onChange={(e) => void patch('notes', note.id, { para: e.target.value as Note['para'] })} className="bg-transparent text-xs text-muted outline-none cursor-pointer">
          {PARA.slice(1).map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
        <div className="flex-1" />
        <Button size="sm" variant="ghost" onClick={() => void patch('notes', note.id, { pinned: !note.pinned })} aria-label="Pin" className={cn(note.pinned && 'text-accent')}>
          <Pin size={15} />
        </Button>
        <Button size="sm" variant="ghost" icon={preview ? <Pencil size={14} /> : <Eye size={14} />} onClick={() => setPreview(!preview)}>
          {preview ? 'Edit' : 'Preview'}
        </Button>
        <Button
          size="sm"
          variant="ghost"
          aria-label="Delete note"
          onClick={() => {
            void removeWithUndo('notes', note, 'note');
            onBack();
          }}
        >
          <Trash2 size={15} />
        </Button>
      </div>
      <div className="flex-1 overflow-y-auto p-5 sm:p-8">
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Untitled" className="w-full bg-transparent text-3xl font-black outline-none mb-2" />
        <div className="flex flex-wrap items-center gap-1.5 mb-5">
          {(note.tags ?? []).map((t) => (
            <Chip key={t} onClick={() => void patch('notes', note.id, { tags: (note.tags ?? []).filter((x) => x !== t) })}>
              #{t} ×
            </Chip>
          ))}
          <input
            value={tagInput}
            onChange={(e) => setTagInput(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && tagInput.trim()) {
                void patch('notes', note.id, { tags: Array.from(new Set([...(note.tags ?? []), tagInput.trim().replace(/^#/, '')])) });
                setTagInput('');
              }
            }}
            placeholder="+ tag"
            className="bg-transparent text-xs outline-none w-20 text-muted"
          />
        </div>
        {preview ? (
          <div
            className="prose-lite min-h-[40vh] cursor-text"
            onClick={(e) => {
              const a = (e.target as HTMLElement).closest('a.wikilink') as HTMLElement | null;
              if (a) {
                e.preventDefault();
                onLink(a.dataset.wiki!);
              } else if (!(e.target as HTMLElement).closest('a')) setPreview(false);
            }}
            dangerouslySetInnerHTML={{ __html: renderMarkdown(content) || '<p class="text-muted">Click to start writing…</p>' }}
          />
        ) : (
          <textarea
            autoFocus
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={'Start writing… Markdown supported.\n\nLink ideas with [[Another note]].'}
            className="w-full min-h-[50vh] bg-transparent outline-none resize-none leading-relaxed text-[15px] font-mono"
          />
        )}
        {(backlinks.length > 0 || outgoing.length > 0) && (
          <div className="mt-10 pt-5 border-t border-line grid sm:grid-cols-2 gap-6">
            {backlinks.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-muted uppercase tracking-wider mb-2 flex items-center gap-1">
                  <Link2 size={12} /> {backlinks.length} backlink{backlinks.length > 1 && 's'}
                </div>
                {backlinks.map((b) => (
                  <button key={b.id} onClick={() => onOpen(b.id)} className="block w-full text-left p-2 rounded-xl hover:bg-surface-2 text-sm">
                    {b.title}
                  </button>
                ))}
              </div>
            )}
            {outgoing.length > 0 && (
              <div>
                <div className="text-xs font-semibold text-muted uppercase tracking-wider mb-2">Links to</div>
                {outgoing.map((t) => {
                  const exists = notes.some((n) => n.title.toLowerCase() === t.toLowerCase());
                  return (
                    <button key={t} onClick={() => onLink(t)} className={cn('block w-full text-left p-2 rounded-xl hover:bg-surface-2 text-sm', !exists && 'text-muted italic')}>
                      {t} {!exists && '(create)'}
                    </button>
                  );
                })}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
