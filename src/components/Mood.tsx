import { useState } from 'react';
import { motion } from 'framer-motion';
import { upsert } from '../lib/store';
import { award } from '../lib/xp';
import { toast } from '../lib/bus';
import { Button, Chip, Textarea } from './ui';
import { cn, todayStr } from '../lib/utils';

export const MOODS = [
  { v: 1, emoji: '😞', label: 'Awful', color: '#f43f5e' },
  { v: 2, emoji: '😕', label: 'Bad', color: '#f97316' },
  { v: 3, emoji: '😐', label: 'Meh', color: '#f59e0b' },
  { v: 4, emoji: '🙂', label: 'Good', color: '#84cc16' },
  { v: 5, emoji: '🤩', label: 'Rad', color: '#10b981' },
];
export const moodOf = (v: number) => MOODS[Math.max(0, Math.min(4, Math.round(v) - 1))];

export const EMOTIONS = ['happy', 'grateful', 'calm', 'excited', 'proud', 'motivated', 'loved', 'tired', 'stressed', 'anxious', 'sad', 'angry', 'bored', 'lonely', 'overwhelmed', 'focused'];
export const ACTIVITIES = ['work', 'exercise', 'friends', 'family', 'date', 'reading', 'gaming', 'nature', 'music', 'cooking', 'learning', 'meditation', 'shopping', 'travel', 'social media', 'good sleep', 'bad sleep', 'healthy food', 'junk food', 'alcohol'];

export function MoodCheckin({ compact, onDone }: { compact?: boolean; onDone?: () => void }) {
  const [mood, setMood] = useState<number | null>(null);
  const [energy, setEnergy] = useState(3);
  const [emotions, setEmotions] = useState<string[]>([]);
  const [activities, setActivities] = useState<string[]>([]);
  const [note, setNote] = useState('');

  const save = async () => {
    if (!mood) return;
    await upsert('moods', { date: todayStr(), time: Date.now(), mood, energy, emotions, activities, note: note || undefined });
    await award(3, 'Mood check-in', 'wisdom');
    toast(`Logged: ${moodOf(mood).label} ${moodOf(mood).emoji}`, undefined, 'success');
    setMood(null);
    setEmotions([]);
    setActivities([]);
    setNote('');
    onDone?.();
  };

  return (
    <div className="space-y-4">
      <div className="flex justify-between gap-1">
        {MOODS.map((m) => (
          <motion.button
            key={m.v}
            whileHover={{ scale: 1.15 }}
            whileTap={{ scale: 0.9 }}
            onClick={() => setMood(m.v)}
            className={cn('flex-1 flex flex-col items-center gap-1 py-2 rounded-2xl transition', mood === m.v ? 'bg-surface-3' : 'opacity-70 hover:opacity-100')}
            style={mood === m.v ? { boxShadow: `0 0 0 2px ${m.color}` } : undefined}
          >
            <span className={compact ? 'text-2xl' : 'text-3xl'}>{m.emoji}</span>
            <span className="text-[10px] font-medium text-muted">{m.label}</span>
          </motion.button>
        ))}
      </div>
      {mood && (
        <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} className="space-y-4 overflow-hidden">
          <div>
            <div className="flex justify-between text-xs text-muted mb-1">
              <span>Energy</span>
              <span>{['🪫 Drained', '😴 Low', '🙂 Okay', '⚡ High', '🔥 Charged'][energy - 1]}</span>
            </div>
            <input type="range" min={1} max={5} value={energy} onChange={(e) => setEnergy(Number(e.target.value))} className="w-full" />
          </div>
          <div>
            <div className="text-xs text-muted mb-1.5">Feeling</div>
            <div className="flex flex-wrap gap-1.5">
              {EMOTIONS.map((e) => (
                <Chip key={e} active={emotions.includes(e)} onClick={() => setEmotions(emotions.includes(e) ? emotions.filter((x) => x !== e) : [...emotions, e])}>
                  {e}
                </Chip>
              ))}
            </div>
          </div>
          {!compact && (
            <div>
              <div className="text-xs text-muted mb-1.5">What have you been up to?</div>
              <div className="flex flex-wrap gap-1.5">
                {ACTIVITIES.map((e) => (
                  <Chip key={e} active={activities.includes(e)} onClick={() => setActivities(activities.includes(e) ? activities.filter((x) => x !== e) : [...activities, e])}>
                    {e}
                  </Chip>
                ))}
              </div>
            </div>
          )}
          <Textarea value={note} onChange={(e) => setNote(e.target.value)} placeholder="Quick note (optional)" rows={2} />
          <Button variant="primary" className="w-full" onClick={() => void save()}>
            Save check-in
          </Button>
        </motion.div>
      )}
    </div>
  );
}
