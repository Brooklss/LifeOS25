import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { X } from 'lucide-react';
import { on, type BusEvents } from '../lib/bus';
import { confetti } from '../lib/confetti';
import { sfx } from '../lib/audio';
import { titleFor } from '../lib/xp';
import { getSettings } from '../lib/settings';
import { Button } from './ui';
import { cn } from '../lib/utils';

type ToastItem = BusEvents['toast'] & { id: string };
type XpFloat = { id: string; amount: number; reason: string };

export function Overlays() {
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [floats, setFloats] = useState<XpFloat[]>([]);
  const [level, setLevel] = useState<number | null>(null);
  const [ach, setAch] = useState<BusEvents['achievement'][]>([]);

  useEffect(() => {
    const offs = [
      on('toast', (t) => {
        const id = Math.random().toString(36).slice(2);
        setToasts((x) => [...x.slice(-3), { ...t, id }]);
        setTimeout(() => setToasts((x) => x.filter((y) => y.id !== id)), t.action ? 6000 : 3500);
      }),
      on('xp', ({ amount, reason }) => {
        if (getSettings().minimalMode) return;
        const id = Math.random().toString(36).slice(2);
        setFloats((x) => [...x.slice(-4), { id, amount, reason }]);
        setTimeout(() => setFloats((x) => x.filter((y) => y.id !== id)), 1900);
      }),
      on('levelUp', ({ level }) => {
        if (getSettings().minimalMode) return;
        setTimeout(() => {
          setLevel(level);
          if (getSettings().sounds) sfx.levelUp();
          confetti(2);
        }, 400);
      }),
      on('achievement', (a) => {
        if (getSettings().minimalMode) return;
        setAch((x) => [...x, a]);
        if (getSettings().sounds) sfx.success();
        confetti(1.2);
        setTimeout(() => setAch((x) => x.filter((y) => y.key !== a.key)), 5000);
      }),
      on('celebrate', ({ intensity }) => {
        if (!getSettings().minimalMode) confetti(intensity ?? 1);
      }),
    ];
    return () => offs.forEach((f) => f());
  }, []);

  return (
    <>
      {/* XP floats */}
      <div className="fixed top-16 right-4 sm:right-8 z-[60] pointer-events-none flex flex-col items-end gap-1">
        <AnimatePresence>
          {floats.map((f) => (
            <motion.div
              key={f.id}
              initial={{ opacity: 0, y: 12, scale: 0.8 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -24 }}
              className="px-3 py-1 rounded-full pop-bg text-sm font-bold shadow-lg"
            >
              +{f.amount} XP
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Toasts */}
      <div className="fixed bottom-20 lg:bottom-6 left-1/2 -translate-x-1/2 z-[60] flex flex-col items-center gap-2 w-[min(92vw,420px)]">
        <AnimatePresence>
          {toasts.map((t) => (
            <motion.div
              key={t.id}
              layout
              initial={{ opacity: 0, y: 20, scale: 0.95 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, scale: 0.95 }}
              className={cn(
                'w-full card !rounded-2xl px-4 py-3 flex items-center gap-3 !bg-surface',
                t.tone === 'success' && 'border-emerald-500/40',
                t.tone === 'error' && 'border-rose-500/40',
              )}
            >
              <div className="flex-1 min-w-0">
                <div className="text-sm font-semibold">{t.title}</div>
                {t.body && <div className="text-xs text-muted">{t.body}</div>}
              </div>
              {t.action && (
                <Button
                  size="sm"
                  variant="soft"
                  onClick={() => {
                    t.action!.run();
                    setToasts((x) => x.filter((y) => y.id !== t.id));
                  }}
                >
                  {t.action.label}
                </Button>
              )}
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Achievement popups */}
      <div className="fixed top-4 left-1/2 -translate-x-1/2 z-[70] flex flex-col gap-2 w-[min(92vw,380px)]">
        <AnimatePresence>
          {ach.map((a) => (
            <motion.div
              key={a.key}
              initial={{ opacity: 0, y: -40, scale: 0.9 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: -40 }}
              transition={{ type: 'spring', damping: 18 }}
              className="card !bg-surface pop-glow px-4 py-3 flex items-center gap-3"
            >
              <div className="text-3xl">{a.icon}</div>
              <div className="flex-1">
                <div className="text-[10px] uppercase tracking-widest pop-text font-bold">Achievement unlocked</div>
                <div className="font-semibold">{a.title}</div>
                <div className="text-xs text-muted">{a.description}</div>
              </div>
            </motion.div>
          ))}
        </AnimatePresence>
      </div>

      {/* Level up */}
      <AnimatePresence>
        {level && (
          <motion.div className="fixed inset-0 z-[80] flex items-center justify-center p-6" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/70 backdrop-blur-md" onClick={() => setLevel(null)} />
            <motion.div
              initial={{ scale: 0.5, rotate: -8 }}
              animate={{ scale: 1, rotate: 0 }}
              transition={{ type: 'spring', damping: 12, stiffness: 180 }}
              className="relative card !bg-surface pop-glow text-center px-10 py-8 max-w-sm"
            >
              <button className="absolute right-3 top-3 text-muted" onClick={() => setLevel(null)} aria-label="Close">
                <X size={18} />
              </button>
              <div className="text-xs uppercase tracking-[0.3em] text-muted">Level up</div>
              <motion.div
                className="text-8xl font-black pop-text my-2 tabular-nums"
                initial={{ scale: 2, opacity: 0 }}
                animate={{ scale: 1, opacity: 1 }}
                transition={{ delay: 0.2, type: 'spring' }}
              >
                {level}
              </motion.div>
              <div className="text-lg font-semibold">You are now a {titleFor(level)}</div>
              <p className="text-sm text-muted mt-2">Every action is a vote for who you are becoming. Keep stacking wins.</p>
              <Button variant="primary" className="mt-5 w-full" onClick={() => setLevel(null)}>
                Let&apos;s go 🚀
              </Button>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}
