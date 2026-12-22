import {
  Target, Mountain, ListChecks, SlidersHorizontal, ChartColumn, Sun, Timer,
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

/** Always in the menu. */
export const CORE_NAV: NavItem[] = [
  { to: '/', label: 'Quarter', icon: Target, keywords: 'goals home quarter progress weeks check-in okr' },
  { to: '/life', label: 'Life', icon: Mountain, keywords: 'life goals big long term years dreams' },
  { to: '/tasks', label: 'Tasks', icon: ListChecks, keywords: 'todo projects gtd inbox kanban' },
  { to: '/track', label: 'Track', icon: SlidersHorizontal, keywords: 'log habits weight calories protein sleep water steps custom trackers numbers' },
  { to: '/data', label: 'Data', icon: ChartColumn, keywords: 'analytics charts export csv json backup all data insights' },
];

/** In the menu once it is turned on in Settings. Search finds them either way. */
export const EXTRA_NAV: NavItem[] = [
  { to: '/today', label: 'Today', icon: Sun, keywords: 'day plan dashboard mood shutdown' },
  { to: '/focus', label: 'Focus', icon: Timer, keywords: 'pomodoro deep work study timer' },
  { to: '/calendar', label: 'Calendar', icon: CalendarDays, keywords: 'time blocking schedule ideal week time audit' },
  { to: '/habits', label: 'Habits', icon: Flame, keywords: 'streaks routines quit' },
  { to: '/health', label: 'Health', icon: HeartPulse, keywords: 'sleep water weight nutrition meditation' },
  { to: '/learn', label: 'Learning', icon: GraduationCap, keywords: 'books reading flashcards skills courses' },
  { to: '/notes', label: 'Notes', icon: Brain, keywords: 'notes para wiki second brain' },
  { to: '/journal', label: 'Journal', icon: BookOpen, keywords: 'mood energy gratitude diary' },
  { to: '/finance', label: 'Finance', icon: Wallet, keywords: 'money budget expenses savings net worth subscriptions' },
  { to: '/reviews', label: 'Reviews', icon: ClipboardCheck, keywords: 'weekly monthly quarterly annual reflection' },
  { to: '/12wy', label: '12 Week Year', icon: CalendarRange, keywords: 'cycle tactics scorecard execution' },
  { to: '/vision', label: 'Vision', icon: Telescope, keywords: 'life wheel values ikigai odyssey memento mori' },
  { to: '/insights', label: 'Insights', icon: LineChart, keywords: 'analytics charts correlations' },
  { to: '/coach', label: 'AI Coach', icon: Sparkles, keywords: 'claude ai assistant chat' },
  { to: '/character', label: 'Character', icon: Trophy, keywords: 'xp level achievements rewards shop stats' },
];

export const SETTINGS_NAV: NavItem = { to: '/settings', label: 'Settings', icon: Settings, keywords: 'theme account export sync menu tools' };

export const ALL_NAV: NavItem[] = [...CORE_NAV, ...EXTRA_NAV, SETTINGS_NAV];

/** The tools someone chose to have in the menu, in the usual order. */
export const chosenTools = (tools: string[]) => EXTRA_NAV.filter((t) => tools.includes(t.to));
