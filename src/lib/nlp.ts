import { addDays, addMonths, addWeeks, getDay, nextDay, setMonth, setDate, type Day } from 'date-fns';
import { dstr, minToTime, pd } from './utils';
import type { Priority } from './types';

export interface Parsed {
  title: string;
  due?: string;
  dueTime?: string;
  tags: string[];
  context?: string;
  priority: Priority;
  recurrence?: string;
  estimate?: number;
  frog?: boolean;
}

const DAYS = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const dayIdx = (w: string) => DAYS.indexOf(w.slice(0, 3).toLowerCase());

/**
 * Natural-language task parser.
 * "Call mom tomorrow 5pm #family @phone !1 30m every week"
 */
export function parseTask(input: string, now = new Date()): Parsed {
  let s = ` ${input} `;
  const out: Parsed = { title: '', tags: [], priority: 4 };
  const take = (re: RegExp, fn: (m: RegExpMatchArray) => void) => {
    const m = s.match(re);
    if (m) {
      fn(m);
      s = s.replace(m[0], ' ');
    }
  };

  // tags, context, priority
  for (const m of s.matchAll(/\s#([\w-]+)/g)) out.tags.push(m[1].toLowerCase());
  s = s.replace(/\s#[\w-]+/g, ' ');
  take(/\s@([\w-]+)/, (m) => (out.context = m[1].toLowerCase()));
  take(/\s(?:!|p)([1-4])(?=\s)/i, (m) => (out.priority = Number(m[1]) as Priority));
  take(/\s(?:🐸|frog)(?=\s)/i, () => (out.frog = true));

  // duration
  take(/\s(?:for\s)?(\d+(?:\.\d+)?)\s?(h|hr|hrs|hours?|m|min|mins|minutes?)(?=\s)/i, (m) => {
    const n = parseFloat(m[1]);
    out.estimate = Math.round(/^h/i.test(m[2]) ? n * 60 : n);
  });

  // recurrence
  take(/\s(?:every\s?day|daily)(?=\s)/i, () => (out.recurrence = 'daily'));
  take(/\severy\s?weekday(?:s)?(?=\s)/i, () => (out.recurrence = 'weekdays'));
  take(/\s(?:every\s?week|weekly)(?=\s)/i, () => (out.recurrence = `weekly:${getDay(now)}`));
  take(/\s(?:every\s?month|monthly)(?=\s)/i, () => (out.recurrence = 'monthly'));
  take(/\severy\s(\d+)\sdays?(?=\s)/i, (m) => (out.recurrence = `every:${m[1]}`));
  take(/\severy\s((?:(?:sun|mon|tue|wed|thu|fri|sat)\w*(?:,?\s?(?:and\s)?)?)+)(?=\s)/i, (m) => {
    const ds = m[1].split(/[,\s]+/).map(dayIdx).filter((d) => d >= 0);
    if (ds.length) out.recurrence = `weekly:${ds.join(',')}`;
  });

  // time
  take(/\s(?:at\s)?(\d{1,2})(?::(\d{2}))?\s?(am|pm)(?=\s)/i, (m) => {
    let h = Number(m[1]) % 12;
    if (m[3].toLowerCase() === 'pm') h += 12;
    out.dueTime = minToTime(h * 60 + Number(m[2] ?? 0));
  });
  if (!out.dueTime) take(/\s(?:at\s)?([01]?\d|2[0-3]):([0-5]\d)(?=\s)/, (m) => (out.dueTime = minToTime(Number(m[1]) * 60 + Number(m[2]))));
  take(/\s(?:tonight)(?=\s)/i, () => {
    out.due = dstr(now);
    out.dueTime ??= '20:00';
  });
  take(/\s(?:noon)(?=\s)/i, () => (out.dueTime = '12:00'));

  // dates
  take(/\s(?:today|tod)(?=\s)/i, () => (out.due = dstr(now)));
  take(/\s(?:tomorrow|tmr|tmrw)(?=\s)/i, () => (out.due = dstr(addDays(now, 1))));
  take(/\sin\s(\d+)\s(days?|weeks?|months?)(?=\s)/i, (m) => {
    const n = Number(m[1]);
    const u = m[2].toLowerCase();
    out.due = dstr(u.startsWith('day') ? addDays(now, n) : u.startsWith('week') ? addWeeks(now, n) : addMonths(now, n));
  });
  take(/\snext\sweek(?=\s)/i, () => (out.due = dstr(nextDay(now, 1))));
  take(/\snext\smonth(?=\s)/i, () => (out.due = dstr(addMonths(now, 1))));
  take(/\s(?:on\s|next\s)?(sun|mon|tue|wed|thu|fri|sat)[a-z]*(?=\s)/i, (m) => {
    const d = dayIdx(m[1]);
    out.due = dstr(getDay(now) === d ? addDays(now, 7) : nextDay(now, d as Day));
  });
  take(/\s(?:on\s)?(jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec)[a-z]*\s(\d{1,2})(?:st|nd|rd|th)?(?=\s)/i, (m) => {
    let d = setDate(setMonth(now, MONTHS.indexOf(m[1].toLowerCase())), Number(m[2]));
    if (dstr(d) < dstr(now)) d = addMonths(d, 12);
    out.due = dstr(d);
  });
  take(/\s(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?=\s)/, (m) => {
    const y = m[3] ? (m[3].length === 2 ? 2000 + Number(m[3]) : Number(m[3])) : now.getFullYear();
    out.due = `${y}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
    if (!m[3] && out.due < dstr(now)) out.due = `${y + 1}-${m[1].padStart(2, '0')}-${m[2].padStart(2, '0')}`;
  });
  take(/\s(\d{4}-\d{2}-\d{2})(?=\s)/, (m) => (out.due = m[1]));

  if (out.recurrence && !out.due) out.due = dstr(now);
  if (out.dueTime && !out.due) out.due = dstr(now);
  out.title = s.replace(/\s+/g, ' ').trim();
  return out;
}

/** Next due date for a recurring task after `from`. */
export function nextOccurrence(rec: string, from: string): string {
  const d = pd(from);
  if (rec === 'daily') return dstr(addDays(d, 1));
  if (rec === 'monthly') return dstr(addMonths(d, 1));
  if (rec === 'weekdays') {
    let n = addDays(d, 1);
    while ([0, 6].includes(getDay(n))) n = addDays(n, 1);
    return dstr(n);
  }
  if (rec.startsWith('every:')) return dstr(addDays(d, Number(rec.split(':')[1]) || 1));
  if (rec.startsWith('weekly:')) {
    const days = rec.split(':')[1].split(',').map(Number);
    let n = addDays(d, 1);
    for (let i = 0; i < 8; i++) {
      if (days.includes(getDay(n))) return dstr(n);
      n = addDays(n, 1);
    }
  }
  return dstr(addDays(d, 1));
}

export function describeRecurrence(rec?: string) {
  if (!rec) return '';
  if (rec === 'daily') return 'Every day';
  if (rec === 'weekdays') return 'Weekdays';
  if (rec === 'monthly') return 'Monthly';
  if (rec.startsWith('every:')) return `Every ${rec.split(':')[1]} days`;
  if (rec.startsWith('weekly:')) {
    const days = rec.split(':')[1].split(',').map((n) => ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'][Number(n)]);
    return `Every ${days.join(', ')}`;
  }
  return rec;
}
