import { useState } from 'react';
import { ArrowRight, Check } from 'lucide-react';
import { useSettings } from '../lib/settings';
import { upsert } from '../lib/store';
import { GOAL_TEMPLATES } from '../lib/goals';
import { createFromTemplate } from '../lib/goalActions';
import { quarterBounds } from '../lib/trackers';
import { planningQuarter } from '../lib/weeks';
import { Button, Field, Input } from './ui';
import { cn } from '../lib/utils';

export function Onboarding() {
  const [, update] = useSettings();
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<string[]>([]);
  const [own, setOwn] = useState('');
  const [busy, setBusy] = useState(false);
  const quarter = planningQuarter();
  const { label, endStr } = quarterBounds(quarter);

  const start = async () => {
    setBusy(true);
    if (own.trim()) await upsert('goals', { title: own.trim(), area: 'growth', horizon: 'quarter', period: quarter, deadline: endStr, status: 'active', method: 'steps' });
    for (const t of GOAL_TEMPLATES) if (selected.includes(t.key)) await createFromTemplate(t, quarter);
    await update({ name: name.trim(), onboarded: true });
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <form
        className="w-full max-w-lg card p-6 sm:p-8 space-y-7"
        onSubmit={(e) => {
          e.preventDefault();
          void start();
        }}
      >
        <div>
          <h1 className="text-3xl font-bold tracking-tight">Welcome to LifeOS</h1>
          <p className="text-muted mt-2">A few goals per quarter, and one minute a week to see how they are going. Nothing to keep up with in between.</p>
        </div>

        <Field label="Your name">
          <Input value={name} onChange={(e) => setName(e.target.value)} placeholder="Optional" autoComplete="given-name" />
        </Field>

        <div className="space-y-3">
          <Field label={`One thing you want to move forward in ${label}`}>
            <Input value={own} onChange={(e) => setOwn(e.target.value)} placeholder="Optional, you can add it later" />
          </Field>
          <div className="flex flex-wrap gap-2">
            {GOAL_TEMPLATES.map((t) => {
              const on = selected.includes(t.key);
              return (
                <button
                  key={t.key}
                  type="button"
                  aria-pressed={on}
                  onClick={() => setSelected(on ? selected.filter((x) => x !== t.key) : [...selected, t.key])}
                  className={cn('inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-sm transition', on ? 'border-fg bg-surface-2 font-medium' : 'border-line text-muted hover:text-fg hover:bg-surface-2')}
                >
                  {t.emoji} {t.label}
                  {on && <Check size={14} strokeWidth={3} aria-hidden />}
                </button>
              );
            })}
          </div>
        </div>

        <Button type="submit" variant="primary" size="lg" className="w-full !text-sm" disabled={busy}>
          Start <ArrowRight size={16} />
        </Button>
      </form>
    </div>
  );
}
