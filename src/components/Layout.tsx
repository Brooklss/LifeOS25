import { useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Search, Plus, Cloud, CloudOff, RefreshCw, AlertTriangle, LayoutGrid, Sun, ListChecks, Flame, Timer, HardDrive } from 'lucide-react';
import { NAV, ALL_NAV } from '../lib/nav';
import { useXp } from '../lib/hooks';
import { titleFor } from '../lib/xp';
import { useSyncStatus, syncNow } from '../lib/sync';
import { useTimer } from '../lib/timer';
import { useAuth } from '../lib/auth';
import { emit } from '../lib/bus';
import { cn, fmtClock } from '../lib/utils';
import { formatDistanceToNow } from 'date-fns';
import { Kbd, ProgressBar } from './ui';

function SyncPill() {
  const s = useSyncStatus();
  const { mode } = useAuth();
  const nav = useNavigate();
  if (mode === 'preview')
    return (
      <button onClick={() => nav('/settings')} className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-xl bg-amber-500/15 text-amber-400 border border-amber-500/30" title="Not synced: connect cloud in Settings">
        <HardDrive size={14} /> <span className="hidden sm:inline">Local only</span>
      </button>
    );
  const map = {
    idle: { icon: <Cloud size={14} />, label: 'Synced', cls: 'text-emerald-400' },
    syncing: { icon: <RefreshCw size={14} className="animate-spin" />, label: 'Syncing', cls: 'text-accent' },
    offline: { icon: <CloudOff size={14} />, label: `Offline${s.pending ? ` · ${s.pending}` : ''}`, cls: 'text-amber-400' },
    error: { icon: <AlertTriangle size={14} />, label: 'Sync error', cls: 'text-rose-400' },
    local: { icon: <Cloud size={14} />, label: 'Connecting', cls: 'text-muted' },
  }[s.state];
  return (
    <button
      onClick={() => void syncNow()}
      title={s.error ?? (s.lastSync ? `Last synced ${formatDistanceToNow(s.lastSync)} ago. Click to sync now.` : 'Sync now')}
      className={cn('flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-xl bg-surface-2 border border-line hover:bg-surface-3', map.cls)}
    >
      {map.icon}
      <span className="hidden sm:inline">{map.label}</span>
    </button>
  );
}

function TimerPill() {
  const t = useTimer();
  const nav = useNavigate();
  const loc = useLocation();
  if (!t.running || loc.pathname === '/focus') return null;
  return (
    <button onClick={() => nav('/focus')} className={cn('flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1.5 rounded-xl tabular-nums', t.isFocus ? 'grad-bg' : 'bg-win/15 text-win')}>
      <Timer size={14} /> {fmtClock(t.left)}
    </button>
  );
}

function LevelBadge({ compact }: { compact?: boolean }) {
  const xp = useXp();
  const nav = useNavigate();
  return (
    <button onClick={() => nav('/character')} className="flex items-center gap-2.5 group" title={`${xp.into}/${xp.need} XP to level ${xp.level + 1}`}>
      <div className="relative w-9 h-9 rounded-xl pop-bg flex items-center justify-center font-black text-sm group-hover:scale-105 transition">{xp.level}</div>
      {!compact && (
        <div className="w-28 text-left">
          <div className="flex justify-between text-[10px] text-muted font-medium">
            <span>{titleFor(xp.level)}</span>
            <span className="tabular-nums">{Math.round(xp.pct * 100)}%</span>
          </div>
          <ProgressBar value={xp.pct} height={6} color="var(--xp)" className="mt-1" />
        </div>
      )}
    </button>
  );
}

