import { all, upsert } from './store';
import { getSettings } from './settings';
import { minToTime, timeToMin, todayStr } from './utils';
import type { CalEvent, Task } from './types';

export const evDate = (e: CalEvent) => e.start.slice(0, 10);
export const evMin = (iso: string) => timeToMin(iso.slice(11, 16));

/** Motion-style auto scheduler: fills free time today with prioritized tasks. */
export async function autoSchedule(date = todayStr()) {
  const s = getSettings();
  const [tasks, events] = await Promise.all([all('tasks'), all('events')]);
  const dayEvents = events.filter((e) => evDate(e) === date);
  const scheduledTaskIds = new Set(dayEvents.map((e) => e.taskId).filter(Boolean));
  const busy = dayEvents.map((e) => [evMin(e.start), evMin(e.end)] as [number, number]).sort((a, b) => a[0] - b[0]);
  const candidates = tasks
    .filter((t) => t.status !== 'done' && !t.parentId && !scheduledTaskIds.has(t.id) && ((t.due && t.due <= date) || t.mit === date))
    .sort((a, b) => score(b, date) - score(a, date));

  let cursor = timeToMin(s.workStart);
  if (date === todayStr()) {
    const now = new Date();
    cursor = Math.max(cursor, Math.ceil((now.getHours() * 60 + now.getMinutes()) / 15) * 15);
  }
  const end = timeToMin(s.workEnd);
  let placed = 0;
  for (const t of candidates) {
    const dur = Math.max(15, t.estimate ?? 30);
    let start = cursor;
    for (let guard = 0; guard < 100; guard++) {
      const clash = busy.find(([a, b]) => start < b && start + dur > a);
      if (!clash) break;
      start = clash[1];
    }
    if (start + dur > end) continue;
    await upsert('events', {
      title: t.title,
      start: `${date}T${minToTime(start)}`,
      end: `${date}T${minToTime(start + dur)}`,
      taskId: t.id,
      source: 'auto',
      block: t.frog || t.priority === 1 ? 'strategic' : 'normal',
    });
    busy.push([start, start + dur]);
    busy.sort((a, b) => a[0] - b[0]);
    // 5-minute buffer between blocks
    cursor = start + dur + 5;
    placed++;
  }
  return placed;
}

function score(t: Task, date: string) {
  let n = (5 - t.priority) * 10;
  if (t.mit === date) n += 50;
  if (t.frog) n += 60;
  if (t.due && t.due < date) n += 15;
  if (t.dueTime) n += 5;
  return n;
}
