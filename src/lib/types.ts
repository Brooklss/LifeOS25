// Every stored item shares these sync fields.
export interface Base {
  id: string;
  createdAt: number;
  updatedAt: number;
  deleted?: 0 | 1;
  dirty?: 0 | 1;
}

export type Priority = 1 | 2 | 3 | 4;
export type StatKey = 'strength' | 'intellect' | 'wisdom' | 'discipline' | 'focus' | 'wealth' | 'charisma';

export interface Task extends Base {
  title: string;
  notes?: string;
  projectId?: string;
  goalId?: string;
  parentId?: string;
  status: 'todo' | 'doing' | 'done';
  priority: Priority;
  due?: string; // yyyy-MM-dd
  dueTime?: string; // HH:mm
  tags?: string[];
  context?: string;
  estimate?: number; // minutes
  actual?: number; // minutes
  recurrence?: string; // daily | weekdays | weekly:1,3 | monthly | every:3
  list?: 'inbox' | 'next' | 'someday' | 'waiting';
  waitingFor?: string;
  urgent?: boolean;
  important?: boolean;
  frog?: boolean;
  mit?: string; // date this task is a Most Important Task
  order?: number;
  completedAt?: number;
  completions?: number;
}

export interface Project extends Base {
  name: string;
  color: string;
  icon?: string;
  goalId?: string;
  area?: string;
  status: 'active' | 'paused' | 'done';
  description?: string;
  template?: boolean;
}

export type KeyResultSource =
  | 'manual'
  | 'tasks'
  | 'focusHours'
  | 'workouts'
  | 'metric:weight'
  | 'metric:calories'
  | 'metric:protein'
  | `habit:${string}`
  | `tracker:${string}`;

export interface KeyResult {
  id: string;
  title: string;
  start?: number;
  current: number;
  target: number;
  unit?: string;
  source?: KeyResultSource;
  base?: number; // counted in earlier quarters, added to what this quarter counts
}

/** How a goal shows its progress. Goals made before this existed have none: see goalMethod(). */
export type GoalMethod = 'steps' | 'number' | 'rhythm' | 'feeling';
export type RhythmSource = 'manual' | 'focus' | `habit:${string}` | `tracker:${string}`;

export interface Goal extends Base {
  title: string;
  description?: string;
  why?: string;
  notes?: string;
  area: string;
  horizon: '10y' | '3y' | '1y' | 'quarter' | 'month';
  period?: string; // e.g. 2026-Q4
  parentId?: string;
  status: 'active' | 'done' | 'dropped' | 'carried'; // carried = continued in a later quarter
  deadline?: string;
  method?: GoalMethod;
  keyResults?: KeyResult[];
  rhythm?: { perWeek: number; source?: RhythmSource };
  progress?: number; // manual 0-100 when no KRs
  color?: string;
  carriedFrom?: string; // the goal this one continues
  final?: { pct: number; words: string; total?: number }; // how it stood when it was carried on
  closedAt?: number;
}

/** What was said about one goal in one week. Lives in the docs collection. */
export interface Checkin extends Base {
  docType: 'checkin';
  goalId: string;
  week: string; // Monday, yyyy-MM-dd
  value?: number; // rhythm: times that week, feeling: 1..5
  values?: Record<string, number>; // number goals: target id -> value
  note?: string;
}

/** The week as a whole: the check-in itself and a few numbers about it. Lives in the docs collection. */
export interface WeekLog extends Base {
  docType: 'week';
  week: string; // Monday, yyyy-MM-dd
  done?: boolean;
  doneAt?: number;
  mood?: number; // 1..5
  energy?: number; // 1..5
  sleep?: number; // hours a night
  note?: string;
}

/** Did a life goal come closer in a quarter? Lives in the docs collection. */
export interface LifeMark extends Base {
  docType: 'lifemark';
  goalId: string;
  quarter: string; // 2026-Q4
  value: -1 | 0 | 1;
}

