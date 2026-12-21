import { useState, type ReactNode } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Search, Plus, Cloud, CloudOff, RefreshCw, AlertTriangle, LayoutGrid,
  Sun, Target, SlidersHorizontal, Database, Timer, HardDrive, Settings, ChevronDown, ListChecks,
} from 'lucide-react';
import { CORE_NAV, EXTRA_NAV, ALL_NAV } from '../lib/nav';
import { useXp } from '../lib/hooks';
import { titleFor } from '../lib/xp';
import { useSettings } from '../lib/settings';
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
      <button onClick={() => nav('/settings')} className="flex items-center gap-1.5 text-xs px-2.5 py-1.5 rounded-xl bg-surface-2 text-muted border border-line hover:text-fg" title="Not synced: connect cloud in Settings">
        <HardDrive size={13} /> <span className="hidden sm:inline">Local</span>
      </button>
    );
  const map = {
    idle: { icon: <Cloud size={13} />, label: 'Synced', cls: 'text-emerald-400' },
    syncing: { icon: <RefreshCw size={13} className="animate-spin" />, label: 'Syncing', cls: 'text-fg' },
    offline: { icon: <CloudOff size={13} />, label: `Offline${s.pending ? ` · ${s.pending}` : ''}`, cls: 'text-amber-400' },
    error: { icon: <AlertTriangle size={13} />, label: 'Sync error', cls: 'text-rose-400' },
    local: { icon: <Cloud size={13} />, label: 'Local', cls: 'text-muted' },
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

function SidebarLink({ to, icon: Icon, label }: { to: string; icon: typeof Sun; label: string }) {
  return (
    <NavLink
      to={to}
      end={to === '/'}
      className={({ isActive }) =>
        cn('relative flex items-center gap-3 px-3 py-2 rounded-xl text-sm font-medium transition', isActive ? 'text-fg' : 'text-muted hover:text-fg hover:bg-surface-2')
      }
    >
      {({ isActive }) => (
        <>
          {isActive && <motion.span layoutId="nav-active" className="absolute inset-0 rounded-xl bg-surface-3" transition={{ type: 'spring', damping: 30, stiffness: 400 }} />}
          <Icon size={17} className={cn('relative', isActive && 'text-accent')} />
          <span className="relative">{label}</span>
        </>
      )}
    </NavLink>
  );
}

function Sidebar() {
  const [s] = useSettings();
  const xp = useXp();
  const loc = useLocation();
  const onExtraRoute = EXTRA_NAV.some((e) => loc.pathname.startsWith(e.to));
  const [moreOpen, setMoreOpen] = useState(onExtraRoute);
  const showExtras = s.showAllNav || moreOpen;

  return (
    <aside className="hidden lg:flex flex-col w-56 shrink-0 h-screen sticky top-0 border-r border-line bg-bg z-20">
      <div className="px-5 pt-5 pb-4 flex items-center gap-2.5">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="w-7 h-7 rounded-lg" />
        <div className="font-bold tracking-tight">LifeOS</div>
      </div>

      <button onClick={() => emit('openPalette', {})} className="mx-3 mb-3 flex items-center gap-2 px-3 py-2 rounded-xl bg-surface border border-line text-xs text-muted hover:text-fg">
        <Search size={14} /> <span className="flex-1 text-left">Search</span> <Kbd>Ctrl K</Kbd>
      </button>

      <nav className="flex-1 overflow-y-auto px-3 pb-3 space-y-1">
        {CORE_NAV.map((it) => (
          <SidebarLink key={it.to} to={it.to} icon={it.icon} label={it.label} />
        ))}

        <div className="pt-3">
          {!s.showAllNav && (
            <button
              onClick={() => setMoreOpen((v) => !v)}
              className="w-full flex items-center gap-2 px-3 py-2 rounded-xl text-xs font-medium text-faint hover:text-muted transition"
            >
              <ChevronDown size={14} className={cn('transition-transform', showExtras && 'rotate-180')} />
              <span>More tools</span>
            </button>
          )}
          {showExtras && (
            <div className="mt-1 space-y-0.5">
              {EXTRA_NAV.filter((it) => !s.minimalMode || it.to !== '/character').map((it) => (
                <SidebarLink key={it.to} to={it.to} icon={it.icon} label={it.label} />
              ))}
            </div>
          )}
        </div>
      </nav>

      <div className="p-3 border-t border-line space-y-2">
        <SidebarLink to="/settings" icon={Settings} label="Settings" />
        {!s.minimalMode && (
          <div className="pt-2 border-t border-line">
            <div className="flex items-center justify-between px-1">
              <LevelBadge />
            </div>
            <div className="text-[11px] text-muted mt-2 px-1 flex justify-between">
              <span>+{xp.today} XP today</span>
              <span>🪙 {xp.coins}</span>
            </div>
          </div>
        )}
      </div>
    </aside>
  );
}

function TopBar() {
  const [s] = useSettings();
  const loc = useLocation();
  const nav = useNavigate();
  const current = ALL_NAV.find((n) => (n.to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(n.to)));
  return (
    <header className="sticky top-0 z-30 flex items-center gap-2 px-4 sm:px-6 h-13 border-b border-line bg-bg/90 backdrop-blur-md" style={{ paddingTop: 'env(safe-area-inset-top)' }}>
      <div className="lg:hidden flex items-center gap-2 font-semibold text-sm">
        <img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="w-6 h-6 rounded-lg" />
        <span>{current?.label ?? 'LifeOS'}</span>
      </div>
      <div className="flex-1" />
      <TimerPill />
      <SyncPill />
      <button onClick={() => emit('openPalette', {})} className="lg:hidden w-8 h-8 rounded-xl flex items-center justify-center text-muted hover:bg-surface-2" aria-label="Search">
        <Search size={17} />
      </button>
      <button onClick={() => nav('/settings')} className="lg:hidden w-8 h-8 rounded-xl flex items-center justify-center text-muted hover:bg-surface-2" aria-label="Settings">
        <Settings size={17} />
      </button>
      <button onClick={() => emit('openQuickAdd', {})} className="w-8 h-8 rounded-xl grad-bg flex items-center justify-center hover:opacity-90 active:scale-95 transition" aria-label="Quick add" title="Quick add (Q)">
        <Plus size={17} />
      </button>
      {!s.minimalMode && (
        <div className="lg:hidden">
          <LevelBadge compact />
        </div>
      )}
    </header>
  );
}

function MobileNav() {
  const [s] = useSettings();
  const [more, setMore] = useState(false);
  const tabs = [
    { to: '/', label: 'Today', icon: Sun },
    { to: '/goals', label: 'Goals', icon: Target },
    { to: '/track', label: 'Track', icon: SlidersHorizontal },
    { to: '/data', label: 'Data', icon: Database },
  ];
  const sheetItems = [
    { to: '/tasks', label: 'Tasks', icon: ListChecks },
    { to: '/focus', label: 'Focus', icon: Timer },
    ...EXTRA_NAV.filter((it) => !s.minimalMode || it.to !== '/character'),
    { to: '/settings', label: 'Settings', icon: Settings },
  ];

  return (
    <>
      <nav className="lg:hidden fixed bottom-0 inset-x-0 z-40 border-t border-line bg-bg/95 backdrop-blur-md safe-bottom">
        <div className="grid grid-cols-5 h-15">
          {tabs.map((t) => (
            <NavLink key={t.to} to={t.to} end={t.to === '/'} className={({ isActive }) => cn('flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium', isActive ? 'text-accent' : 'text-muted')}>
              {({ isActive }) => (
                <>
                  <t.icon size={20} strokeWidth={isActive ? 2.3 : 1.8} />
                  {t.label}
                </>
              )}
            </NavLink>
          ))}
          <button onClick={() => setMore(true)} className="flex flex-col items-center justify-center gap-0.5 text-[10px] font-medium text-muted">
            <LayoutGrid size={20} strokeWidth={1.8} /> More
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
                {sheetItems.map((it) => (
                  <NavLink
                    key={it.to}
                    to={it.to}
                    end={it.to === '/'}
                    onClick={() => setMore(false)}
                    className={({ isActive }) => cn('flex flex-col items-center gap-1.5 p-3 rounded-2xl text-[11px] font-medium text-center', isActive ? 'bg-surface-3 text-fg' : 'bg-surface-2 text-muted')}
                  >
                    <it.icon size={20} />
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
        <main className="flex-1 px-4 sm:px-6 lg:px-8 py-5 sm:py-7 pb-24 lg:pb-10 max-w-[1200px] w-full mx-auto">
          <motion.div key={loc.pathname} initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.15 }}>
            {children}
          </motion.div>
        </main>
      </div>
      <MobileNav />
    </div>
  );
}
