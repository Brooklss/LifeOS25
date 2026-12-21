import { useEffect, useRef, useState } from 'react';
import { cn, minToTime } from '../lib/utils';

export interface GridItem {
  id: string;
  col: number;
  start: number; // minutes from midnight
  end: number;
  title: string;
  color: string;
  sub?: string;
  done?: boolean;
}

const START = 5 * 60;
const END = 24 * 60;
const snap = (m: number) => Math.round(m / 15) * 15;

/** Drag-to-create, drag-to-move, drag-to-resize time grid. */
export function TimeGrid({
  columns,
  items,
  onCreate,
  onChange,
  onClick,
  onDropTask,
  nowCol,
  hourPx = 48,
}: {
  columns: { key: string; label: string; sub?: string; highlight?: boolean }[];
  items: GridItem[];
  onCreate?: (col: number, start: number, end: number) => void;
  onChange?: (id: string, col: number, start: number, end: number) => void;
  onClick?: (id: string) => void;
  onDropTask?: (col: number, start: number, taskId: string) => void;
  nowCol?: number;
  hourPx?: number;
}) {
  const colRefs = useRef<(HTMLDivElement | null)[]>([]);
  const scroller = useRef<HTMLDivElement>(null);
  const [draft, setDraft] = useState<{ col: number; a: number; b: number } | null>(null);
  const [drag, setDrag] = useState<{ id: string; mode: 'move' | 'resize'; col: number; start: number; end: number; offset: number; moved: boolean } | null>(null);
  const [now, setNow] = useState(new Date());
  const pxPerMin = hourPx / 60;

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 60000);
    scroller.current?.scrollTo({ top: Math.max(0, (new Date().getHours() * 60 - START - 90) * pxPerMin) });
    return () => clearInterval(id);
  }, [pxPerMin]);

  const minAt = (col: number, clientY: number) => {
    const r = colRefs.current[col]!.getBoundingClientRect();
    return Math.max(START, Math.min(END, START + (clientY - r.top) / pxPerMin));
  };
  const colAt = (clientX: number) => {
    const i = colRefs.current.findIndex((el) => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return clientX >= r.left && clientX <= r.right;
    });
    return i;
  };

  useEffect(() => {
    if (!draft && !drag) return;
    const move = (e: PointerEvent) => {
      if (draft) setDraft({ ...draft, b: snap(minAt(draft.col, e.clientY)) });
      if (drag) {
        if (drag.mode === 'resize') {
          setDrag({ ...drag, end: Math.max(drag.start + 15, snap(minAt(drag.col, e.clientY))), moved: true });
        } else {
          const c = colAt(e.clientX);
          const col = c >= 0 ? c : drag.col;
          const len = drag.end - drag.start;
          const s = Math.max(START, Math.min(END - len, snap(minAt(col, e.clientY) - drag.offset)));
          if (s !== drag.start || col !== drag.col) setDrag({ ...drag, col, start: s, end: s + len, moved: true });
        }
      }
    };
    const up = () => {
      if (draft) {
        const a = Math.min(draft.a, draft.b);
        let b = Math.max(draft.a, draft.b);
        if (b - a < 15) b = a + 30;
        onCreate?.(draft.col, a, b);
        setDraft(null);
      }
      if (drag) {
        if (drag.moved) onChange?.(drag.id, drag.col, drag.start, drag.end);
        else onClick?.(drag.id);
        setDrag(null);
      }
    };
    window.addEventListener('pointermove', move);
    window.addEventListener('pointerup', up, { once: true });
    return () => {
      window.removeEventListener('pointermove', move);
      window.removeEventListener('pointerup', up);
    };
  });

  const hours = Array.from({ length: (END - START) / 60 }, (_, i) => START / 60 + i);
  const nowMin = now.getHours() * 60 + now.getMinutes();

  return (
    <div className="card !p-0 overflow-hidden select-none">
      <div className="flex border-b border-line bg-surface/60">
        <div className="w-12 shrink-0" />
        {columns.map((c) => (
          <div key={c.key} className={cn('flex-1 text-center py-2 min-w-[90px]', c.highlight && 'text-accent')}>
            <div className="text-[11px] uppercase tracking-wide text-muted">{c.label}</div>
            {c.sub && <div className={cn('text-lg font-bold', c.highlight && 'grad-text')}>{c.sub}</div>}
          </div>
        ))}
      </div>
      <div ref={scroller} className="overflow-auto max-h-[68vh]">
        <div className="flex relative" style={{ height: (END - START) * pxPerMin }}>
          <div className="w-12 shrink-0 relative">
            {hours.map((h) => (
              <div key={h} className="absolute right-2 text-[10px] text-faint -translate-y-1/2" style={{ top: (h * 60 - START) * pxPerMin }}>
                {h % 12 === 0 ? 12 : h % 12}
                {h < 12 ? 'a' : 'p'}
              </div>
            ))}
          </div>
          {columns.map((c, ci) => (
            <div
              key={c.key}
              ref={(el) => {
                colRefs.current[ci] = el;
              }}
              className="flex-1 relative border-l border-line/60 min-w-[90px] touch-none"
              onPointerDown={(e) => {
                if (e.button !== 0 || !onCreate) return;
                const m = snap(minAt(ci, e.clientY));
                setDraft({ col: ci, a: m, b: m + 30 });
              }}
              onDragOver={(e) => onDropTask && e.preventDefault()}
              onDrop={(e) => {
                const id = e.dataTransfer.getData('text/task');
                if (id && onDropTask) onDropTask(ci, snap(minAt(ci, e.clientY)), id);
              }}
            >
              {hours.map((h) => (
                <div key={h} className="absolute inset-x-0 border-t border-line/40" style={{ top: (h * 60 - START) * pxPerMin }} />
              ))}
              {nowCol === ci && nowMin >= START && (
                <div className="absolute inset-x-0 z-20 pointer-events-none" style={{ top: (nowMin - START) * pxPerMin }}>
                  <div className="h-0.5 bg-rose-500 relative">
                    <span className="absolute -left-1 -top-1 w-2.5 h-2.5 rounded-full bg-rose-500" />
                  </div>
                </div>
              )}
              {items
                .filter((it) => (drag?.id === it.id ? drag.col : it.col) === ci)
                .map((it) => {
                  const s = drag?.id === it.id ? drag.start : it.start;
                  const e = drag?.id === it.id ? drag.end : it.end;
                  const h = Math.max(18, (e - s) * pxPerMin - 2);
                  return (
                    <div
                      key={it.id}
                      onPointerDown={(ev) => {
                        ev.stopPropagation();
                        if (ev.button !== 0) return;
                        setDrag({ id: it.id, mode: 'move', col: ci, start: it.start, end: it.end, offset: minAt(ci, ev.clientY) - it.start, moved: false });
                      }}
                      className={cn('absolute left-1 right-1 rounded-lg px-2 py-1 text-xs overflow-hidden cursor-grab active:cursor-grabbing z-10 border-l-[3px] shadow-sm', drag?.id === it.id && 'z-30 shadow-xl ring-1 ring-white/30', it.done && 'opacity-50')}
                      style={{ top: (s - START) * pxPerMin + 1, height: h, background: `color-mix(in srgb, ${it.color} 22%, var(--surface))`, borderLeftColor: it.color }}
                    >
                      <div className={cn('font-semibold truncate', it.done && 'line-through')}>{it.title}</div>
                      {h > 30 && (
                        <div className="text-[10px] text-muted">
                          {minToTime(s)}–{minToTime(e)} {it.sub && `· ${it.sub}`}
                        </div>
                      )}
                      <div
                        className="absolute bottom-0 inset-x-0 h-2 cursor-ns-resize"
                        onPointerDown={(ev) => {
                          ev.stopPropagation();
                          setDrag({ id: it.id, mode: 'resize', col: ci, start: it.start, end: it.end, offset: 0, moved: false });
                        }}
                      />
                    </div>
                  );
                })}
              {draft && draft.col === ci && (
                <div
                  className="absolute left-1 right-1 rounded-lg grad-bg opacity-60 z-20 text-[10px] text-white px-2 py-1"
                  style={{ top: (Math.min(draft.a, draft.b) - START) * pxPerMin, height: Math.max(12, Math.abs(draft.b - draft.a) * pxPerMin) }}
                >
                  {minToTime(Math.min(draft.a, draft.b))}–{minToTime(Math.max(draft.a, draft.b))}
                </div>
              )}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
