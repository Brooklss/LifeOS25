import { useState } from 'react';
import { motion } from 'framer-motion';
import { format } from 'date-fns';
import { Swords, Plus, Trash2, Coins, Lock } from 'lucide-react';
import { RadarChart, PolarGrid, PolarAngleAxis, Radar, ResponsiveContainer } from 'recharts';
import { useCol, upsert, remove } from '../lib/store';
import { useXp } from '../lib/hooks';
import { useSettings } from '../lib/settings';
import { STATS, titleFor, levelInfo, TITLES } from '../lib/xp';
import { ACHIEVEMENTS } from '../lib/achievements';
import { confetti } from '../lib/confetti';
import { sfx } from '../lib/audio';
import { toast } from '../lib/bus';
import { cn, todayStr } from '../lib/utils';
import { Card, PageHeader, Tabs, Button, Input, Modal, Empty, ProgressBar, Section, EmojiPicker, AnimatedNumber } from '../components/ui';
import type { StatKey } from '../lib/types';

const TIER: Record<string, { color: string; label: string }> = {
  bronze: { color: '#cd7f32', label: 'Bronze' },
  silver: { color: '#c0c0c0', label: 'Silver' },
  gold: { color: '#facc15', label: 'Gold' },
  legendary: { color: '#d946ef', label: 'Legendary' },
};
const REWARD_ICONS = ['🍕', '🎮', '🎬', '☕', '🍦', '🛍️', '📱', '🎧', '🏖️', '💆', '🍫', '🎟️', '📚', '🍣', '😴', '🎁'];
const REWARD_IDEAS = [
  { title: 'Guilt-free gaming hour', cost: 50, icon: '🎮' },
  { title: 'Fancy coffee', cost: 30, icon: '☕' },
  { title: 'Movie night', cost: 80, icon: '🎬' },
  { title: 'Cheat meal', cost: 120, icon: '🍕' },
  { title: 'Buy that thing', cost: 500, icon: '🛍️' },
  { title: 'Lazy morning', cost: 150, icon: '😴' },
];

export default function Character() {
  const [tab, setTab] = useState<'stats' | 'achievements' | 'shop' | 'log'>('stats');
  const xp = useXp();
  const [s] = useSettings();
  return (
    <div className="space-y-5">
      <PageHeader icon={<Swords size={20} />} title="Character" subtitle="Your life is the game. Level up every stat." />
      <Card className="relative overflow-hidden !p-6">
                <div className="relative flex flex-col sm:flex-row items-center gap-6">
          <motion.div initial={{ scale: 0.8, rotate: -10 }} animate={{ scale: 1, rotate: 0 }} className="w-28 h-28 rounded-3xl pop-bg pop-glow flex flex-col items-center justify-center">
            <div className="text-[11px] uppercase tracking-widest opacity-80">Level</div>
            <div className="text-5xl font-black leading-none">{xp.level}</div>
          </motion.div>
          <div className="flex-1 w-full text-center sm:text-left">
            <div className="text-sm text-muted">{s.name || 'Hero'}</div>
            <div className="text-3xl font-black">{titleFor(xp.level)}</div>
            <div className="mt-3">
              <ProgressBar value={xp.pct} height={12} color="var(--xp)" glow />
              <div className="flex justify-between text-xs text-muted mt-1">
                <span>
                  {xp.into.toLocaleString()} / {xp.need.toLocaleString()} XP
                </span>
                <span>{(xp.need - xp.into).toLocaleString()} to level {xp.level + 1}</span>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-3 sm:grid-cols-1 gap-3 text-center sm:text-right">
            <div>
              <div className="text-2xl font-black">
                <AnimatedNumber value={xp.total} />
              </div>
              <div className="text-[11px] text-muted uppercase">total XP</div>
            </div>
            <div>
              <div className="text-2xl font-black text-amber-400">
                🪙 <AnimatedNumber value={xp.coins} />
              </div>
              <div className="text-[11px] text-muted uppercase">coins</div>
            </div>
            <div>
              <div className="text-2xl font-black text-emerald-400">+{xp.today}</div>
              <div className="text-[11px] text-muted uppercase">today</div>
            </div>
          </div>
        </div>
      </Card>
      <Tabs
        value={tab}
        onChange={setTab}
        tabs={[
          { key: 'stats', label: 'Stats' },
          { key: 'achievements', label: 'Achievements' },
          { key: 'shop', label: 'Reward shop' },
          { key: 'log', label: 'XP log' },
        ]}
      />
      {tab === 'stats' && <StatsTab byStat={xp.byStat} level={xp.level} />}
      {tab === 'achievements' && <AchievementsTab />}
      {tab === 'shop' && <Shop coins={xp.coins} />}
      {tab === 'log' && <XpLog />}
    </div>
  );
}