function Sidebar() {
  const xp = useXp();
  return (
    <aside className="hidden lg:flex flex-col w-60 shrink-0 h-screen sticky top-0 border-r border-line bg-[var(--glass)] backdrop-blur-xl z-20">
      <div className="px-5 pt-5 pb-3 flex items-center gap-2.5">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="w-8 h-8 rounded-xl" />
        <div>
          <div className="font-bold tracking-tight leading-none">LifeOS</div>
          <div className="text-[10px] text-muted mt-0.5">Build the ultimate you</div>
        </div>
      </div>
      <button onClick={() => emit('openPalette', {})} className="mx-3 mb-2 flex items-center gap-2 px-3 py-2 rounded-xl bg-surface-2 border border-line text-sm text-muted hover:text-fg">
        <Search size={15} /> <span className="flex-1 text-left">Search</span> <Kbd>Ctrl K</Kbd>
      </button>
      <nav className="flex-1 overflow-y-auto px-3 pb-3 space-y-3">
        {NAV.map((g, i) => (
          <div key={i}>
            {g.group && <div className="px-3 pt-2 pb-1 text-[10px] font-semibold uppercase tracking-widest text-faint">{g.group}</div>}
            {g.items.map((it) => (
              <NavLink
                key={it.to}
                to={it.to}
                end={it.to === '/'}
                className={({ isActive }) =>
                  cn('relative flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition', isActive ? 'text-fg' : 'text-muted hover:text-fg hover:bg-surface-2')
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl bg-surface-3" transition={{ type: 'spring', damping: 30, stiffness: 400 }} />}
                    <it.icon size={17} className={cn('relative', isActive && 'text-accent')} />
                    <span className="relative">{it.label}</span>
                  </>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="p-3 border-t border-line">
        <div className="flex items-center justify-between px-1">
          <LevelBadge />
        </div>
        <div className="text-[11px] text-muted mt-2 px-1 flex justify-between">
          <span>+{xp.today} XP today</span>
          <span>🪙 {xp.coins}</span>
        </div>
      </div>
    </aside>
  );
}

function TopBar() {
  const loc = useLocation();
  const current = ALL_NAV.find((n) => (n.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(n.to)));
  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 px-4 sm:px-6 h-14 border-b border-line bg-[var(--glass)] backdrop-blur-xl" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="lg:hidden flex items-center gap-2 font-semibold">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="w-7 h-7 rounded-lg" />
        <span>{current?.label ?? 'LifeOS'}</span>
      </div>
      <div className="flex-1" />
      <TimerPill />
      <SyncPill />
      <button onClick={() => emit('openPalette', {})} className="lg:hidden w-9 h-9 rounded-xl flex items-center justify-center text-muted hover:bg-surface-2" aria-label="Search">
        <Search size={18} />
      </button>
      <button onClick={() => emit('openQuickAdd', {})} className="w-9 h-9 rounded-xl grad-bg flex items-center justify-center hover:opacity-90 active:scale-95 transition" aria-label="Quick add" title="Quick add (Q)">
        <Plus size={18} />
      </button>
      <div className="lg:hidden">
        <LevelBadge compact />
      </div>
    </header>
  );
}

function MobileNav() {
  const [more, setMore] = useState(false);
  const tabs = [
    { to: '/', label: 'Today', icon: Sun },
    { to: '/tasks', label: 'Tasks', icon: ListChecks },
    { to: '/habits', label: 'Habits', icon: Flame },
    { to: '/focus', label: 'Focus', icon: Timer },
  ];
  return (
    <>
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-line bg-[var(--glass)] backdrop-blur-xl safe-bottom">
        <div className="grid grid-cols-5 h-16">
          {tabs.map((t) => (
            <NavLink key={t.to} to={t.to} end={t.to === '/'} className={({ isActive }) => cn('flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium', isActive ? 'text-accent' : 'text-muted')}>
              {({ isActive }) => (
                <>
                  <motion.div animate={{ scale: isActive ? 1.15 : 1, y: isActive ? -1 : 0 }}>
                    <t.icon size={21} />
                  </motion.div>
                  {t.label}
                </>
              )}
            </NavLink>
          ))}
          <button onClick={() => setMore(true)} className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-muted">
            <LayoutGrid size={21} /> More
          </button>
        </div>
      </nav>
      <AnimatePresence>
        {more && (
          <motion.div className="lg:hidden fixed inset-0 z-50" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <div className="absolute inset-0 bg-black/60 backdrop-blur-sm" onClick={() => setMore(false)} />
            <motion.div
              initial={{ y: '100%' }}
              animate={{ y: 0 }}
              exit={{ y: '100%' }}
              transition={{ type: 'spring', damping: 30, stiffness: 300 }}
              className="absolute bottom-0 inset-x-0 card !bg-surface !rounded-b-none p-4 pb-8 safe-bottom max-h-[80vh] overflow-y-auto"
            >
              <div className="w-10 h-1 rounded-full bg-surface-3 mx-auto mb-4" />
              <div className="grid grid-cols-4 gap-2">
                {ALL_NAV.map((it) => (
                  <NavLink
                    key={it.to}
                    to={it.to}
                    end={it.to === '/'}
                    onClick={() => setMore(false)}
                    className={({ isActive }) => cn('flex flex-col items-center gap-1.5 p-3 rounded-2xl text-[11px] font-medium text-center', isActive ? 'bg-surface-3 text-fg' : 'bg-surface-2 text-muted')}
                  >
                    <it.icon size={22} />
                    {it.label}
                  </NavLink>
                ))}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </>
  );
}

export function Layout({ children }: { children: ReactNode }) {
  const loc = useLocation();
  return (
    <div className="relative flex min-h-screen">
      <div className="ambient" />
      <Sidebar />
      <div className="relative flex-1 min-w-0 flex flex-col z-10">
        <TopBar />
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-28 lg:pb-10 max-w-[1400px] w-full mx-auto">
          <motion.div key={loc.pathname} initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.18 }}>
            {children}
          </motion.div>
        </main>
      </div>
      <MobileNav />
    </div>
  );
}
