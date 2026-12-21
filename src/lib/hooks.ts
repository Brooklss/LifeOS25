import { useEffect, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { levelInfo } from './xp';
import type { StatKey, XpEvent } from './types';
import { todayStr } from './utils';

export function useXp() {
  const data = useLiveQuery(async () => {
    let total = 0;
    let today = 0;
    const byStat: Record<string, number> = {};
    const t = todayStr();
    await db.table('xpEvents').each((e: XpEvent) => {
      if (e.deleted) return;
      total += e.amount;
      if (e.date === t) today += e.amount;
      byStat[e.stat] = (byStat[e.stat] ?? 0) + e.amount;
    });
    let spent = 0;
    await db.table('redemptions').each((r) => {
      if (!r.deleted) spent += r.cost;
    });
    return { total, today, byStat: byStat as Record<StatKey, number>, coins: Math.floor(total / 2) - spent };
  }, []);
  const total = Math.max(0, data?.total ?? 0);
  return { ...levelInfo(total), total, today: data?.today ?? 0, byStat: data?.byStat ?? ({} as Record<StatKey, number>), coins: data?.coins ?? 0 };
}

/** Re-renders every `ms` so time-based UI stays fresh; also rolls over at midnight. */
export function useNow(ms = 60000) {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), ms);
    return () => clearInterval(id);
  }, [ms]);
  return now;
}

export function useMedia(q: string) {
  const [m, setM] = useState(() => matchMedia(q).matches);
  useEffect(() => {
    const mq = matchMedia(q);
    const f = () => setM(mq.matches);
    mq.addEventListener('change', f);
    return () => mq.removeEventListener('change', f);
  }, [q]);
  return m;
}

export function useLocal<T>(key: string, initial: T): [T, (v: T) => void] {
  const [v, setV] = useState<T>(() => {
    try {
      const s = localStorage.getItem(key);
      return s ? (JSON.parse(s) as T) : initial;
    } catch {
      return initial;
    }
  });
  const set = (nv: T) => {
    setV(nv);
    localStorage.setItem(key, JSON.stringify(nv));
  };
  return [v, set];
}