function StatsTab({ byStat, level }: { byStat: Partial<Record<StatKey, number>>; level: number }) {
  const data = (Object.keys(STATS) as StatKey[]).map((k) => ({ stat: STATS[k].label, value: levelInfo(byStat[k] ?? 0).level + levelInfo(byStat[k] ?? 0).pct }));
  return (
    <div className="grid lg:grid-cols-2 gap-5">
      <Card>
        <div className="h-80">
          <ResponsiveContainer>
            <RadarChart data={data} outerRadius="75%">
              <PolarGrid stroke="var(--line)" />
              <PolarAngleAxis dataKey="stat" tick={{ fill: 'var(--muted)', fontSize: 12 }} />
              <Radar dataKey="value" stroke="var(--fg)" fill="var(--fg)" fillOpacity={0.12} strokeWidth={1.5} />
            </RadarChart>
          </ResponsiveContainer>
        </div>
      </Card>
      <div className="space-y-3">
        {(Object.keys(STATS) as StatKey[]).map((k) => {
          const info = levelInfo(byStat[k] ?? 0);
          return (
            <Card key={k} className="!p-4">
              <div className="flex items-center gap-3">
                <span className="text-2xl">{STATS[k].emoji}</span>
                <div className="flex-1">
                  <div className="flex justify-between">
                    <span className="font-semibold">{STATS[k].label}</span>
                    <span className="text-sm font-bold" style={{ color: STATS[k].color }}>
                      Lv {info.level}
                    </span>
                  </div>
                  <ProgressBar value={info.pct} color={STATS[k].color} height={6} className="mt-1.5" />
                  <div className="text-[11px] text-muted mt-1">{STATS[k].hint}</div>
                </div>
              </div>
            </Card>
          );
        })}
        <Card className="!p-4">
          <div className="text-xs font-semibold text-muted uppercase tracking-wider mb-2">Title path</div>
          <div className="flex flex-wrap gap-1.5">
            {TITLES.map((t, i) => {
              const at = i * 3 + 1;
              return (
                <span key={t} className={cn('px-2 py-1 rounded-lg text-xs', level >= at ? 'pop-bg' : 'bg-surface-2 text-faint')}>
                  {t} <span className="opacity-60">L{at}</span>
                </span>
              );
            })}
          </div>
        </Card>
      </div>
    </div>
  );
}

function AchievementsTab() {
  const unlocked = useCol('achievements');
  const map = Object.fromEntries(unlocked.map((a) => [a.key, a.unlockedAt]));
  const count = ACHIEVEMENTS.filter((a) => map[a.key]).length;
  return (
    <div className="space-y-4">
      <div className="flex items-center gap-4">
        <div className="text-3xl font-black pop-text">
          {count}/{ACHIEVEMENTS.length}
        </div>
        <ProgressBar value={count / ACHIEVEMENTS.length} className="flex-1" color="var(--xp)" glow />
      </div>
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3">
        {ACHIEVEMENTS.map((a) => {
          const at = map[a.key];
          const t = TIER[a.tier];
          return (
            <motion.div key={a.key} whileHover={{ y: -3 }} className={cn('card !p-4 text-center relative overflow-hidden', !at && 'opacity-50 grayscale')} style={at ? { boxShadow: `0 0 0 1px ${t.color}55, 0 8px 30px -10px ${t.color}66` } : undefined}>
              <div className="text-4xl mb-2">{at ? a.icon : <Lock className="mx-auto text-faint" size={34} />}</div>
              <div className="font-bold text-sm">{a.title}</div>
              <div className="text-[11px] text-muted mt-0.5">{a.description}</div>
              <div className="text-[10px] mt-2 font-semibold uppercase tracking-wider" style={{ color: t.color }}>
                {t.label}
                {at ? ` · ${format(at, 'MMM d')}` : ''}
              </div>
            </motion.div>
          );
        })}
      </div>
    </div>
  );
}

