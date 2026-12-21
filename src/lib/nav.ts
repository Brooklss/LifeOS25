import {
  Sun, Target, ListChecks, SlidersHorizontal, Timer, Database,
  Telescope, CalendarRange, CalendarDays, Flame, BookOpen, ClipboardCheck,
  HeartPulse, GraduationCap, Brain, Wallet, Trophy, LineChart, Sparkles, Settings,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  keywords?: string;
}

export const CORE_NAV: NavItem[] = [
  { to: '/', label: 'Today', icon: Sun, keywords: 'dashboard home plan day tasks check-in' },
  { to: '/goals', label: 'Goals', icon: Target, keywords: 'quarter okr key results gym bulking scholarship school' },
  { to: '/tasks', label: 'Tasks', icon: ListChecks, keywords: 'todo projects gtd inbox kanban' },
  { to: '/track', label: 'Track', icon: SlidersHorizontal, keywords: 'habits gym workouts weight calories protein custom trackers notes journal' },
  { to: '/focus', label: 'Focus', icon: Timer, keywords: 'pomodoro deep work study timer' },
  { to: '/data', label: 'Data', icon: Database, keywords: 'analytics charts export csv json backup all data insights' },
];

export const EXTRA_NAV: NavItem[] = [
  { to: '/calendar', label: 'Calendar', icon: CalendarDays, keywords: 'time blocking schedule ideal week time audit' },
  { to: '/habits', label: 'Habits', icon: Flame, keywords: 'streaks routines quit' },
  { to: '/health', label: 'Health', icon: HeartPulse, keywords: 'sleep water workout weight nutrition meditation' },
  { to: '/learn', label: 'Learning', icon: GraduationCap, keywords: 'books reading flashcards skills courses' },
  { to: '/notes', label: 'Notes', icon: Brain, keywords: 'notes para wiki second brain' },
  { to: '/journal', label: 'Journal', icon: BookOpen, keywords: 'mood energy gratitude diary' },
  { to: '/finance', label: 'Finance', icon: Wallet, keywords: 'money budget expenses savings net worth subscriptions' },
  { to: '/reviews', label: 'Reviews', icon: ClipboardCheck, keywords: 'weekly monthly quarterly annual reflection' },
  { to: '/12wy', label: '12 Week Year', icon: CalendarRange, keywords: 'cycle tactics scorecard execution' },
  { to: '/vision', label: 'Vision', icon: Telescope, keywords: 'life wheel values ikigai odyssey memento mori' },
  { to: '/coach', label: 'AI Coach', icon: Sparkles, keywords: 'claude ai assistant chat' },
  { to: '/character', label: 'Character', icon: Trophy, keywords: 'xp level achievements rewards shop stats' },
];

export const NAV: { group: string; items: NavItem[] }[] = [
  { group: '', items: CORE_NAV },
  { group: 'More tools', items: EXTRA_NAV },
  { group: '', items: [{ to: '/settings', label: 'Settings', icon: Settings, keywords: 'theme account export sync minimal' }] },
];

export const ALL_NAV: NavItem[] = [
  ...CORE_NAV,
  ...EXTRA_NAV,
  { to: '/insights', label: 'Insights', icon: LineChart, keywords: 'analytics charts correlations' },
  { to: '/settings', label: 'Settings', icon: Settings, keywords: 'theme account export sync minimal' },
];
