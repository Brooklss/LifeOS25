import { useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { ArrowRight, ArrowLeft, Check } from 'lucide-react';
import { ACCENTS, LIFE_AREAS, useSettings, type Settings } from '../lib/settings';
import { HABIT_TEMPLATES } from '../lib/habits';
import { upsert } from '../lib/store';
import { award } from '../lib/xp';
import { confetti } from '../lib/confetti';
import { Button, Input } from './ui';
import { cn } from '../lib/utils';
import type { Habit } from '../lib/types';

const METHODS: { key: Settings['dailyMethod']; title: string; body: string; emoji: string }[] = [
  { key: 'mits', title: 'Top 3 MITs', body: 'Pick your 3 Most Important Tasks every morning.', emoji: '🎯' },
  { key: 'frog', title: 'Eat the Frog', body: 'Do your hardest, most important task first.', emoji: '🐸' },
  { key: 'ivylee', title: 'Ivy Lee Method', body: 'Six tasks, ranked, done in order. Nothing else.', emoji: '📜' },
  { key: '135', title: '1-3-5 Rule', body: '1 big, 3 medium and 5 small tasks a day.', emoji: '🧮' },
];

export function Onboarding() {
  const [, update] = useSettings();
  const [step, setStep] = useState(0);
  const [name, setName] = useState('');
  const [areas, setAreas] = useState<string[]>(['health', 'career', 'growth']);
  const [theme, setTheme] = useState('');
  const [habits, setHabits] = useState<number[]>([0, 1, 2]);
  const [method, setMethod] = useState<Settings['dailyMethod']>('mits');
  const [accent, setAccent] = useState('mono');

  const finish = async () => {
    const year = String(new Date().getFullYear());
    await update({ name: name.trim(), dailyMethod: method, accent, onboarded: true, yearTheme: theme ? { [year]: theme } : {} });
    await upsert('docs', { id: 'vision', focusAreas: areas } as never);
    let i = 0;
    for (const idx of habits) {
      const t = HABIT_TEMPLATES[idx];
      await upsert('habits', { kind: 'build', frequency: 'daily', ...t, order: i++ } as Partial<Habit>);
    }
    confetti(2);
    await award(50, 'Started the journey', 'wisdom');
  };

  const steps = [
    {
      title: 'Welcome to LifeOS',
      body: "Goals, habits, focus, reflection and growth, all in one system. Let's set it up for you.",
      content: (
        <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="What should we call you?" className="!text-lg !py-3 text-center" onKeyDown={(e) => e.key === 'Enter' && name && setStep(1)} />
      ),
      valid: !!name.trim(),
    },
    {
      title: 'What matters most right now?',
      body: 'Pick the life areas you want to focus on this year.',
      content: (
        <div className="space-y-4">
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
            {LIFE_AREAS.map((a) => {
              const on = areas.includes(a.key);
              return (
                <button
                  key={a.key}
                  onClick={() => setAreas(on ? areas.filter((x) => x !== a.key) : [...areas, a.key])}
                  className={cn('p-3 rounded-2xl border text-sm font-medium transition', on ? 'border-fg bg-fg text-bg' : 'border-line bg-surface-2 text-muted')}
                >
                  <div className="text-2xl mb-1">{a.emoji}</div>
                  {a.label}
                </button>
              );
            })}
          </div>
          <Input value={theme} onChange={(e) => setTheme(e.target.value)} placeholder={`Your ${new Date().getFullYear()} theme in one word (e.g. "Momentum")`} className="text-center" />
        </div>
      ),
      valid: areas.length > 0,
    },
    {
      title: 'Start with a few habits',
      body: 'Small, identity-based habits compound. Pick 2–4 to begin. You can add more later.',
      content: (
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          {HABIT_TEMPLATES.map((h, i) => {
            const on = habits.includes(i);
            return (
              <button
                key={i}
                onClick={() => setHabits(on ? habits.filter((x) => x !== i) : [...habits, i])}
                className={cn('flex items-center gap-2 p-3 rounded-2xl border text-left text-sm transition', on ? 'border-fg bg-surface-3' : 'border-line bg-surface-2')}
              >
                <span className="text-xl">{h.icon}</span>
                <span className="flex-1 font-medium leading-tight">{h.name}</span>
                {on && <Check size={16} className="text-win" />}
              </button>
            );
          })}
        </div>
      ),
      valid: true,
    },
    {
      title: 'How do you want to plan your days?',
      body: 'Your Today dashboard will be built around this method.',
      content: (
        <div className="space-y-4">
          <div className="grid sm:grid-cols-2 gap-2">
            {METHODS.map((m) => (
              <button key={m.key} onClick={() => setMethod(m.key)} className={cn('p-4 rounded-2xl border text-left transition', method === m.key ? 'border-fg bg-surface-3' : 'border-line bg-surface-2')}>
                <div className="text-2xl">{m.emoji}</div>
                <div className="font-semibold mt-1">{m.title}</div>
                <div className="text-xs text-muted">{m.body}</div>
              </button>
            ))}
          </div>
          <div className="flex items-center justify-center gap-3">
            {Object.entries(ACCENTS).map(([k, [a, b]]) => (
              <button
                key={k}
                onClick={() => {
                  setAccent(k);
                  const root = document.documentElement;
                  if (k === 'mono') {
                    root.style.removeProperty('--accent');
                    root.style.removeProperty('--accent-2');
                    delete root.dataset.accent;
                  } else {
                    root.style.setProperty('--accent', a);
                    root.style.setProperty('--accent-2', b);
                    root.dataset.accent = 'color';
                  }
                }}
                className={cn('w-9 h-9 rounded-full transition', accent === k && 'ring-2 ring-offset-2 ring-offset-surface ring-fg scale-110')}
                style={{ background: k === 'mono' ? 'linear-gradient(135deg, var(--fg) 50%, var(--surface-3) 50%)' : `linear-gradient(135deg, ${a}, ${b})` }}
                aria-label={k}
              />
            ))}
          </div>
        </div>
      ),
      valid: true,
    },
  ];
  const s = steps[step];
  const last = step === steps.length - 1;

  return (
    <div className="relative min-h-screen flex items-center justify-center p-4">
      <div className="ambient" />
      <div className="relative w-full max-w-2xl">
        <div className="flex gap-1.5 mb-6 justify-center">
          {steps.map((_, i) => (
            <div key={i} className={cn('h-1.5 rounded-full transition-all', i <= step ? 'w-10 grad-bg' : 'w-5 bg-surface-3')} />
          ))}
        </div>
        <AnimatePresence mode="wait">
          <motion.div key={step} initial={{ opacity: 0, x: 30 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: -30 }} transition={{ duration: 0.18 }} className="card !bg-surface p-6 sm:p-8">
            <h1 className="text-2xl sm:text-3xl font-bold text-center">{step === 0 ? <>Welcome to Life<span className="grad-text">OS</span></> : s.title}</h1>
            <p className="text-muted text-center mt-2 mb-6">{s.body}</p>
            {s.content}
            <div className="flex justify-between mt-8">
              <Button variant="ghost" onClick={() => setStep(step - 1)} disabled={step === 0} icon={<ArrowLeft size={16} />}>
                Back
              </Button>
              <Button variant="primary" size="lg" disabled={!s.valid} onClick={() => (last ? void finish() : setStep(step + 1))}>
                {last ? "Let's begin 🚀" : 'Continue'} {!last && <ArrowRight size={16} />}
              </Button>
            </div>
          </motion.div>
        </AnimatePresence>
      </div>
    </div>
  );
}
