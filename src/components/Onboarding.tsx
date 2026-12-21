import { useState } from 'react';
import { ArrowRight, Check, Plus } from 'lucide-react';
import { useSettings } from '../lib/settings';
import { upsert } from '../lib/store';
import { GOAL_TEMPLATES, makeKRs } from '../lib/goals';
import { quarterKey, quarterBounds, saveTracker } from '../lib/trackers';
import { Button, Input } from './ui';
import { cn } from '../lib/utils';

export function Onboarding() {
  const [, update] = useSettings();
  const [name, setName] = useState('');
  const [selected, setSelected] = useState<string[]>(['bulking', 'scholarship', 'school']);
  const [customGoal, setCustomGoal] = useState('');
  const [busy, setBusy] = useState(false);

  const q = quarterKey();
  const qb = quarterBounds(q);

  const toggle = (key: string) =>
    setSelected((prev) => (prev.includes(key) ? prev.filter((x) => x !== key) : [...prev, key]));

  const finish = async (skip = false) => {
    setBusy(true);
    await update({
      name: name.trim(),
      onboarded: true,
      minimalMode: true,
      showAllNav: false,
      accent: 'mono',
    });

    if (!skip) {
      for (const key of selected) {
        const tpl = GOAL_TEMPLATES.find((t) => t.key === key);
        if (!tpl || !tpl.title) continue;
        const goal = await upsert('goals', {
          title: tpl.title,
          why: tpl.why,
          notes: tpl.notes,
          area: tpl.area,
          horizon: 'quarter',
          period: q,
          deadline: qb.endStr,
          status: 'active',
          keyResults: makeKRs(tpl.keyResults),
        });
        for (const taskTitle of tpl.tasks) {
          await upsert('tasks', { title: taskTitle, status: 'todo', priority: 3, goalId: goal.id, list: 'next' });
        }
        if (tpl.tracker) {
          await saveTracker({ ...tpl.tracker, goalId: goal.id, pinnedToday: true });
        }
      }
      if (customGoal.trim()) {
        await upsert('goals', {
          title: customGoal.trim(),
          area: 'growth',
          horizon: 'quarter',
          period: q,
          deadline: qb.endStr,
          status: 'active',
          keyResults: [],
        });
      }
    }
    setBusy(false);
  };

  return (
    <div className="min-h-screen flex items-center justify-center p-4">
      <div className="w-full max-w-xl card !bg-surface p-6 sm:p-8 space-y-6">
        <div>
          <div className="text-xs uppercase tracking-widest text-muted font-medium">LifeOS · Minimal</div>
          <h1 className="text-2xl sm:text-3xl font-bold tracking-tight mt-1">Start simple</h1>
          <p className="text-sm text-muted mt-1">No bloated setup. Pick what you&apos;re working on for {qb.label} and jump straight in.</p>
        </div>

        <div className="space-y-1.5">
          <label className="text-xs font-medium text-muted uppercase tracking-wide">Your name (optional)</label>
          <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Brook" />
        </div>

        <div className="space-y-2.5">
          <div className="text-xs font-medium text-muted uppercase tracking-wide">Starter goals for {qb.label}</div>
          <div className="grid sm:grid-cols-3 gap-2">
            {GOAL_TEMPLATES.filter((t) => t.key !== 'custom').map((t) => {
              const on = selected.includes(t.key);
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => toggle(t.key)}
                  className={cn(
                    'flex items-center gap-2.5 p-3 rounded-2xl border text-left text-sm transition',
                    on ? 'border-fg bg-surface-3 text-fg' : 'border-line bg-surface-2 text-muted hover:text-fg',
                  )}
                >
                  <span className="text-lg">{t.emoji}</span>
                  <span className="flex-1 font-medium leading-tight">{t.label}</span>
                  {on && <Check size={15} className="text-win shrink-0" />}
                </button>
              );
            })}
          </div>
          <div className="flex gap-2">
            <Input
              value={customGoal}
              onChange={(e) => setCustomGoal(e.target.value)}
              placeholder="+ Add another quarterly goal (optional)"
              className="text-sm"
            />
          </div>
          <p className="text-xs text-faint">You can customize weights, targets, tasks, and custom trackers anytime inside Goals.</p>
        </div>

        <div className="flex items-center justify-between pt-2">
          <Button variant="ghost" disabled={busy} onClick={() => void finish(true)}>
            Skip setup
          </Button>
          <Button variant="primary" disabled={busy} onClick={() => void finish(false)} icon={<Plus size={15} />}>
            Enter LifeOS <ArrowRight size={15} />
          </Button>
        </div>
      </div>
    </div>
  );
}
