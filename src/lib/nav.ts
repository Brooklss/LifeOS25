import {
  Sun, Telescope, Target, CalendarRange, ListChecks, CalendarDays, Timer, Flame, BookOpen,
  ClipboardCheck, HeartPulse, GraduationCap, Brain, Wallet, Trophy, LineChart, Sparkles, Settings,
  type LucideIcon,
} from 'lucide-react';

export interface NavItem {
  to: string;
  label: string;
  icon: LucideIcon;
  keywords?: string;
}

export const NAV: { group: string; items: NavItem[] }[] = [
  { group: '', items: [{ to: '/', label: 'Today', icon: Sun, keywords: 'dashboard home plan day' }] },
  {
    group: 'Plan',
    items: [
      { to: '/vision', label: 'Vision', icon: Telescope, keywords: 'life wheel values ikigai odyssey memento mori theme' },
      { to: '/goals', label: 'Goals', icon: Target, keywords: 'okr key results objectives' },
      { to: '/12wy', label: '12 Week Year', icon: CalendarRange, keywords: 'cycle tactics scorecard execution' },
      { to: '/tasks', label: 'Tasks', icon: ListChecks, keywords: 'todo projects gtd inbox kanban eisenhower' },
      { to: '/calendar', label: 'Calendar', icon: CalendarDays, keywords: 'time blocking schedule ideal week time audit' },
    ],
  },
  {
    group: 'Do',
    items: [
      { to: '/focus', label: 'Focus', icon: Timer, keywords: 'pomodoro deep work timer garden' },
      { to: '/habits', label: 'Habits', icon: Flame, keywords: 'streaks routines quit' },
    ],
  },
  {
    group: 'Reflect',
    items: [
      { to: '/journal', label: 'Journal', icon: BookOpen, keywords: 'mood energy gratitude stoic diary' },
      { to: '/reviews', label: 'Reviews', icon: ClipboardCheck, keywords: 'weekly monthly annual reflection' },
    ],
  },
  {
    group: 'Life',
    items: [
      { to: '/health', label: 'Health', icon: HeartPulse, keywords: 'sleep water workout weight nutrition meditation breath' },
      { to: '/learn', label: 'Learning', icon: GraduationCap, keywords: 'books reading flashcards skills courses' },
      { to: '/notes', label: 'Second Brain', icon: Brain, keywords: 'notes para wiki' },
      { to: '/finance', label: 'Finance', icon: Wallet, keywords: 'money budget expenses savings net worth subscriptions' },
    ],
  },
  {
    group: 'Level Up',
    items: [
      { to: '/character', label: 'Character', icon: Trophy, keywords: 'xp level achievements rewards shop stats' },
      { to: '/insights', label: 'Insights', icon: LineChart, keywords: 'analytics charts correlations wrapped year in review' },
      { to: '/coach', label: 'AI Coach', icon: Sparkles, keywords: 'claude ai assistant chat' },
    ],
  },
  { group: '', items: [{ to: '/settings', label: 'Settings', icon: Settings, keywords: 'theme account export sync' }] },
];

export const ALL_NAV = NAV.flatMap((g) => g.items);