export interface Cycle extends Base {
  name: string;
  startDate: string; // monday yyyy-MM-dd
  vision?: string;
  goals: { id: string; title: string; lag?: string; area?: string }[];
  status: 'active' | 'done';
  week13?: string; // week 13 reflection
  checkins?: Record<string, string>; // week -> accountability notes
}

export interface Tactic extends Base {
  cycleId: string;
  goalId: string; // cycle goal id
  title: string;
  weeks: number[]; // 1..12 scheduled
  doneWeeks: number[];
  lead?: boolean;
}

export interface Habit extends Base {
  name: string;
  icon: string;
  color: string;
  kind: 'build' | 'quit';
  identity?: string;
  stackAfter?: string;
  twoMinute?: string;
  frequency: 'daily' | 'days' | 'weekly';
  days?: number[]; // 0..6 for 'days'
  timesPerWeek?: number;
  target?: number;
  unit?: string;
  stat?: StatKey;
  timeOfDay?: 'morning' | 'afternoon' | 'evening' | 'anytime';
  reminder?: string;
  archived?: boolean;
  order?: number;
  startDate?: string; // quit habits
}

export interface HabitLog extends Base {
  habitId: string;
  date: string;
  value: number; // count done; for quit habits 1 = slip
}

export interface RoutineStep {
  id: string;
  title: string;
  minutes: number;
}

export interface Routine extends Base {
  name: string;
  icon: string;
  timeOfDay: 'morning' | 'evening' | 'anytime';
  steps: RoutineStep[];
  runs?: string[]; // dates completed
}

export interface FocusSession extends Base {
  start: number;
  end: number;
  minutes: number;
  mode: string;
  taskId?: string;
  goalId?: string;
  completed: boolean;
  flow?: number;
  note?: string;
  distractions?: string[];
  plant?: string;
}

export interface CalEvent extends Base {
  title: string;
  start: string; // ISO local yyyy-MM-ddTHH:mm
  end: string;
  color?: string;
  block?: 'strategic' | 'buffer' | 'breakout' | 'normal';
  category?: string;
  taskId?: string;
  source?: 'ics' | 'auto' | 'manual';
  done?: boolean;
}

export interface IdealBlock extends Base {
  day: number; // 0..6
  start: string; // HH:mm
  end: string;
  title: string;
  category: string;
}

export interface TimeLog extends Base {
  date: string;
  start: string;
  end: string;
  minutes: number;
  category: string;
  note?: string;
}

export interface JournalEntry extends Base {
  date: string;
  type: 'free' | 'fiveminute' | 'stoic';
  content?: string;
  fields?: Record<string, string>;
  title?: string;
}

export interface Mood extends Base {
  date: string;
  time: number;
  mood: number; // 1..5
  energy: number; // 1..5
  emotions: string[];
  activities: string[];
  note?: string;
}

export interface EnergyLog extends Base {
  date: string;
  activity: string;
  effect: 'energizer' | 'drainer';
  category: 'play' | 'power' | 'people' | 'other';
  level: number; // 1..5
}

export interface Review extends Base {
  type: 'daily' | 'weekly' | 'monthly' | 'quarterly' | 'annual';
  period: string;
  answers: Record<string, string>;
  rating?: number;
}

export interface LifeWheel extends Base {
  date: string;
  scores: Record<string, number>;
}

export interface SleepLog extends Base {
  date: string; // wake date
  hours: number;
  bed?: string; // HH:mm, when it was logged with times
  wake?: string;
  quality?: number; // 1..5
}

export type BuiltinMetricType = 'water' | 'steps' | 'weight' | 'calories' | 'protein';
export type MetricType = BuiltinMetricType | (string & {});

export interface Metric extends Base {
  date: string;
  type: MetricType;
  value: number;
  note?: string;
}

