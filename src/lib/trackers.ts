import { useMemo } from 'react';
import { addDays, endOfQuarter, format, startOfQuarter } from 'date-fns';
import { db } from './db';
import { useCol, upsert } from './store';
import { getSettings, type Settings } from './settings';
import { dstr, todayStr } from './utils';
import type { Metric, MetricType, TrackerDef } from './types';

export function quarterKey(d = new Date()): string {
  return `${d.getFullYear()}-Q${Math.floor(d.getMonth() / 3) + 1}`;
}

export function quarterBounds(qKey = quarterKey()) {
  const m = qKey.match(/^(\d{4})-Q([1-4])$/);
  const year = m ? Number(m[1]) : new Date().getFullYear();
  const q = m ? Number(m[2]) : Math.floor(new Date().getMonth() / 3) + 1;
  const anchor = new Date(year, (q - 1) * 3, 1);
  const start = startOfQuarter(anchor);
  const end = endOfQuarter(anchor);
  return {
    key: `${year}-Q${q}`,
    label: `Q${q} ${year}`,
    start,
    end,
    startStr: dstr(start),
    endStr: dstr(end),
  };
}

export function recentQuarters(count = 4): { key: string; label: string }[] {
  const out: { key: string; label: string }[] = [];
  const now = new Date();
  for (let i = -1; i < count - 1; i++) {
    const d = new Date(now.getFullYear(), now.getMonth() + i * 3, 1);
    const key = quarterKey(d);
    out.push({ key, label: `Q${Math.floor(d.getMonth() / 3) + 1} ${d.getFullYear()}` });
  }
  return out;
}

export const trackerMetricType = (trackerId: string): MetricType => `trk_${trackerId}`;

export function useTrackers(includeArchived = false): TrackerDef[] {
  const docs = useCol('docs');
  return useMemo(
    () =>
      (docs as unknown as TrackerDef[])
        .filter((d) => d.docType === 'tracker' && (includeArchived || !d.archived))
        .sort((a, b) => (a.order ?? a.createdAt) - (b.order ?? b.createdAt)),
    [docs, includeArchived],
  );
}

export async function saveTracker(data: Partial<TrackerDef>): Promise<TrackerDef> {
  return (await upsert('docs', {
    ...data,
    docType: 'tracker',
    kind: data.kind ?? 'number',
    pinnedToday: data.pinnedToday ?? true,
  } as never)) as unknown as TrackerDef;
}

export async function setDailyMetric(type: MetricType, value: number, date = todayStr(), note?: string) {
  const id = `${type}_${date}`;
  await upsert('metrics', { id, type, date, value, ...(note !== undefined ? { note } : {}) });
}

export async function addDailyMetric(type: MetricType, delta: number, date = todayStr()) {
  const id = `${type}_${date}`;
  const cur = (await db.table('metrics').get(id)) as Metric | undefined;
  const base = cur && !cur.deleted ? cur.value : 0;
  await upsert('metrics', { id, type, date, value: Math.max(0, Math.round((base + delta) * 100) / 100) });
}

export function metricMap(metrics: Metric[], type: string): Record<string, number> {
  const m: Record<string, number> = {};
  for (const row of metrics) {
    if (row.type === type) m[row.date] = row.value;
  }
  return m;
}

export function latestMetric(metrics: Metric[], type: string): { date: string; value: number } | null {
  let best: { date: string; value: number } | null = null;
  for (const m of metrics) {
    if (m.type === type && (!best || m.date > best.date)) {
      best = { date: m.date, value: m.value };
    }
  }
  return best;
}

export interface BuiltinMetricMeta {
  type: 'weight' | 'calories' | 'protein' | 'water' | 'steps';
  label: string;
  icon: string;
  unit: string;
  kind: 'number' | 'delta';
  step?: number;
  presets?: number[];
  goalOf: (s: Settings) => number | undefined;
}

export const BUILTIN_METRICS: BuiltinMetricMeta[] = [
  { type: 'weight', label: 'Weight', icon: '⚖️', unit: 'kg', kind: 'number', step: 0.1, goalOf: () => undefined },
  { type: 'calories', label: 'Calories', icon: '🔥', unit: 'kcal', kind: 'delta', presets: [300, 600], goalOf: (s) => s.calorieGoal },
  { type: 'protein', label: 'Protein', icon: '🥩', unit: 'g', kind: 'delta', presets: [25, 40], goalOf: (s) => s.proteinGoal },
  { type: 'water', label: 'Water', icon: '💧', unit: 'glasses', kind: 'delta', presets: [1], goalOf: (s) => s.waterGoal },
  { type: 'steps', label: 'Steps', icon: '👟', unit: 'steps', kind: 'number', step: 500, goalOf: (s) => s.stepsGoal },
];

export function metricLabel(type: string, trackers: TrackerDef[]): { label: string; icon: string; unit: string; target?: number } {
  const s = getSettings();
  const b = BUILTIN_METRICS.find((x) => x.type === type);
  if (b) return { label: b.label, icon: b.icon, unit: b.unit, target: b.goalOf(s) };
  if (type.startsWith('trk_')) {
    const tr = trackers.find((t) => trackerMetricType(t.id) === type);
    if (tr) return { label: tr.name, icon: tr.icon || '📊', unit: tr.unit || '', target: tr.target };
  }
  return { label: type, icon: '📊', unit: '' };
}

export function recentDateSeries(days: number, end = new Date()): string[] {
  return Array.from({ length: days }, (_, i) => dstr(addDays(end, i - days + 1)));
}

export function formatTrackerValue(value: number | undefined, unit?: string, kind?: TrackerDef['kind']): string {
  if (value == null) return '—';
  if (kind === 'check') return value >= 1 ? 'Done' : '—';
  if (kind === 'rating') return `${value}/5`;
  return unit ? `${value} ${unit}` : `${value}`;
}

export function metricSummary(metrics: Metric[], type: string, startStr: string, endStr: string) {
  const rows = metrics.filter((m) => m.type === type && m.date >= startStr && m.date <= endStr).sort((a, b) => a.date.localeCompare(b.date));
  const total = rows.reduce((s, r) => s + r.value, 0);
  const avg = rows.length ? total / rows.length : 0;
  const latest = rows[rows.length - 1] ?? null;
  const first = rows[0] ?? null;
  const delta = latest && first ? Math.round((latest.value - first.value) * 100) / 100 : 0;
  return { count: rows.length, total: Math.round(total * 100) / 100, avg: Math.round(avg * 10) / 10, latest, first, delta };
}

export const todayQuarterLabel = () => format(new Date(), 'yyyy') + ' Q' + (Math.floor(new Date().getMonth() / 3) + 1);
