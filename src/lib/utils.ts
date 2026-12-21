import { clsx, type ClassValue } from 'clsx';
import { format, parseISO, startOfWeek, getISOWeek, getISOWeekYear } from 'date-fns';

export const cn = (...a: ClassValue[]) => clsx(a);
export const uid = () =>
  typeof crypto !== 'undefined' && 'randomUUID' in crypto
    ? crypto.randomUUID()
    : Math.random().toString(36).slice(2) + Date.now().toString(36);

export const dstr = (d: Date) => format(d, 'yyyy-MM-dd');
export const todayStr = () => dstr(new Date());
export const pd = (s: string) => parseISO(s);
export const weekKey = (d: Date) => `${getISOWeekYear(d)}-W${String(getISOWeek(d)).padStart(2, '0')}`;
export const monthKey = (d: Date) => format(d, 'yyyy-MM');
export const mondayOf = (d: Date) => startOfWeek(d, { weekStartsOn: 1 });

export const clamp = (n: number, a: number, b: number) => Math.min(b, Math.max(a, n));
export const sum = (a: number[]) => a.reduce((s, n) => s + n, 0);
export const avg = (a: number[]) => (a.length ? sum(a) / a.length : 0);
export const round = (n: number, p = 1) => Math.round(n * 10 ** p) / 10 ** p;

export function groupBy<T, K extends string | number>(arr: T[], key: (t: T) => K) {
  const m = {} as Record<K, T[]>;
  for (const it of arr) (m[key(it)] ??= []).push(it);
  return m;
}

export function fmtMin(m: number) {
  m = Math.round(m);
  if (m < 60) return `${m}m`;
  const h = Math.floor(m / 60);
  const r = m % 60;
  return r ? `${h}h ${r}m` : `${h}h`;
}

export function fmtClock(ms: number) {
  const s = Math.max(0, Math.round(ms / 1000));
  const m = Math.floor(s / 60);
  const r = s % 60;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function money(n: number, currency = 'USD', compact = false) {
  try {
    return new Intl.NumberFormat(undefined, {
      style: 'currency',
      currency,
      maximumFractionDigits: compact || Math.abs(n) >= 1000 ? 0 : 2,
      notation: compact && Math.abs(n) >= 10000 ? 'compact' : 'standard',
    }).format(n);
  } catch {
    return `${currency} ${n.toFixed(2)}`;
  }
}

export const timeToMin = (t: string) => {
  const [h, m] = t.split(':').map(Number);
  return h * 60 + (m || 0);
};
export const minToTime = (m: number) =>
  `${String(Math.floor(m / 60) % 24).padStart(2, '0')}:${String(Math.round(m % 60)).padStart(2, '0')}`;

export function greeting(d = new Date()) {
  const h = d.getHours();
  if (h < 5) return 'Burning the midnight oil';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  if (h < 22) return 'Good evening';
  return 'Good night';
}

export function download(filename: string, content: string, type = 'application/json') {
  const blob = new Blob([content], { type });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = filename;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

export function toCSV(rows: Record<string, unknown>[]) {
  if (!rows.length) return '';
  const cols = Array.from(new Set(rows.flatMap((r) => Object.keys(r))));
  const esc = (v: unknown) => {
    const s = v == null ? '' : typeof v === 'object' ? JSON.stringify(v) : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(','), ...rows.map((r) => cols.map((c) => esc(r[c])).join(','))].join('\n');
}

export const QUOTES: [string, string][] = [
  ['We are what we repeatedly do. Excellence, then, is not an act, but a habit.', 'Will Durant'],
  ['You do not rise to the level of your goals. You fall to the level of your systems.', 'James Clear'],
  ['The best way to predict the future is to create it.', 'Peter Drucker'],
  ['Discipline equals freedom.', 'Jocko Willink'],
  ['What gets measured gets managed.', 'Peter Drucker'],
  ['Small daily improvements over time lead to stunning results.', 'Robin Sharma'],
  ['Focus on being productive instead of busy.', 'Tim Ferriss'],
  ['Action is the foundational key to all success.', 'Pablo Picasso'],
  ['The secret of getting ahead is getting started.', 'Mark Twain'],
  ['Every action you take is a vote for the type of person you wish to become.', 'James Clear'],
  ['Clarity about what matters provides clarity about what does not.', 'Cal Newport'],
  ['Waste no more time arguing what a good man should be. Be one.', 'Marcus Aurelius'],
  ['It is not that we have a short time to live, but that we waste a lot of it.', 'Seneca'],
  ['Energy, not time, is the fundamental currency of high performance.', 'Jim Loehr'],
  ['Feeling good is the engine of productivity, not the reward for it.', 'Ali Abdaal'],
  ['A year is too long a window to plan. Twelve weeks creates urgency.', 'Brian Moran'],
  ['Done is better than perfect.', 'Sheryl Sandberg'],
  ['Eat a live frog first thing in the morning and nothing worse will happen to you all day.', 'Mark Twain'],
  ['The man who moves a mountain begins by carrying away small stones.', 'Confucius'],
  ['You have power over your mind — not outside events. Realize this, and you will find strength.', 'Marcus Aurelius'],
];

export const dailyQuote = () => {
  const d = new Date();
  const idx = (d.getFullYear() * 400 + d.getMonth() * 31 + d.getDate()) % QUOTES.length;
  return QUOTES[idx];
};

export const vibrate = (ms = 12) => {
  try {
    navigator.vibrate?.(ms);
  } catch {
    /* not supported */
  }
};
