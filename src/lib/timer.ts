import { useSyncExternalStore } from 'react';
import { upsert } from './store';
import { award } from './xp';
import { emit, toast } from './bus';
import { sfx } from './audio';
import { confetti } from './confetti';
import { notify } from './notify';
import { getSettings } from './settings';
import { fmtClock } from './utils';

export type TimerMode = 'focus' | 'short' | 'long' | 'deep' | 'custom';
export const PLANTS = ['sprout', 'tree', 'pine', 'flower', 'cactus', 'blossom', 'sunflower', 'bonsai'] as const;
export type PlantKind = (typeof PLANTS)[number];

export interface TimerState {
  mode: TimerMode;
  total: number;
  remaining: number;
  running: boolean;
  endsAt?: number;
  startedAt?: number;
  taskId?: string;
  goalId?: string;
  cycle: number;
  plant: PlantKind;
}

const KEY = 'lifeos.timer';
const isFocus = (m: TimerMode) => m === 'focus' || m === 'deep' || m === 'custom';
const minutesFor = (m: TimerMode) => {
  const p = getSettings().pomodoro;
  return m === 'focus' ? p.focus : m === 'short' ? p.short : m === 'long' ? p.long : m === 'deep' ? 90 : 50;
};
const randomPlant = (): PlantKind => PLANTS[(Math.random() * PLANTS.length) | 0];

function load(): TimerState {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && typeof s.total === 'number') return s;
  } catch {
    /* ignore */
  }
  return { mode: 'focus', total: 25 * 60000, remaining: 25 * 60000, running: false, cycle: 0, plant: 'sprout' };
}

let state = load();
const listeners = new Set<() => void>();
let ticker: number | undefined;

function set(s: Partial<TimerState>) {
  state = { ...state, ...s };
  localStorage.setItem(KEY, JSON.stringify(state));
  listeners.forEach((l) => l());
  syncTicker();
}

function syncTicker() {
  if (state.running && !ticker) ticker = window.setInterval(tick, 500);
  if (!state.running && ticker) {
    clearInterval(ticker);
    ticker = undefined;
  }
  updateTitle();
}

function updateTitle() {
  const base = 'LifeOS';
  document.title = state.running ? `${fmtClock(remaining())} · ${isFocus(state.mode) ? 'Focus' : 'Break'} — ${base}` : base;
}

export const remaining = () => (state.running && state.endsAt ? Math.max(0, state.endsAt - Date.now()) : state.remaining);

function tick() {
  if (!state.running) return;
  if (remaining() <= 0) void finish();
  else {
    state = { ...state }; // new snapshot so subscribers re-render each tick
    listeners.forEach((l) => l());
    updateTitle();
  }
}

async function finish() {
  const s = state;
  const minutes = Math.round(s.total / 60000);
  if (isFocus(s.mode)) {
    const rec = await upsert('focusSessions', {
      start: s.startedAt ?? Date.now() - s.total,
      end: Date.now(),
      minutes,
      mode: s.mode,
      taskId: s.taskId,
      goalId: s.goalId,
      completed: true,
      plant: s.plant,
    });
    await award(minutes, `Focus session (${minutes}m)`, 'focus');
    if (getSettings().sounds) sfx.chime();
    if (!getSettings().minimalMode) confetti(0.8);
    void notify('Focus session complete', `${minutes} minutes of deep work.`);
    emit('focusDone', { sessionId: rec.id, minutes });
    const cycle = s.cycle + 1;
    const next: TimerMode = cycle % getSettings().pomodoro.longEvery === 0 ? 'long' : 'short';
    const ms = minutesFor(next) * 60000;
    set({ mode: next, total: ms, remaining: ms, running: false, endsAt: undefined, startedAt: undefined, cycle });
  } else {
    sfx.success();
    void notify('Break over', 'Ready for the next focus block?');
    toast('Break over', 'Ready for another round?');
    const ms = minutesFor('focus') * 60000;
    set({ mode: 'focus', total: ms, remaining: ms, running: false, endsAt: undefined, startedAt: undefined, plant: randomPlant() });
  }
}

export const timer = {
  get: () => state,
  setMode(mode: TimerMode, minutes?: number) {
    if (state.running) return;
    const ms = (minutes ?? minutesFor(mode)) * 60000;
    set({ mode, total: ms, remaining: ms, endsAt: undefined, startedAt: undefined, plant: randomPlant() });
  },
  setTask(taskId?: string) {
    set({ taskId });
  },
  setGoal(goalId?: string) {
    set({ goalId });
  },
  start() {
    const now = Date.now();
    set({ running: true, endsAt: now + state.remaining, startedAt: state.startedAt ?? now });
    if (getSettings().sounds) sfx.tick();
  },
  pause() {
    set({ running: false, remaining: remaining(), endsAt: undefined });
  },
  /** Give up: record partial abandoned session if > 1m. */
  async abandon() {
    const s = state;
    const elapsed = s.total - remaining();
    if (isFocus(s.mode) && elapsed > 60000) {
      await upsert('focusSessions', {
        start: s.startedAt ?? Date.now() - elapsed,
        end: Date.now(),
        minutes: Math.round(elapsed / 60000),
        mode: s.mode,
        taskId: s.taskId,
        goalId: s.goalId,
        completed: false,
        plant: s.plant,
      });
      toast(getSettings().minimalMode ? 'Session stopped' : 'Your plant withered 🥀', getSettings().minimalMode ? undefined : 'Sessions only count when you finish them.');
    }
    set({ running: false, remaining: s.total, endsAt: undefined, startedAt: undefined, plant: randomPlant() });
  },
  skip() {
    if (isFocus(state.mode)) return void this.abandon();
    const ms = minutesFor('focus') * 60000;
    set({ mode: 'focus', total: ms, remaining: ms, running: false, endsAt: undefined, startedAt: undefined });
  },
  addMinutes(n: number) {
    const add = n * 60000;
    if (state.running && state.endsAt) set({ endsAt: state.endsAt + add, total: state.total + add });
    else set({ remaining: state.remaining + add, total: state.total + add });
  },
};

export function useTimer() {
  const s = useSyncExternalStore(
    (l) => {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    () => state,
  );
  return { ...s, left: remaining(), isFocus: isFocus(s.mode) };
}

// resume ticking after reload
syncTicker();
