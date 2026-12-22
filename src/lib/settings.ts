import { useEffect } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from './db';
import { upsert } from './store';

/** 'mono' (default) keeps the UI grayscale; the others add a single colour accent. */
export const ACCENTS: Record<string, [string, string]> = {
  mono: ['#8a8a8a', '#8a8a8a'],
  violet: ['#8b5cf6', '#d946ef'],
  blue: ['#3b82f6', '#06b6d4'],
  emerald: ['#10b981', '#84cc16'],
  amber: ['#f59e0b', '#ef4444'],
  rose: ['#f43f5e', '#f97316'],
  cyan: ['#06b6d4', '#8b5cf6'],
};

export const LIFE_AREAS: { key: string; label: string; color: string; emoji: string }[] = [
  { key: 'health', label: 'Health', color: '#10b981', emoji: '💪' },
  { key: 'career', label: 'Career', color: '#3b82f6', emoji: '🚀' },
  { key: 'finance', label: 'Finance', color: '#f59e0b', emoji: '💰' },
  { key: 'relationships', label: 'Relationships', color: '#f43f5e', emoji: '❤️' },
  { key: 'growth', label: 'Growth', color: '#8b5cf6', emoji: '🧠' },
  { key: 'fun', label: 'Fun', color: '#f97316', emoji: '🎉' },
  { key: 'spirit', label: 'Spirit', color: '#06b6d4', emoji: '🧘' },
  { key: 'environment', label: 'Environment', color: '#84cc16', emoji: '🏡' },
];
export const areaOf = (k?: string) => LIFE_AREAS.find((a) => a.key === k) ?? LIFE_AREAS[4];

export interface Settings {
  name: string;
  theme: 'dark' | 'light' | 'system';
  accent: keyof typeof ACCENTS | string;
  dailyMethod: 'mits' | 'ivylee' | '135' | 'frog';
  workStart: string;
  workEnd: string;
  focusGoal: number; // minutes per day
  waterGoal: number; // glasses
  stepsGoal: number;
  sleepGoal: number; // hours
  calorieGoal: number;
  proteinGoal: number;
  currency: string;
  birthday: string;
  lifeExpectancy: number;
  sounds: boolean;
  readingGoal: number; // books / year
  onboarded: boolean;
  pomodoro: { focus: number; short: number; long: number; longEvery: number };
  aiModel: string;
  notifications: boolean;
  reviewDay: number; // 0..6, the day of the weekly check-in
  checkinReminder: boolean;
  yearTheme: Record<string, string>;
  minimalMode: boolean;
  tools: string[]; // optional pages shown in the menu
  pinnedMetrics: string[]; // built-in numbers asked about in the weekly check-in
  trackedMetrics?: string[]; // built-in numbers shown in Track. Not set yet = the ones with data
}

export const DEFAULT_SETTINGS: Settings = {
  name: '',
  theme: 'dark',
  accent: 'mono',
  dailyMethod: 'mits',
  workStart: '09:00',
  workEnd: '18:00',
  focusGoal: 240,
  waterGoal: 8,
  stepsGoal: 10000,
  sleepGoal: 8,
  calorieGoal: 2200,
  proteinGoal: 140,
  currency: 'USD',
  birthday: '',
  lifeExpectancy: 80,
  sounds: false,
  readingGoal: 24,
  onboarded: false,
  pomodoro: { focus: 25, short: 5, long: 15, longEvery: 4 },
  aiModel: 'claude-opus-5-5',
  notifications: false,
  reviewDay: 0,
  checkinReminder: false,
  yearTheme: {},
  minimalMode: true,
  tools: [],
  pinnedMetrics: [],
};

let cached: Settings = DEFAULT_SETTINGS;
export const getSettings = () => cached;

/** Returns [settings, update, loaded]. Settings sync across devices. */
export function useSettings(): [Settings, (p: Partial<Settings>) => Promise<void>, boolean] {
  const doc = useLiveQuery(async () => (await db.table('docs').get('settings')) ?? null, []);
  const s: Settings = { ...DEFAULT_SETTINGS, ...((doc as Partial<Settings>) ?? {}) };
  cached = s;
  const update = async (p: Partial<Settings>) => {
    const cur = ((await db.table('docs').get('settings')) ?? {}) as Partial<Settings>;
    await upsert('docs', { ...cur, ...p, id: 'settings' } as never);
  };
  return [s, update, doc !== undefined];
}

/** Applies theme + accent CSS variables to <html>. */
export function useApplyTheme(s: Settings) {
  useEffect(() => {
    const root = document.documentElement;
    const apply = () => {
      const dark = s.theme === 'dark' || (s.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
      root.dataset.theme = dark ? 'dark' : 'light';
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0a0a0a' : '#fafafa');
    };
    apply();
    if (s.accent === 'mono' || !ACCENTS[s.accent]) {
      root.style.removeProperty('--accent');
      root.style.removeProperty('--accent-2');
      delete root.dataset.accent;
    } else {
      const [a, b] = ACCENTS[s.accent];
      root.style.setProperty('--accent', a);
      root.style.setProperty('--accent-2', b);
      root.dataset.accent = 'color';
    }
    const mq = matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', apply);
    return () => mq.removeEventListener('change', apply);
  }, [s.theme, s.accent]);
}
