import { db } from './db';
import { emit } from './bus';
import { upsert } from './store';
import { currentStreak, logMap } from './habits';
import { levelInfo } from './xp';
import type { Habit, HabitLog } from './types';

export interface AchievementDef {
  key: string;
  title: string;
  description: string;
  icon: string;
  tier: 'bronze' | 'silver' | 'gold' | 'legendary';
}

interface Snapshot {
  tasksDone: number;
  focusMin: number;
  focusSessions: number;
  journal: number;
  moods: number;
  bestHabitStreak: number;
  habitsCreated: number;
  booksDone: number;
  cardsReviewed: number;
  workouts: number;
  reviews: number;
  cyclesDone: number;
  level: number;
  transactions: number;
  notes: number;
  goals: number;
  lifeWheels: number;
}

type Def = AchievementDef & { test: (s: Snapshot) => boolean };

export const ACHIEVEMENTS: Def[] = [
  { key: 'first-task', title: 'First Blood', description: 'Complete your first task', icon: '✅', tier: 'bronze', test: (s) => s.tasksDone >= 1 },
  { key: 'tasks-25', title: 'Getting Things Done', description: 'Complete 25 tasks', icon: '📋', tier: 'bronze', test: (s) => s.tasksDone >= 25 },
  { key: 'tasks-100', title: 'Centurion', description: 'Complete 100 tasks', icon: '💯', tier: 'silver', test: (s) => s.tasksDone >= 100 },
  { key: 'tasks-500', title: 'Machine', description: 'Complete 500 tasks', icon: '🤖', tier: 'gold', test: (s) => s.tasksDone >= 500 },
  { key: 'tasks-1000', title: 'Unstoppable', description: 'Complete 1,000 tasks', icon: '🌋', tier: 'legendary', test: (s) => s.tasksDone >= 1000 },
  { key: 'first-focus', title: 'In the Zone', description: 'Finish a focus session', icon: '🎯', tier: 'bronze', test: (s) => s.focusSessions >= 1 },
  { key: 'focus-10h', title: 'Deep Diver', description: '10 hours of focus', icon: '🤿', tier: 'silver', test: (s) => s.focusMin >= 600 },
  { key: 'focus-100h', title: 'Flow Master', description: '100 hours of focus', icon: '🌊', tier: 'gold', test: (s) => s.focusMin >= 6000 },
  { key: 'focus-1000h', title: 'Ten Thousand Hours Club', description: '1,000 hours of focus', icon: '🏔️', tier: 'legendary', test: (s) => s.focusMin >= 60000 },
  { key: 'first-habit', title: 'Habit Architect', description: 'Create your first habit', icon: '🧱', tier: 'bronze', test: (s) => s.habitsCreated >= 1 },
  { key: 'streak-7', title: 'On Fire', description: '7-day habit streak', icon: '🔥', tier: 'bronze', test: (s) => s.bestHabitStreak >= 7 },
  { key: 'streak-30', title: 'Iron Will', description: '30-day habit streak', icon: '⛓️', tier: 'silver', test: (s) => s.bestHabitStreak >= 30 },
  { key: 'streak-100', title: 'Identity Shift', description: '100-day habit streak', icon: '🦋', tier: 'gold', test: (s) => s.bestHabitStreak >= 100 },
  { key: 'streak-365', title: 'Year of Becoming', description: '365-day habit streak', icon: '👑', tier: 'legendary', test: (s) => s.bestHabitStreak >= 365 },
  { key: 'first-journal', title: 'Dear Diary', description: 'Write your first journal entry', icon: '📔', tier: 'bronze', test: (s) => s.journal >= 1 },
  { key: 'journal-30', title: 'Reflective Mind', description: '30 journal entries', icon: '🪞', tier: 'silver', test: (s) => s.journal >= 30 },
  { key: 'journal-365', title: 'Chronicler', description: '365 journal entries', icon: '📜', tier: 'gold', test: (s) => s.journal >= 365 },
  { key: 'mood-7', title: 'Self-Aware', description: 'Log your mood 7 times', icon: '🌈', tier: 'bronze', test: (s) => s.moods >= 7 },
  { key: 'book-1', title: 'Bookworm', description: 'Finish a book', icon: '📖', tier: 'bronze', test: (s) => s.booksDone >= 1 },
  { key: 'book-12', title: 'Scholar', description: 'Finish 12 books', icon: '🎓', tier: 'gold', test: (s) => s.booksDone >= 12 },
  { key: 'cards-100', title: 'Memory Palace', description: 'Review 100 flashcards', icon: '🏛️', tier: 'silver', test: (s) => s.cardsReviewed >= 100 },
  { key: 'workout-1', title: 'First Rep', description: 'Log a workout', icon: '🏋️', tier: 'bronze', test: (s) => s.workouts >= 1 },
  { key: 'workout-50', title: 'Gym Rat', description: 'Log 50 workouts', icon: '🦾', tier: 'gold', test: (s) => s.workouts >= 50 },
  { key: 'review-1', title: 'Look Back', description: 'Complete a review', icon: '🔍', tier: 'bronze', test: (s) => s.reviews >= 1 },
  { key: 'review-12', title: 'Course Corrector', description: 'Complete 12 reviews', icon: '🧭', tier: 'silver', test: (s) => s.reviews >= 12 },
  { key: 'cycle-1', title: 'Week 13', description: 'Finish a 12 Week Year', icon: '🏁', tier: 'gold', test: (s) => s.cyclesDone >= 1 },
  { key: 'cycle-4', title: 'Four Years in One', description: 'Finish four 12 Week Years', icon: '🚀', tier: 'legendary', test: (s) => s.cyclesDone >= 4 },
  { key: 'goal-1', title: 'Visionary', description: 'Set your first goal', icon: '🔭', tier: 'bronze', test: (s) => s.goals >= 1 },
  { key: 'wheel-1', title: 'Balanced', description: 'Rate your Life Wheel', icon: '☸️', tier: 'bronze', test: (s) => s.lifeWheels >= 1 },
  { key: 'money-10', title: 'Money Mindful', description: 'Log 10 transactions', icon: '💸', tier: 'bronze', test: (s) => s.transactions >= 10 },
  { key: 'notes-10', title: 'Second Brain', description: 'Write 10 notes', icon: '🧠', tier: 'bronze', test: (s) => s.notes >= 10 },
  { key: 'level-5', title: 'Rising', description: 'Reach level 5', icon: '⭐', tier: 'bronze', test: (s) => s.level >= 5 },
  { key: 'level-10', title: 'Double Digits', description: 'Reach level 10', icon: '🌟', tier: 'silver', test: (s) => s.level >= 10 },
  { key: 'level-25', title: 'Elite', description: 'Reach level 25', icon: '💫', tier: 'gold', test: (s) => s.level >= 25 },
  { key: 'level-50', title: 'The Ultimate You', description: 'Reach level 50', icon: '🏆', tier: 'legendary', test: (s) => s.level >= 50 },
];

