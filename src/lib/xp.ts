import { db } from './db';
import { emit } from './bus';
import { upsert } from './store';
import { todayStr } from './utils';
import type { StatKey, XpEvent } from './types';
import { checkAchievements } from './achievements';

export const STATS: Record<StatKey, { label: string; emoji: string; color: string; hint: string }> = {
  strength: { label: 'Strength', emoji: '💪', color: '#10b981', hint: 'Workouts, sleep, health habits' },
  intellect: { label: 'Intellect', emoji: '🧠', color: '#8b5cf6', hint: 'Reading, flashcards, skills' },
  wisdom: { label: 'Wisdom', emoji: '🦉', color: '#06b6d4', hint: 'Journaling, reviews, meditation' },
  discipline: { label: 'Discipline', emoji: '⚔️', color: '#f43f5e', hint: 'Habits and tasks' },
  focus: { label: 'Focus', emoji: '🎯', color: '#3b82f6', hint: 'Deep work sessions' },
  wealth: { label: 'Wealth', emoji: '💎', color: '#f59e0b', hint: 'Money tracking and saving' },
  charisma: { label: 'Charisma', emoji: '✨', color: '#d946ef', hint: 'People, play and relationships' },
};

/** Total XP needed to reach a level. L2=100, L5=1000, L10=4500, L20=19000 */
export const xpToReach = (lvl: number) => 50 * (lvl - 1) * lvl;
export function levelInfo(xp: number) {
  let level = 1;
  while (xp >= xpToReach(level + 1)) level++;
  const base = xpToReach(level);
  const next = xpToReach(level + 1);
  return { level, into: xp - base, need: next - base, pct: (xp - base) / (next - base) };
}

export const TITLES = [
  'Novice', 'Apprentice', 'Initiate', 'Challenger', 'Achiever', 'Strategist', 'Warrior', 'Champion',
  'Master', 'Grandmaster', 'Sage', 'Legend', 'Mythic', 'Ascended', 'Ultimate You',
];
export const titleFor = (level: number) => TITLES[Math.min(TITLES.length - 1, Math.floor((level - 1) / 3))];

export async function totalXp() {
  let t = 0;
  await db.table('xpEvents').each((e: XpEvent) => {
    if (!e.deleted) t += e.amount;
  });
  return t;
}

export async function award(amount: number, reason: string, stat: StatKey) {
  if (!amount) return;
  const before = await totalXp();
  await upsert('xpEvents', { amount, reason, stat, date: todayStr() });
  if (amount > 0) emit('xp', { amount, reason });
  const a = levelInfo(before).level;
  const b = levelInfo(before + amount).level;
  if (b > a) emit('levelUp', { level: b });
  void checkAchievements();
}

export async function coins() {
  const xp = await totalXp();
  let spent = 0;
  await db.table('redemptions').each((r) => {
    if (!r.deleted) spent += r.cost;
  });
  return Math.floor(xp / 2) - spent;
}
