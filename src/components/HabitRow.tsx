import { motion } from 'framer-motion';
import { Minus, Plus, AlertTriangle } from 'lucide-react';
import { CheckCircle } from './ui';
import { setHabitValue, toggleHabit } from '../lib/actions';
import { currentStreak, missedYesterday, target, type LogMap } from '../lib/habits';
import { getSettings } from '../lib/settings';
import { cn, todayStr } from '../lib/utils';
import type { Habit } from '../lib/types';

export function HabitRow({ habit, logs, onOpen, date = todayStr() }: { habit: Habit; logs: LogMap; onOpen?: () => void; date?: string }) {
  const v = logs[date] ?? 0;
  const tgt = target(habit);
  const done = v >= tgt;
  const streak = currentStreak(habit, logs);
  const calm = getSettings().minimalMode; // streaks and nudges belong to game mode
  const warn = !calm && date === todayStr() && missedYesterday(habit, logs);
  return (
    <motion.div
      layout
      onClick={onOpen}
      className={cn('relative flex items-center gap-3 p-3 rounded-2xl border transition cursor-pointer overflow-hidden', done ? 'border-transparent' : 'border-line bg-surface-2/50 hover:bg-surface-2')}
      style={done ? { background: `color-mix(in srgb, ${habit.color} 14%, transparent)` } : undefined}
    >
      {tgt > 1 && (
        <motion.div className="absolute inset-y-0 left-0 bg-fg opacity-[0.06]" initial={false} animate={{ width: `${Math.min(1, v / tgt) * 100}%` }} />
      )}
      <div className="relative w-10 h-10 rounded-xl bg-surface-3 flex items-center justify-center text-xl shrink-0">
        {habit.icon}
      </div>
      <div className="relative flex-1 min-w-0">
        <div className={cn('font-medium text-sm truncate', done && 'opacity-80')}>{habit.name}</div>
        <div className="flex items-center gap-2 text-[11px] text-muted">
          {streak > 0 && !calm && (
            <span className="flex items-center gap-0.5 font-semibold" style={{ color: streak >= 3 ? 'var(--streak)' : undefined }}>
              <span className={cn(streak >= 3 && 'flame')}>🔥</span>
              {streak}
              {habit.frequency === 'weekly' ? 'w' : 'd'}
            </span>
          )}
          {tgt > 1 && (
            <span className="tabular-nums">
              {v}/{tgt} {habit.unit}
            </span>
          )}
          {warn && (
            <span className="flex items-center gap-1 text-danger font-medium">
              <AlertTriangle size={11} /> Never miss twice
            </span>
          )}
          {!warn && !done && habit.twoMinute && <span className="truncate">2-min: {habit.twoMinute}</span>}
        </div>
      </div>
      {tgt > 1 && !done ? (
        <div className="relative flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
          <button className="w-8 h-8 rounded-lg bg-surface-3 flex items-center justify-center active:scale-90" onClick={() => void setHabitValue(habit, date, v - 1)} aria-label="Decrease">
            <Minus size={14} />
          </button>
          <button className="w-8 h-8 rounded-lg grad-bg flex items-center justify-center active:scale-90" onClick={() => void setHabitValue(habit, date, v + 1)} aria-label="Increase">
            <Plus size={14} />
          </button>
        </div>
      ) : (
        <div className="relative">
          <CheckCircle checked={done} color={habit.color} size={30} onClick={() => void toggleHabit(habit, date)} partial={tgt > 1 ? v / tgt : undefined} />
        </div>
      )}
    </motion.div>
  );
}