export interface TrackerDef extends Base {
  docType: 'tracker';
  name: string;
  icon?: string;
  unit?: string;
  kind: 'number' | 'delta' | 'check' | 'rating';
  target?: number;
  goalId?: string;
  area?: string;
  pinnedToday?: boolean;
  archived?: boolean;
  order?: number;
}

export interface WorkoutSet {
  reps: number;
  weight: number;
}
export interface Workout extends Base {
  date: string;
  name: string;
  minutes?: number;
  exercises: { id: string; name: string; sets: WorkoutSet[] }[];
  note?: string;
}

export interface Meditation extends Base {
  date: string;
  minutes: number;
  type: string;
}

export interface Book extends Base {
  title: string;
  author?: string;
  totalPages: number;
  currentPage: number;
  status: 'want' | 'reading' | 'done';
  rating?: number;
  startedAt?: string;
  finishedAt?: string;
  color: string;
  highlights?: { id: string; text: string; page?: number }[];
  notes?: string;
  pageLog?: { date: string; pages: number }[];
}

export interface Deck extends Base {
  name: string;
  color: string;
}

export interface Card extends Base {
  deckId: string;
  front: string;
  back: string;
  ease: number;
  interval: number;
  reps: number;
  lapses: number;
  due: string;
}

export interface Skill extends Base {
  name: string;
  goalHours: number;
  color: string;
  icon?: string;
}

export interface SkillLog extends Base {
  skillId: string;
  date: string;
  minutes: number;
  note?: string;
}

export interface Course extends Base {
  title: string;
  platform?: string;
  url?: string;
  totalLessons: number;
  doneLessons: number;
  status: 'active' | 'done' | 'paused';
}

export interface Note extends Base {
  title: string;
  content: string;
  para: 'projects' | 'areas' | 'resources' | 'archive';
  tags?: string[];
  pinned?: boolean;
}

export interface Transaction extends Base {
  date: string;
  amount: number;
  type: 'income' | 'expense';
  category: string;
  note?: string;
}

export interface Budget extends Base {
  category: string;
  limit: number;
}

export interface SavingsGoal extends Base {
  name: string;
  target: number;
  current: number;
  deadline?: string;
  color: string;
  icon?: string;
}

export interface NetWorth extends Base {
  date: string;
  assets: number;
  liabilities: number;
}

export interface Subscription extends Base {
  name: string;
  amount: number;
  cycle: 'monthly' | 'yearly' | 'weekly';
  nextRenewal: string;
  category?: string;
  active: boolean;
}

export interface Reward extends Base {
  title: string;
  cost: number;
  icon: string;
}

export interface Redemption extends Base {
  rewardId: string;
  title: string;
  cost: number;
  date: string;
}

export interface XpEvent extends Base {
  amount: number;
  reason: string;
  stat: StatKey;
  date: string;
}

export interface Achievement extends Base {
  key: string;
  unlockedAt: number;
}

export interface Doc extends Base {
  [key: string]: unknown;
}

export interface Types {
  tasks: Task;
  projects: Project;
  goals: Goal;
  cycles: Cycle;
  tactics: Tactic;
  habits: Habit;
  habitLogs: HabitLog;
  routines: Routine;
  focusSessions: FocusSession;
  events: CalEvent;
  idealBlocks: IdealBlock;
  timeLogs: TimeLog;
  journal: JournalEntry;
  moods: Mood;
  energyLogs: EnergyLog;
  reviews: Review;
  lifeWheels: LifeWheel;
  sleep: SleepLog;
  metrics: Metric;
  workouts: Workout;
  meditations: Meditation;
  books: Book;
  decks: Deck;
  cards: Card;
  skills: Skill;
  skillLogs: SkillLog;
  courses: Course;
  notes: Note;
  transactions: Transaction;
  budgets: Budget;
  savings: SavingsGoal;
  netWorth: NetWorth;
  subscriptions: Subscription;
  rewards: Reward;
  redemptions: Redemption;
  xpEvents: XpEvent;
  achievements: Achievement;
  docs: Doc;
}

export type CollectionName = keyof Types;
