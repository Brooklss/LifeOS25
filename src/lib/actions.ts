// Domain actions that combine data writes with XP, sounds and celebrations.
import { db } from './db';
import { upsert, patch, remove, restore } from './store';
import { award } from './xp';
import { sfx } from './audio';
import { confetti } from './confetti';
import { toast } from './bus';
import { getSettings } from './settings';
import { nextOccurrence } from './nlp';
import { todayStr, vibrate } from './utils';
import type { CollectionName, Habit, HabitLog, Task, Types } from './types';

export async function completeTask(t: Task, origin?: { x: number; y: number }) {
  vibrate();
  if (t.status === 'done') {
    await patch('tasks', t.id, { status: 'todo', completedAt: undefined });
    await award(-taskXp(t), `Uncompleted: ${t.title}`, 'discipline');
    return;
  }
  sfx.pop();
  if ((t.frog || t.priority === 1) && !getSettings().minimalMode) confetti(0.6, origin);
  if (t.recurrence && t.due) {
    // roll recurring task forward and count the completion
    await patch('tasks', t.id, {
      due: nextOccurrence(t.recurrence, t.due < todayStr() ? todayStr() : t.due),
      completions: (t.completions ?? 0) + 1,
      completedAt: Date.now(),
      status: 'todo',
    });
    toast('Recurring task done', 'Next one scheduled', 'success');
  } else {
    await patch('tasks', t.id, { status: 'done', completedAt: Date.now() });
  }
  await award(taskXp(t), t.title, 'discipline');
  // finishing every subtask nudges the parent
  if (t.parentId) {
    const siblings = (await db.table('tasks').where('status').notEqual('done').toArray()).filter(
      (x: Task) => x.parentId === t.parentId && !x.deleted && x.id !== t.id,
    );
    if (!siblings.length) toast('All subtasks complete', 'Ready to close the parent task?', 'success');
  }
}

export const taskXp = (t: Task) => 10 + (t.priority === 1 ? 10 : t.priority === 2 ? 5 : 0) + (t.frog ? 15 : 0);

export async function setHabitValue(h: Habit, date: string, value: number) {
  const id = `${h.id}_${date}`;
  const prev = ((await db.table('habitLogs').get(id)) as HabitLog | undefined)?.deleted ? 0 : (((await db.table('habitLogs').get(id)) as HabitLog | undefined)?.value ?? 0);
  const tgt = Math.max(1, h.target ?? 1);
  value = Math.max(0, value);
  if (value === 0) await remove('habitLogs', id);
  else await upsert('habitLogs', { id, habitId: h.id, date, value });
  const wasDone = prev >= tgt;
  const isDone = value >= tgt;
  if (h.kind === 'quit') return;
  if (!wasDone && isDone) {
    vibrate(20);
    sfx.success();
    await award(5, `Habit: ${h.name}`, h.stat ?? 'discipline');
  } else if (wasDone && !isDone) {
    await award(-5, `Undo habit: ${h.name}`, h.stat ?? 'discipline');
  } else if (isDone === false && value > prev) sfx.pop();
}

export async function toggleHabit(h: Habit, date = todayStr()) {
  const log = (await db.table('habitLogs').get(`${h.id}_${date}`)) as HabitLog | undefined;
  const cur = log && !log.deleted ? log.value : 0;
  const tgt = Math.max(1, h.target ?? 1);
  return setHabitValue(h, date, cur >= tgt ? 0 : tgt);
}

/** Delete with a 5-second undo toast. */
export async function removeWithUndo<C extends CollectionName>(c: C, item: Types[C], label: string) {
  await remove(c, item.id);
  toast(`Deleted ${label}`, undefined, 'default', { label: 'Undo', run: () => void restore(c, item.id) });
}
