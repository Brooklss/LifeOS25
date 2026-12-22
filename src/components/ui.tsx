import {
  forwardRef,
  useEffect,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type InputHTMLAttributes,
  type ReactNode,
  type SelectHTMLAttributes,
  type TextareaHTMLAttributes,
} from 'react';
import { createPortal } from 'react-dom';
import { AnimatePresence, motion, animate } from 'framer-motion';
import { X, Check } from 'lucide-react';
import { addDays, format, getDay } from 'date-fns';
import { cn, dstr } from '../lib/utils';

export function Card({ className, children, hover, onClick, style }: { className?: string; children: ReactNode; hover?: boolean; onClick?: () => void; style?: React.CSSProperties }) {
  return (
    <div onClick={onClick} style={style} className={cn('card p-4 sm:p-5', hover && 'card-hover cursor-pointer', className)}>
      {children}
    </div>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & {
  variant?: 'primary' | 'secondary' | 'ghost' | 'danger' | 'soft';
  size?: 'sm' | 'md' | 'lg';
  icon?: ReactNode;
};
export const Button = forwardRef<HTMLButtonElement, BtnProps>(function Button({ variant = 'secondary', size = 'md', icon, className, children, ...p }, ref) {
  return (
    <button
      ref={ref}
      {...p}
      className={cn(
        'inline-flex items-center justify-center gap-2 font-medium rounded-xl transition active:scale-[0.97] disabled:opacity-40 disabled:pointer-events-none select-none whitespace-nowrap',
        size === 'sm' && 'text-xs px-2.5 py-1.5',
        size === 'md' && 'text-sm px-3.5 py-2',
        size === 'lg' && 'text-base px-5 py-3',
        variant === 'primary' && 'grad-bg hover:opacity-90',
        variant === 'secondary' && 'bg-surface-2 border border-line hover:bg-surface-3 text-fg',
        variant === 'ghost' && 'hover:bg-surface-2 text-muted hover:text-fg',
        variant === 'danger' && 'text-danger hover:bg-danger/10 border border-danger/30',
        variant === 'soft' && 'bg-surface-3 text-fg hover:bg-line',
        className,
      )}
    >
      {icon}
      {children}
    </button>
  );
});

export function IconBtn({ className, children, title, ...p }: ButtonHTMLAttributes<HTMLButtonElement>) {
  return (
    <button
      title={title}
      aria-label={title}
      {...p}
      className={cn('inline-flex items-center justify-center w-9 h-9 rounded-xl text-muted hover:text-fg hover:bg-surface-2 transition active:scale-95', className)}
    >
      {children}
    </button>
  );
}

export const Input = forwardRef<HTMLInputElement, InputHTMLAttributes<HTMLInputElement>>(function Input({ className, ...p }, ref) {
  return <input ref={ref} {...p} className={cn('input', className)} />;
});
export const Textarea = forwardRef<HTMLTextAreaElement, TextareaHTMLAttributes<HTMLTextAreaElement>>(function Textarea({ className, ...p }, ref) {
  return <textarea ref={ref} {...p} className={cn('input resize-y min-h-[80px] leading-relaxed', className)} />;
});
export function Select({ className, children, ...p }: SelectHTMLAttributes<HTMLSelectElement>) {
  return (
    <select {...p} className={cn('input cursor-pointer', className)}>
      {children}
    </select>
  );
}

export function Field({ label, hint, children, className }: { label: string; hint?: string; children: ReactNode; className?: string }) {
  return (
    <label className={cn('block space-y-1.5', className)}>
      <span className="block text-sm font-medium text-muted">{label}</span>
      {children}
      {hint && <span className="block text-xs text-faint">{hint}</span>}
    </label>
  );
}

export function Modal({ open, onClose, title, children, size = 'md', footer }: { open: boolean; onClose: () => void; title?: ReactNode; children: ReactNode; size?: 'sm' | 'md' | 'lg' | 'xl' | 'full'; footer?: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const k = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [open, onClose]);
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center sm:p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={onClose} />
          <motion.div
            initial={{ y: 40, opacity: 0, scale: 0.97 }}
            animate={{ y: 0, opacity: 1, scale: 1 }}
            exit={{ y: 40, opacity: 0, scale: 0.97 }}
            transition={{ type: 'spring', damping: 28, stiffness: 340 }}
            className={cn(
              'relative w-full card !bg-surface max-h-[92vh] flex flex-col rounded-b-none sm:rounded-b-[20px]',
              size === 'sm' && 'sm:max-w-sm',
              size === 'md' && 'sm:max-w-lg',
              size === 'lg' && 'sm:max-w-2xl',
              size === 'xl' && 'sm:max-w-4xl',
              size === 'full' && 'sm:max-w-6xl h-[92vh]',
            )}
          >
            {title !== undefined && (
              <div className="flex items-center justify-between px-5 pt-4 pb-2">
                <h3 className="text-lg font-semibold">{title}</h3>
                <IconBtn onClick={onClose} title="Close">
                  <X size={18} />
                </IconBtn>
              </div>
            )}
            <div className="px-5 pb-5 pt-1 overflow-y-auto flex-1">{children}</div>
            {footer && <div className="px-5 py-3 border-t border-line flex justify-end gap-2 safe-footer">{footer}</div>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
}

export function Tabs<T extends string>({ tabs, value, onChange, className, size = 'md' }: { tabs: { key: T; label: ReactNode; icon?: ReactNode }[]; value: T; onChange: (k: T) => void; className?: string; size?: 'sm' | 'md' }) {
  const id = useRef(Math.random().toString(36).slice(2)).current;
  return (
    <div className={cn('inline-flex p-1 rounded-2xl bg-surface-2 border border-line overflow-x-auto no-scrollbar max-w-full', className)}>
      {tabs.map((t) => (
        <button
          key={t.key}
          onClick={() => onChange(t.key)}
          className={cn('relative flex items-center gap-1.5 rounded-xl font-medium transition whitespace-nowrap', size === 'sm' ? 'px-2.5 py-1 text-xs' : 'px-3.5 py-1.5 text-sm', value === t.key ? 'text-on-accent' : 'text-muted hover:text-fg')}
        >
          {value === t.key && <motion.span layoutId={`tab-${id}`} className="absolute inset-0 rounded-xl grad-bg" transition={{ type: 'spring', damping: 30, stiffness: 400 }} />}
          <span className="relative flex items-center gap-1.5">
            {t.icon}
            {t.label}
          </span>
        </button>
      ))}
    </div>
  );
}

export function Chip({ children, color, active, onClick, className }: { children: ReactNode; color?: string; active?: boolean; onClick?: () => void; className?: string }) {
  return (
    <span
      onClick={onClick}
      style={color ? { background: `color-mix(in srgb, ${color} ${active === false ? 8 : 18}%, transparent)`, color, borderColor: `color-mix(in srgb, ${color} 35%, transparent)` } : undefined}
      className={cn(
        'inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-xs font-medium border',
        !color && (active ? 'bg-fg text-bg border-fg' : 'bg-surface-2 text-muted border-line'),
        onClick && 'cursor-pointer select-none hover:brightness-110',
        className,
      )}
    >
      {children}
    </span>
  );
}

export function ProgressRing({ value, size = 64, stroke = 7, color, children, track = true }: { value: number; size?: number; stroke?: number; color?: string; children?: ReactNode; track?: boolean }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const v = Math.max(0, Math.min(1, value || 0));
  const gid = useRef('g' + Math.random().toString(36).slice(2)).current;
  return (
    <div className="relative inline-flex items-center justify-center shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <defs>
          <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stopColor={v >= 1 ? 'var(--win)' : color ?? 'var(--accent)'} />
            <stop offset="1" stopColor={v >= 1 ? 'var(--win)' : color ?? 'var(--accent-2)'} />
          </linearGradient>
        </defs>
        {track && <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-3)" strokeWidth={stroke} />}
        <motion.circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${gid})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          initial={{ strokeDashoffset: c }}
          animate={{ strokeDashoffset: c * (1 - v) }}
          transition={{ duration: 1, ease: [0.22, 1, 0.36, 1] }}
        />
      </svg>
      <div className="absolute inset-0 flex items-center justify-center text-center">{children}</div>
    </div>
  );
}

export function ProgressBar({ value, color, height = 8, className, glow }: { value: number; color?: string; height?: number; className?: string; glow?: boolean }) {
  const v = Math.max(0, Math.min(1, value || 0));
  return (
    <div className={cn('w-full rounded-full bg-surface-3 overflow-hidden', className)} style={{ height }}>
      <motion.div
        className={cn('h-full rounded-full', !color && 'grad-bg', glow && 'shimmer')}
        style={color ? { background: color } : undefined}
        initial={{ width: 0 }}
        animate={{ width: `${v * 100}%` }}
        transition={{ duration: 0.8, ease: [0.22, 1, 0.36, 1] }}
      />
    </div>
  );
}

export function Empty({ icon, title, body, action }: { icon: ReactNode; title: string; body?: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center justify-center text-center py-10 px-4">
      <div className="text-4xl mb-3 opacity-80">{icon}</div>
      <div className="font-semibold">{title}</div>
      {body && <div className="text-sm text-muted mt-1 max-w-sm">{body}</div>}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}

export function PageHeader({ title, subtitle, icon, actions }: { title: ReactNode; subtitle?: ReactNode; icon?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3 mb-5">
      <div className="flex items-center gap-3 min-w-0">
        {icon && <div className="w-10 h-10 rounded-xl bg-surface-2 border border-line flex items-center justify-center text-fg shrink-0">{icon}</div>}
        <div className="min-w-0">
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight">{title}</h1>
          {subtitle && <p className="text-sm text-muted mt-0.5">{subtitle}</p>}
        </div>
      </div>
      {actions && <div className="flex flex-wrap items-center gap-2">{actions}</div>}
    </div>
  );
}

export function Stat({ label, value, sub, icon, color, className }: { label: string; value: ReactNode; sub?: ReactNode; icon?: ReactNode; color?: string; className?: string }) {
  return (
    <Card className={cn('!p-4', className)}>
      <div className="flex items-center justify-between">
        <span className="text-sm text-muted font-medium">{label}</span>
        {icon && (
          <span className="w-8 h-8 rounded-xl flex items-center justify-center" style={{ background: `color-mix(in srgb, ${color ?? 'var(--accent)'} 15%, transparent)`, color: color ?? 'var(--accent)' }}>
            {icon}
          </span>
        )}
      </div>
      <div className="text-2xl font-bold mt-1.5 tabular-nums">{value}</div>
      {sub && <div className="text-xs text-muted mt-0.5">{sub}</div>}
    </Card>
  );
}

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button type="button" onClick={() => onChange(!checked)} className="flex items-center gap-3" aria-pressed={checked}>
      <span className={cn('relative w-11 h-6 rounded-full transition', checked ? 'grad-bg' : 'bg-surface-3')}>
        <motion.span layout className={cn('absolute top-0.5 w-5 h-5 rounded-full shadow', checked ? 'bg-on-accent' : 'bg-white')} style={{ left: checked ? 22 : 2 }} transition={{ type: 'spring', stiffness: 500, damping: 30 }} />
      </span>
      {label && <span className="text-sm">{label}</span>}
    </button>
  );
}

export function CheckCircle({ checked, onClick, color, size = 26, partial, label }: { checked: boolean; onClick?: (e: React.MouseEvent) => void; color?: string; size?: number; partial?: number; label?: string }) {
  const c = color ?? 'var(--accent)';
  return (
    <motion.button
      type="button"
      role="checkbox"
      aria-checked={checked}
      aria-label={label ?? 'Done'}
      whileTap={{ scale: 0.8 }}
      onClick={(e) => {
        e.stopPropagation();
        onClick?.(e);
      }}
      className="relative shrink-0 rounded-full flex items-center justify-center transition"
      style={{ width: size, height: size, border: `2px solid ${checked ? c : 'var(--faint)'}`, background: checked ? c : 'transparent' }}
    >
      {!checked && partial ? (
        <svg width={size} height={size} className="absolute -rotate-90" style={{ inset: -2 }}>
          <circle cx={size / 2} cy={size / 2} r={size / 2 - 1} fill="none" stroke={c} strokeWidth={2} strokeDasharray={Math.PI * (size - 2)} strokeDashoffset={Math.PI * (size - 2) * (1 - partial)} />
        </svg>
      ) : null}
      <AnimatePresence>
        {checked && (
          <motion.span initial={{ scale: 0, rotate: -45 }} animate={{ scale: 1, rotate: 0 }} exit={{ scale: 0 }} transition={{ type: 'spring', stiffness: 600, damping: 20 }}>
            <Check size={size * 0.6} strokeWidth={3.5} className={color ? 'text-white' : 'text-on-accent'} />
          </motion.span>
        )}
      </AnimatePresence>
    </motion.button>
  );
}

export function AnimatedNumber({ value, decimals = 0 }: { value: number; decimals?: number }) {
  const [v, setV] = useState(value);
  const prev = useRef(value);
  useEffect(() => {
    const c = animate(prev.current, value, { duration: 0.8, ease: 'easeOut', onUpdate: (x) => setV(x) });
    prev.current = value;
    return () => c.stop();
  }, [value]);
  return <>{v.toLocaleString(undefined, { maximumFractionDigits: decimals, minimumFractionDigits: decimals })}</>;
}

/** GitHub-style contribution heatmap. values: date -> intensity (0..1). */
export function Heatmap({ values, weeks = 26, color, onClick, cell = 12, label }: { values: Record<string, number>; weeks?: number; color?: string; onClick?: (date: string) => void; cell?: number; label?: (date: string) => string }) {
  const today = new Date();
  const end = addDays(today, 6 - ((getDay(today) + 6) % 7)); // sunday end of this week (monday start)
  const start = addDays(end, -(weeks * 7) + 1);
  const cols: { date: Date; ds: string }[][] = [];
  for (let w = 0; w < weeks; w++) {
    const col = [];
    for (let d = 0; d < 7; d++) {
      const date = addDays(start, w * 7 + d);
      col.push({ date, ds: dstr(date) });
    }
    cols.push(col);
  }
  const c = color ?? 'var(--accent)';
  const todayS = dstr(today);
  return (
    <div className="overflow-x-auto no-scrollbar">
      <div className="flex gap-[3px] w-max">
        {cols.map((col, i) => (
          <div key={i} className="flex flex-col gap-[3px]">
            {col.map(({ date, ds }) => {
              const v = values[ds] ?? 0;
              const future = ds > todayS;
              return (
                <div
                  key={ds}
                  title={`${format(date, 'EEE, MMM d')}${label ? `, ${label(ds)}` : v ? `, ${Math.round(v * 100)}%` : ''}`}
                  onClick={() => !future && onClick?.(ds)}
                  className={cn('rounded-[3px] transition hover:scale-125', onClick && !future && 'cursor-pointer', ds === todayS && 'ring-1 ring-fg/50')}
                  style={{
                    width: cell,
                    height: cell,
                    background: future ? 'transparent' : v > 0 ? `color-mix(in srgb, ${c} ${Math.round(25 + v * 75)}%, transparent)` : 'var(--surface-3)',
                  }}
                />
              );
            })}
          </div>
        ))}
      </div>
    </div>
  );
}

export function Section({ title, action, children, className }: { title: ReactNode; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={cn('space-y-3', className)}>
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-sm font-semibold text-muted">{title}</h2>
        {action}
      </div>
      {children}
    </section>
  );
}

export function ColorPicker({ colors, value, onChange }: { colors: string[]; value: string; onChange: (c: string) => void }) {
  return (
    <div className="flex flex-wrap gap-2">
      {colors.map((c) => (
        <button
          key={c}
          type="button"
          onClick={() => onChange(c)}
          className={cn('w-7 h-7 rounded-full transition hover:scale-110', value === c && 'ring-2 ring-offset-2 ring-offset-surface')}
          style={{ background: c, ['--tw-ring-color' as string]: c }}
          aria-label={c}
        />
      ))}
    </div>
  );
}

export function EmojiPicker({ emojis, value, onChange }: { emojis: string[]; value: string; onChange: (e: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {emojis.map((e) => (
        <button key={e} type="button" onClick={() => onChange(e)} className={cn('w-9 h-9 rounded-xl text-lg hover:bg-surface-3 transition', value === e && 'bg-accent/20 ring-1 ring-accent')}>
          {e}
        </button>
      ))}
    </div>
  );
}

export function Stars({ value, onChange, size = 18 }: { value: number; onChange?: (n: number) => void; size?: number }) {
  return (
    <div className="flex gap-0.5">
      {[1, 2, 3, 4, 5].map((n) => (
        <button key={n} type="button" onClick={() => onChange?.(n === value ? 0 : n)} style={{ fontSize: size }} className={cn('transition', n <= value ? 'opacity-100' : 'opacity-25 grayscale', onChange && 'hover:scale-110')}>
          ⭐
        </button>
      ))}
    </div>
  );
}

export function Kbd({ children }: { children: ReactNode }) {
  return <kbd className="px-1.5 py-0.5 rounded-md bg-surface-3 border border-line text-[10px] font-mono text-muted">{children}</kbd>;
}