const live = async <T,>(name: string) => (await db.table(name).filter((r) => !r.deleted).toArray()) as T[];

let pending: number | undefined;
export function checkAchievements() {
  clearTimeout(pending);
  pending = window.setTimeout(run, 800);
}

async function run() {
  const unlocked = new Set((await live<{ key: string }>('achievements')).map((a) => a.key));
  if (unlocked.size === ACHIEVEMENTS.length) return;
  const [tasks, focus, journal, moods, habits, logs, books, workouts, reviews, cycles, xp, tx, notes, goals, wheels, cards] =
    await Promise.all([
      live<{ status: string; completions?: number }>('tasks'),
      live<{ minutes: number; completed: boolean }>('focusSessions'),
      live('journal'),
      live('moods'),
      live<Habit>('habits'),
      live<HabitLog>('habitLogs'),
      live<{ status: string }>('books'),
      live('workouts'),
      live('reviews'),
      live<{ status: string }>('cycles'),
      live<{ amount: number }>('xpEvents'),
      live('transactions'),
      live('notes'),
      live('goals'),
      live('lifeWheels'),
      live<{ reps: number }>('cards'),
    ]);
  const s: Snapshot = {
    tasksDone: tasks.reduce((n, t) => n + (t.status === 'done' ? 1 : 0) + (t.completions ?? 0), 0),
    focusMin: focus.filter((f) => f.completed).reduce((n, f) => n + f.minutes, 0),
    focusSessions: focus.filter((f) => f.completed).length,
    journal: journal.length,
    moods: moods.length,
    bestHabitStreak: Math.max(0, ...habits.filter((h) => h.kind === 'build').map((h) => currentStreak(h, logMap(h.id, logs)))),
    habitsCreated: habits.length,
    booksDone: books.filter((b) => b.status === 'done').length,
    cardsReviewed: cards.reduce((n, c) => n + c.reps, 0),
    workouts: workouts.length,
    reviews: reviews.length,
    cyclesDone: cycles.filter((c) => c.status === 'done').length,
    level: levelInfo(xp.reduce((n, e) => n + e.amount, 0)).level,
    transactions: tx.length,
    notes: notes.length,
    goals: goals.length,
    lifeWheels: wheels.length,
  };
  for (const a of ACHIEVEMENTS) {
    if (unlocked.has(a.key) || !a.test(s)) continue;
    await upsert('achievements', { id: `ach_${a.key}`, key: a.key, unlockedAt: Date.now() });
    emit('achievement', { key: a.key, title: a.title, icon: a.icon, description: a.description });
  }
}
