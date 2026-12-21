// Tiny typed event bus for UI-wide signals (toasts, XP, celebrations, sync).
export type BusEvents = {
  toast: { id?: string; title: string; body?: string; tone?: 'default' | 'success' | 'error' | 'xp'; action?: { label: string; run: () => void } };
  xp: { amount: number; reason: string };
  levelUp: { level: number };
  achievement: { key: string; title: string; icon: string; description: string };
  celebrate: { intensity?: number };
  localChange: { collection: string };
  focusDone: { sessionId: string; minutes: number };
  openQuickAdd: { text?: string };
  openPalette: Record<string, never>;
};

type Handler<T> = (payload: T) => void;
const handlers: { [K in keyof BusEvents]?: Set<Handler<BusEvents[K]>> } = {};

export function on<K extends keyof BusEvents>(event: K, fn: Handler<BusEvents[K]>) {
  const set = (handlers[event] ??= new Set() as never) as Set<Handler<BusEvents[K]>>;
  set.add(fn);
  return () => {
    set.delete(fn);
  };
}

export function emit<K extends keyof BusEvents>(event: K, payload: BusEvents[K]) {
  const set = handlers[event] as Set<Handler<BusEvents[K]>> | undefined;
  set?.forEach((fn) => fn(payload));
}

export const toast = (title: string, body?: string, tone: BusEvents['toast']['tone'] = 'default', action?: BusEvents['toast']['action']) =>
  emit('toast', { title, body, tone, action });
