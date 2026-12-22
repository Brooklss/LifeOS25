import type { Reading } from '../lib/goals';
import { cn } from '../lib/utils';
import { ProgressBar } from './ui';

/** Past this many, single pieces are too small to see and a plain bar says it better. */
const MAX_PIECES = 20;

function Pieces({ done, total, fill }: { done: number; total: number; fill: string }) {
  if (total > MAX_PIECES) return <ProgressBar value={done / total} color={fill} />;
  return (
    <div className="flex gap-[3px]">
      {Array.from({ length: Math.max(1, total) }, (_, i) => (
        <span key={i} className="flex-1 h-2 rounded-full transition-colors duration-500" style={{ background: i < done ? fill : 'var(--surface-3)' }} />
      ))}
    </div>
  );
}

/** One picture per way of measuring. The words sit beside it, so it is hidden from screen readers. */
export function GoalMeter({ reading: r, finished, className }: { reading: Reading; finished?: boolean; className?: string }) {
  const fill = finished ? 'var(--win)' : 'var(--accent)';
  if (r.targets && r.targets.length > 1)
    return (
      <div className={cn('space-y-2.5', className)}>
        {r.targets.map((t) => (
          <div key={t.id} className="grid grid-cols-[1fr_auto] sm:grid-cols-[minmax(0,12rem)_1fr_8rem] items-center gap-x-4 gap-y-1.5 text-sm">
            <span className="text-muted truncate">{t.title || 'Number'}</span>
            <span className="tabular-nums text-muted text-right sm:order-last">{t.words}</span>
            <span className="col-span-2 sm:col-span-1" aria-hidden>
              <ProgressBar value={t.pct} color={fill} />
            </span>
          </div>
        ))}
      </div>
    );
  return (
    <div className={className} aria-hidden>
      {r.method === 'number' && <ProgressBar value={r.pct ?? 0} color={fill} />}
      {(r.method === 'steps' || r.method === 'rhythm') && <Pieces done={r.done ?? 0} total={r.total ?? 0} fill={fill} />}
      {r.method === 'feeling' && (
        <div className="flex gap-1.5">
          {[1, 2, 3, 4, 5].map((n) => (
            <span key={n} className="w-3 h-3 rounded-full transition-colors duration-500" style={{ background: n <= (r.rating ?? 0) ? fill : 'var(--surface-3)' }} />
          ))}
        </div>
      )}
    </div>
  );
}
