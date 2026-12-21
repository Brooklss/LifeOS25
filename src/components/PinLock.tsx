import { useEffect, useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Lock, Delete } from 'lucide-react';
import { cn } from '../lib/utils';

const KEY = 'lifeos.pin';
export const hasPin = () => !!localStorage.getItem(KEY);

async function hash(pin: string) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('lifeos:' + pin));
  return Array.from(new Uint8Array(buf)).map((b) => b.toString(16).padStart(2, '0')).join('');
}
export async function setPin(pin: string | null) {
  if (!pin) localStorage.removeItem(KEY);
  else localStorage.setItem(KEY, await hash(pin));
}

/** Locks the app behind a 4-digit PIN on this device. Re-locks after 5 minutes in the background. */
export function PinGate({ children }: { children: ReactNode }) {
  const [locked, setLocked] = useState(hasPin());
  const [pin, setPinInput] = useState('');
  const [shake, setShake] = useState(false);

  useEffect(() => {
    let hiddenAt = 0;
    const vis = () => {
      if (document.hidden) hiddenAt = Date.now();
      else if (hasPin() && hiddenAt && Date.now() - hiddenAt > 5 * 60000) setLocked(true);
    };
    document.addEventListener('visibilitychange', vis);
    return () => document.removeEventListener('visibilitychange', vis);
  }, []);

  useEffect(() => {
    if (pin.length !== 4) return;
    void hash(pin).then((h) => {
      if (h === localStorage.getItem(KEY)) {
        setLocked(false);
        setPinInput('');
      } else {
        setShake(true);
        navigator.vibrate?.(200);
        setTimeout(() => {
          setShake(false);
          setPinInput('');
        }, 450);
      }
    });
  }, [pin]);

  useEffect(() => {
    if (!locked) return;
    const k = (e: KeyboardEvent) => {
      if (/^\d$/.test(e.key)) setPinInput((p) => (p.length < 4 ? p + e.key : p));
      if (e.key === 'Backspace') setPinInput((p) => p.slice(0, -1));
    };
    window.addEventListener('keydown', k);
    return () => window.removeEventListener('keydown', k);
  }, [locked]);

  if (!locked) return <>{children}</>;
  return (
    <div className="min-h-screen flex flex-col items-center justify-center p-6">
      <div className="ambient" />
      <div className="relative flex flex-col items-center">
        <div className="w-14 h-14 rounded-2xl grad-bg flex items-center justify-center text-white mb-4">
          <Lock size={24} />
        </div>
        <div className="font-semibold mb-6">Enter your PIN</div>
        <motion.div animate={shake ? { x: [0, -12, 12, -8, 8, 0] } : {}} className="flex gap-4 mb-8">
          {[0, 1, 2, 3].map((i) => (
            <div key={i} className={cn('w-4 h-4 rounded-full border-2 border-accent transition', i < pin.length && 'bg-accent scale-110')} />
          ))}
        </motion.div>
        <div className="grid grid-cols-3 gap-3">
          {[1, 2, 3, 4, 5, 6, 7, 8, 9, null, 0, 'del'].map((n, i) =>
            n === null ? (
              <div key={i} />
            ) : (
              <button
                key={i}
                onClick={() => (n === 'del' ? setPinInput((p) => p.slice(0, -1)) : setPinInput((p) => (p.length < 4 ? p + n : p)))}
                className="w-16 h-16 rounded-full bg-surface-2 border border-line text-xl font-semibold hover:bg-surface-3 active:scale-90 transition flex items-center justify-center"
              >
                {n === 'del' ? <Delete size={20} /> : n}
              </button>
            ),
          )}
        </div>
      </div>
    </div>
  );
}
