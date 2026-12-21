import { useSyncExternalStore } from 'react';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { supabase } from './supabase';
import { db, COLLECTIONS, wipeLocal, rwTx } from './db';
import { on } from './bus';
import type { CollectionName } from './types';

export type SyncState = 'local' | 'idle' | 'syncing' | 'offline' | 'error';
interface Status {
  state: SyncState;
  lastSync?: number;
  error?: string;
  pending: number;
  initialDone: boolean;
}

let status: Status = { state: 'local', pending: 0, initialDone: false };
const listeners = new Set<() => void>();
const setStatus = (s: Partial<Status>) => {
  status = { ...status, ...s };
  listeners.forEach((l) => l());
};
export const useSyncStatus = () =>
  useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => status,
  );

let userId: string | null = null;
let channel: RealtimeChannel | null = null;
let interval: number | undefined;
let timer: number | undefined;
let running = false;
let again = false;
const cleanups: (() => void)[] = [];

interface RemoteRow {
  id: string;
  collection: string;
  data: Record<string, unknown>;
  deleted: boolean;
  updated_at: number;
  server_updated_at?: string;
}

const PAGE = 1000;
const cursorKey = () => `lifeos.cursor.${userId}`;

async function countPending() {
  let n = 0;
  for (const c of COLLECTIONS) n += await db.table(c).where('dirty').equals(1).count();
  return n;
}

async function push() {
  if (!supabase || !userId) return;
  for (const c of COLLECTIONS) {
    const t = db.table(c);
    const dirty = await t.where('dirty').equals(1).toArray();
    for (let i = 0; i < dirty.length; i += 500) {
      const chunk = dirty.slice(i, i + 500);
      const rows = chunk.map((r) => {
        const { dirty: _d, ...data } = r;
        return {
          user_id: userId,
          collection: c,
          id: r.id,
          data,
          deleted: !!r.deleted,
          updated_at: r.updatedAt,
        };
      });
      const { error } = await supabase.from('records').upsert(rows, { onConflict: 'user_id,collection,id' });
      if (error) throw new Error(error.message);
      await rwTx([t], async () => {
        for (const r of chunk) {
          const cur = await t.get(r.id);
          if (cur && cur.updatedAt === r.updatedAt) await t.update(r.id, { dirty: 0 });
        }
      });
    }
  }
}

async function applyRemote(rows: RemoteRow[]) {
  const byCol = new Map<string, RemoteRow[]>();
  for (const r of rows) {
    if (!COLLECTIONS.includes(r.collection as CollectionName)) continue;
    const list = byCol.get(r.collection) ?? [];
    list.push(r);
    byCol.set(r.collection, list);
  }
  for (const [c, list] of byCol) {
    const t = db.table(c);
    await rwTx([t], async () => {
      for (const row of list) {
        const local = await t.get(row.id);
        if (local && local.updatedAt === row.updated_at && !local.dirty) continue;
        if (!local || row.updated_at >= local.updatedAt) {
          await t.put({ ...row.data, id: row.id, updatedAt: row.updated_at, deleted: row.deleted ? 1 : 0, dirty: 0 });
        }
      }
    });
  }
}

async function pull() {
  if (!supabase || !userId) return;
  const prev = localStorage.getItem(cursorKey());
  // overlap a little so rows committed out of order are never missed
  const since = prev ? new Date(new Date(prev).getTime() - 15000).toISOString() : '1970-01-01T00:00:00Z';
  let cursor = prev ?? since;
  for (let offset = 0; ; offset += PAGE) {
    const { data, error } = await supabase
      .from('records')
      .select('id,collection,data,deleted,updated_at,server_updated_at')
      .gt('server_updated_at', since)
      .order('server_updated_at', { ascending: true })
      .order('id', { ascending: true })
      .range(offset, offset + PAGE - 1);
    if (error) throw new Error(error.message);
    const rows = (data ?? []) as RemoteRow[];
    await applyRemote(rows);
    for (const r of rows) if (r.server_updated_at && r.server_updated_at > cursor) cursor = r.server_updated_at;
    if (rows.length < PAGE) break;
  }
  localStorage.setItem(cursorKey(), cursor);
}

export async function syncNow() {
  if (!supabase || !userId) return;
  if (!navigator.onLine) {
    setStatus({ state: 'offline', pending: await countPending() });
    return;
  }
  if (running) {
    again = true;
    return;
  }
  running = true;
  setStatus({ state: 'syncing' });
  try {
    await push();
    await pull();
    setStatus({ state: 'idle', lastSync: Date.now(), error: undefined, pending: await countPending(), initialDone: true });
  } catch (e) {
    setStatus({ state: 'error', error: e instanceof Error ? e.message : String(e), pending: await countPending(), initialDone: true });
  } finally {
    running = false;
    if (again) {
      again = false;
      scheduleSync(400);
    }
  }
}

export function scheduleSync(delay = 1500) {
  if (!userId) return;
  clearTimeout(timer);
  timer = window.setTimeout(syncNow, delay);
}

/** Called after sign-in. Makes sure local data belongs to this user before syncing. */
export async function prepareLocalForUser(uid: string) {
  const owner = localStorage.getItem('lifeos.owner');
  if (owner && owner !== uid) {
    await wipeLocal();
    localStorage.removeItem(`lifeos.cursor.${owner}`);
  } else if (!owner) {
    // data created before signing in (preview mode) gets uploaded to this account
    for (const c of COLLECTIONS) await db.table(c).toCollection().modify({ dirty: 1 });
  }
  localStorage.setItem('lifeos.owner', uid);
}

export function startSync(uid: string) {
  if (!supabase) return;
  stopSync();
  userId = uid;
  setStatus({ state: 'syncing', initialDone: false });
  cleanups.push(on('localChange', () => scheduleSync()));
  const onFocus = () => scheduleSync(200);
  const onOnline = () => scheduleSync(200);
  const onOffline = () => setStatus({ state: 'offline' });
  window.addEventListener('focus', onFocus);
  window.addEventListener('online', onOnline);
  window.addEventListener('offline', onOffline);
  cleanups.push(() => {
    window.removeEventListener('focus', onFocus);
    window.removeEventListener('online', onOnline);
    window.removeEventListener('offline', onOffline);
  });
  interval = window.setInterval(syncNow, 60000);
  channel = supabase
    .channel(`records-${uid}`)
    .on('postgres_changes', { event: '*', schema: 'public', table: 'records', filter: `user_id=eq.${uid}` }, (payload) => {
      const row = payload.new as RemoteRow | undefined;
      if (row && row.id) void applyRemote([row]);
    })
    .subscribe();
  void syncNow();
}

export function stopSync() {
  cleanups.splice(0).forEach((f) => f());
  clearInterval(interval);
  clearTimeout(timer);
  if (channel && supabase) void supabase.removeChannel(channel);
  channel = null;
  userId = null;
}

/** Upload anything pending, then clear this device. */
export async function signOutAndWipe() {
  try {
    await syncNow();
  } catch {
    /* best effort */
  }
  const owner = localStorage.getItem('lifeos.owner');
  stopSync();
  await wipeLocal();
  if (owner) localStorage.removeItem(`lifeos.cursor.${owner}`);
  localStorage.removeItem('lifeos.owner');
  setStatus({ state: 'local', pending: 0, initialDone: false, lastSync: undefined });
}

export function markPreview() {
  setStatus({ state: 'local', initialDone: true });
}