function Shop({ coins }: { coins: number }) {
  const rewards = useCol('rewards');
  const redemptions = useCol('redemptions');
  const [editing, setEditing] = useState<{ id?: string; title: string; cost: number; icon: string } | null>(null);
  const buy = async (r: (typeof rewards)[number]) => {
    if (coins < r.cost) return toast('Not enough coins', `You need ${r.cost - coins} more. Go earn them! 💪`, 'error');
    await upsert('redemptions', { rewardId: r.id, title: r.title, cost: r.cost, date: todayStr() });
    sfx.levelUp();
    confetti(1.5);
    toast(`Enjoy: ${r.title} ${r.icon}`, 'You earned it.', 'success');
  };
  return (
    <div className="space-y-5">
      <Card className="flex items-center gap-4 !py-4">
        <Coins className="text-amber-400" size={28} />
        <div className="flex-1">
          <div className="font-semibold">
            You have <span className="text-amber-400">{coins} coins</span>
          </div>
          <div className="text-xs text-muted">Earn 1 coin for every 2 XP. Spend them on real-life rewards you set yourself, guilt-free.</div>
        </div>
        <Button variant="primary" icon={<Plus size={15} />} onClick={() => setEditing({ title: '', cost: 100, icon: '🎁' })}>
          Reward
        </Button>
      </Card>
      {rewards.length ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4">
          {rewards
            .sort((a, b) => a.cost - b.cost)
            .map((r) => {
              const can = coins >= r.cost;
              return (
                <Card key={r.id} className="!p-4 text-center group relative">
                  <button className="absolute top-2 right-2 opacity-0 group-hover:opacity-100 text-xs text-muted" onClick={() => setEditing(r)}>
                    Edit
                  </button>
                  <div className="text-5xl my-2">{r.icon}</div>
                  <div className="font-semibold text-sm">{r.title}</div>
                  <Button size="sm" variant={can ? 'primary' : 'secondary'} className="mt-3 w-full" onClick={() => void buy(r)}>
                    🪙 {r.cost}
                  </Button>
                  {!can && <ProgressBar value={coins / r.cost} height={3} className="mt-2" />}
                </Card>
              );
            })}
        </div>
      ) : (
        <Card>
          <Empty icon="🎁" title="Stock your reward shop" body="Pair hard work with things you love. Pick a few to start:" />
          <div className="flex flex-wrap gap-2 justify-center">
            {REWARD_IDEAS.map((r) => (
              <Button key={r.title} size="sm" onClick={() => void upsert('rewards', r)}>
                {r.icon} {r.title} · {r.cost}
              </Button>
            ))}
          </div>
        </Card>
      )}
      {redemptions.length > 0 && (
        <Card className="!p-3">
          <Section title="Redeemed">
            {[...redemptions]
              .sort((a, b) => b.createdAt - a.createdAt)
              .slice(0, 15)
              .map((r) => (
                <div key={r.id} className="flex justify-between text-sm px-1 py-1">
                  <span>{r.title}</span>
                  <span className="text-muted">
                    −{r.cost} · {r.date}
                  </span>
                </div>
              ))}
          </Section>
        </Card>
      )}
      <Modal
        open={!!editing}
        onClose={() => setEditing(null)}
        title={editing?.id ? 'Edit reward' : 'New reward'}
        footer={
          <>
            {editing?.id && (
              <Button
                variant="danger"
                icon={<Trash2 size={15} />}
                onClick={() => {
                  void remove('rewards', editing.id!);
                  setEditing(null);
                }}
              />
            )}
            <div className="flex-1" />
            <Button
              variant="primary"
              onClick={async () => {
                if (!editing?.title.trim()) return;
                await upsert('rewards', editing);
                setEditing(null);
              }}
            >
              Save
            </Button>
          </>
        }
      >
        {editing && (
          <div className="space-y-3">
            <Input autoFocus value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })} placeholder="Reward" />
            <Input type="number" value={editing.cost} onChange={(e) => setEditing({ ...editing, cost: Number(e.target.value) })} placeholder="Cost in coins" />
            <EmojiPicker emojis={REWARD_ICONS} value={editing.icon} onChange={(icon) => setEditing({ ...editing, icon })} />
          </div>
        )}
      </Modal>
    </div>
  );
}

function XpLog() {
  const events = useCol('xpEvents');
  const list = [...events].sort((a, b) => b.createdAt - a.createdAt).slice(0, 100);
  return (
    <Card className="!p-2">
      {list.map((e) => (
        <div key={e.id} className="flex items-center gap-3 px-3 py-2 text-sm">
          <span>{STATS[e.stat]?.emoji}</span>
          <span className="flex-1 truncate">{e.reason}</span>
          <span className="text-xs text-muted">{format(e.createdAt, 'MMM d, HH:mm')}</span>
          <span className={cn('font-bold tabular-nums w-12 text-right', e.amount >= 0 ? 'text-emerald-400' : 'text-rose-400')}>
            {e.amount >= 0 ? '+' : ''}
            {e.amount}
          </span>
        </div>
      ))}
      {!list.length && <Empty icon="✨" title="No XP yet" body="Complete tasks, habits, and focus sessions to earn XP." />}
    </Card>
  );
}
