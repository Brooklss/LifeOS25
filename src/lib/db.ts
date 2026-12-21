import Dexie, { type Table } from 'dexie';
import type { CollectionName } from './types';

export const COLLECTIONS: CollectionName[] = [
  'tasks', 'projects', 'goals', 'cycles', 'tactics', 'habits', 'habitLogs', 'routines',
  'focusSessions', 'events', 'idealBlocks', 'timeLogs', 'journal', 'moods', 'energyLogs',
  'reviews', 'lifeWheels', 'sleep', 'metrics', 'workouts', 'meditations', 'books', 'decks',
  'cards', 'skills', 'skillLogs', 'courses', 'notes', 'transactions', 'budgets', 'savings',
  'netWorth', 'subscriptions', 'rewards', 'redemptions', 'xpEvents', 'achievements', 'docs',
];

const extraIndexes: Partial<Record<CollectionName, string>> = {
  tasks: 'status, due',
  habitLogs: 'habitId, date',
  focusSessions: 'start',
  events: 'start',
  journal: 'date',
  moods: 'date',
  metrics: 'type, date',
  transactions: 'date',
  cards: 'deckId, due',
  xpEvents: 'date',
  tactics: 'cycleId',
  skillLogs: 'skillId',
};

class LifeDB extends Dexie {
  constructor() {
    super('lifeos');
    const schema: Record<string, string> = {};
    for (const c of COLLECTIONS) {
      schema[c] = ['id', 'updatedAt', 'dirty', extraIndexes[c]].filter(Boolean).join(', ');
    }
    this.version(1).stores(schema);
  }
}

export const db = new LifeDB();

type TxFn = (mode: 'rw', tables: Table[], fn: () => Promise<void>) => Promise<void>;
/** Read-write transaction over any tables (avoids Dexie's deep generic inference). */
export const rwTx = (tables: Table[], fn: () => Promise<void>) => (db.transaction.bind(db) as unknown as TxFn)('rw', tables, fn);

export async function wipeLocal() {
  await rwTx(COLLECTIONS.map((c) => db.table(c)), async () => {
    for (const c of COLLECTIONS) await db.table(c).clear();
  });
}
