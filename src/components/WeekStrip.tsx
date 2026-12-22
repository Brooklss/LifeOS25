import { useEffect, useState, type KeyboardEvent } from 'react';
import { createPortal } from 'react-dom';
import { weekLabel, type Week } from '../lib/weeks';
import type { WeekPoint } from '../lib/goals';
import { clamp, cn } from '../lib/utils';

const columns = (n: number) => ({ gridTemplateColumns: `repeat(${n}, minmax(0, 1fr))` });

/** Month names above the weeks, with a small arrow over the running one. */
export function WeekHeader({ weeks, now }: { weeks: Week[]; now: string }) {
  const here = weeks.findIndex((w) => w.start === now);
  return (
    <div className="grid gap-x-1" style={columns(weeks.length)} aria-hidden>
      {weeks.map(
        (w, i) =>
          w.month && (
            <span key={w.start} className="text-xs text-muted" style={{ gridRow: 1, gridColumn: `${i + 1} / span 3` }}>
              {w.month}
            </span>
          ),
      )}
      <span
        className={cn('mx-auto mt-1 mb-1 border-x-4 border-x-transparent border-t-[5px] border-t-fg', here < 0 && 'invisible')}
        style={{ gridRow: 2, gridColumn: Math.max(here, 0) + 1 }}
      />
    </div>
  );
}

/** One column per week, filled from the bottom. Past weeks are grey and the running week stands out. */
export function WeekStrip({ points, label, selected, onSelect, tall }: { points: WeekPoint[]; label: string; selected?: string; onSelect?: (week: string) => void; tall?: boolean }) {
  const [tip, setTip] = useState<{ x: number; y: number; p: WeekPoint } | null>(null);
  useEffect(() => {
    if (!tip) return;
    const hide = () => setTip(null);
    window.addEventListener('scroll', hide, true);
    return () => window.removeEventListener('scroll', hide, true);
  }, [tip]);

  const show = (el: HTMLElement, p: WeekPoint) => {
    if (p.when === 'future') return setTip(null);
    const r = el.getBoundingClientRect();
    setTip({ x: clamp(r.left + r.width / 2, 124, window.innerWidth - 124), y: r.top - 6, p });
  };
  // one tab stop per strip, arrows move between weeks
  const stop = Math.max(0, points.findIndex((p) => p.week === selected || (!selected && p.when === 'now')));
  const move = (e: KeyboardEvent<HTMLElement>, i: number) => {
    const to = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : -1;
    const el = e.currentTarget.parentElement?.children[to] as HTMLElement | undefined;
    if (!el || to < 0) return;
    e.preventDefault();
    el.focus();
  };

  return (
    <div role="group" aria-label={label} className="grid gap-x-1" style={columns(points.length)}>
      {points.map((p, i) => {
        const Cell = onSelect ? 'button' : 'div';
        return (
          <Cell
            key={p.week}
            {...(onSelect ? { type: 'button' as const, onClick: () => onSelect(p.week), 'aria-pressed': p.week === selected, disabled: p.when === 'future' } : { role: 'img' })}
            tabIndex={i === stop ? 0 : -1}
            aria-label={`${weekLabel(p.week)}: ${p.words}${p.note ? `. ${p.note}` : ''}`}
            onKeyDown={(e: KeyboardEvent<HTMLElement>) => move(e, i)}
            onPointerEnter={(e: React.PointerEvent<HTMLElement>) => show(e.currentTarget, p)}
            onPointerLeave={() => setTip(null)}
            onFocus={(e: React.FocusEvent<HTMLElement>) => show(e.currentTarget, p)}
            onBlur={() => setTip(null)}
            className={cn('group block w-full outline-none', onSelect && p.when !== 'future' && 'cursor-pointer')}
          >
            <span
              className={cn(
                'relative block w-full max-w-6 mx-auto rounded overflow-hidden transition group-focus-visible:ring-2 group-focus-visible:ring-fg',
                tall ? 'h-16' : 'h-9',
                p.when === 'future' ? 'bg-surface-2' : 'bg-surface-3 group-hover:brightness-125',
                p.week === selected && 'ring-2 ring-fg ring-offset-2 ring-offset-surface',
              )}
            >
              {p.level != null && (
                <span
                  className={cn('absolute inset-x-0 bottom-0 rounded-sm transition-[height] duration-500', p.when === 'now' ? 'bg-fg' : 'bg-muted')}
                  style={{ height: `max(2px, ${p.level * 100}%)` }}
                />
              )}
            </span>
          </Cell>
        );
      })}
      {tip &&
        createPortal(
          <div
            className="fixed z-[70] pointer-events-none -translate-x-1/2 -translate-y-full w-max max-w-60 px-3 py-2 rounded-xl bg-surface border border-line text-xs shadow-lg"
            style={{ left: tip.x, top: tip.y }}
          >
            <div className="font-semibold">{tip.p.words}</div>
            <div className="text-muted">{weekLabel(tip.p.week)}</div>
            {tip.p.note && <div className="mt-1 line-clamp-3">{tip.p.note}</div>}
          </div>,
          document.body,
        )}
    </div>
  );
}
