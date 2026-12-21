import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { emit } from './bus';
import { uid } from './utils';
import type { CollectionName, Types } from './types';

type Input<C extends CollectionName> = Partial<Types[C]> & { id?: string };

function changed(collection: string) {
  emit('localChange', { collection });
}

/** Create or update a record. Marks it dirty so the sync engine uploads it. */
export async function upsert<C extends CollectionName>(c: C, data: Input<C>): Promise<Types[C]> {
  const t = db.table(c);
  const now = Date.now();
  const id = data.id ?? uid();
  const existing = (await t.get(id)) as Types[C] | undefined;
  const rec = {
    ...(existing ?? { createdAt: now }),
    ...data,
    id,
    updatedAt: Math.max(now, (existing?.updatedAt ?? 0) + 1),
    deleted: 0,
    dirty: 1,
  } as Types[C];
  await t.put(rec);
  changed(c);
  return rec;
}

export async function patch<C extends CollectionName>(c: C, id: string, changes: Partial<Types[C]>) {
  const t = db.table(c);
  const existing = (await t.get(id)) as Types[C] | undefined;
  if (!existing) return;
  const rec = { ...existing, ...changes, updatedAt: Math.max(Date.now(), existing.updatedAt + 1), dirty: 1 };
  await t.put(rec);
  changed(c);
  return rec as Types[C];
}

/** Soft delete (tombstone) so the deletion syncs to other devices. */
export async function remove<C extends CollectionName>(c: C, id: string) {
  const t = db.table(c);
  const existing = (await t.get(id)) as Types[C] | undefined;
  if (!existing) return;
  await t.put({ ...existing, deleted: 1, dirty: 1, updatedAt: Math.max(Date.now(), existing.updatedAt + 1) });
  changed(c);
}

export async function restore<C extends CollectionName>(c: C, id: string) {
  return patch(c, id, { deleted: 0 } as Partial<Types[C]>);
}

export async function all<C extends CollectionName>(c: C): Promise<Types[C][]> {
  return (await db.table(c).filter((r) => !r.deleted).toArray()) as Types[C][];
}

export async function getOne<C extends CollectionName>(c: C, id: string): Promise<Types[C] | undefined> {
  const r = (await db.table(c).get(id)) as Types[C] | undefined;
  return r && !r.deleted ? r : undefined;
}

const EMPTY: never[] = [];

/** Live list of a collection; re-renders on any change. */
export function useCol<C extends CollectionName>(c: C): Types[C][] {
  return (useLiveQuery(() => db.table(c).filter((r) => !r.deleted).toArray(), [c]) as Types[C][] | undefined) ?? EMPTY;
}

/** Same as useCol but returns undefined while loading. */
export function useColMaybe<C extends CollectionName>(c: C): Types[C][] | undefined {
  return useLiveQuery(() => db.table(c).filter((r) => !r.deleted).toArray(), [c]) as Types[C][] | undefined;
}

/** Live single record. undefined = loading, null = not found. */
export function useOne<C extends CollectionName>(c: C, id: string | undefined): Types[C] | null | undefined {
  return useLiveQuery(async () => {
    if (!id) return null;
    const r = (await db.table(c).get(id)) as Types[C] | undefined;
    return r && !r.deleted ? r : null;
  }, [c, id]);
}

export async function exportAll() {
  const out: Record<string, unknown[]> = {};
  for (const t of db.tables) out[t.name] = (await t.toArray()).filter((r) => !r.deleted);
  return out;
}

export async function importAll(data: Record<string, Record<string, unknown>[]>) {
  let n = 0;
  for (const [name, rows] of Object.entries(data)) {
    const t = db.tables.find((x) => x.name === name);
    if (!t || !Array.isArray(rows)) continue;
    const now = Date.now();
    await t.bulkPut(rows.map((r) => ({ ...r, updatedAt: now, dirty: 1, deleted: 0 })));
    n += rows.length;
  }
  changed('*');
  return n;
}
