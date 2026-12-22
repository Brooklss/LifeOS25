import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { useSettings, useApplyTheme, getSettings } from './lib/settings';
import { useSyncStatus } from './lib/sync';
import { on } from './lib/bus';
import { useCol } from './lib/store';
import { startReminderLoop } from './lib/notify';
import { useWeekLogs } from './lib/goalActions';
import { askDay, shiftWeek, weekOf } from './lib/weeks';
import { todayStr } from './lib/utils';
import { Layout } from './components/Layout';
import { Overlays } from './components/Overlays';
import { CommandPalette } from './components/CommandPalette';
import { QuickAdd } from './components/TaskEditor';
import { AuthScreen, SetupScreen, Splash } from './components/AuthScreens';
import { PinGate } from './components/PinLock';
import { Onboarding } from './components/Onboarding';

const Quarter = lazy(() => import('./pages/Quarter'));
const Life = lazy(() => import('./pages/Life'));
const Today = lazy(() => import('./pages/Today'));
const Tasks = lazy(() => import('./pages/Tasks'));
const Track = lazy(() => import('./pages/Track'));
const Focus = lazy(() => import('./pages/Focus'));
const Data = lazy(() => import('./pages/Data'));
const Vision = lazy(() => import('./pages/Vision'));
const TwelveWeek = lazy(() => import('./pages/TwelveWeek'));
const Calendar = lazy(() => import('./pages/Calendar'));
const Habits = lazy(() => import('./pages/Habits'));
const Journal = lazy(() => import('./pages/Journal'));
const Reviews = lazy(() => import('./pages/Reviews'));
const Health = lazy(() => import('./pages/Health'));
const Learn = lazy(() => import('./pages/Learn'));
const Notes = lazy(() => import('./pages/Notes'));
const Finance = lazy(() => import('./pages/Finance'));
const Character = lazy(() => import('./pages/Character'));
const Insights = lazy(() => import('./pages/Insights'));
const Coach = lazy(() => import('./pages/Coach'));
const SettingsPage = lazy(() => import('./pages/Settings'));

function QuickAddHost() {
  const [open, setOpen] = useState(false);
  const [text, setText] = useState<string | undefined>();
  useEffect(
    () =>
      on('openQuickAdd', ({ text }) => {
        setText(text);
        setOpen(true);
      }),
    [],
  );
  return <QuickAdd open={open} onClose={() => setOpen(false)} initialText={text} />;
}

/** Only what someone asked for: habits with a time on them, and one nudge on check-in day if they turned it on. */
function Reminders() {
  const habits = useCol('habits');
  const weeks = useWeekLogs();
  useEffect(
    () =>
      startReminderLoop(() => {
        const s = getSettings();
        if (!s.notifications) return [];
        const cur = weekOf(new Date());
        const checkIn = s.checkinReminder && [cur, shiftWeek(cur, -1)].some((w) => askDay(w, s.reviewDay) === todayStr() && !weeks[w]?.done);
        return [
          ...habits.filter((h) => h.reminder && !h.archived).map((h) => ({ key: h.id, time: h.reminder!, title: `${h.icon} ${h.name}`, body: h.identity ? `Remember: ${h.identity}` : 'Time for your habit' })),
          ...(checkIn ? [{ key: 'checkin', time: '18:00', title: 'Weekly check-in', body: 'About a minute, whenever it suits you.' }] : []),
        ];
      }),
    [habits, weeks],
  );
  return null;
}

/** Goals used to have their own page. Old links still land on the right goal. */
function OldGoals() {
  return <Navigate to={{ pathname: '/', search: useLocation().search }} replace />;
}

function Loading() {
  return (
    <div className="flex items-center justify-center py-32">
      <div className="w-8 h-8 rounded-full border-2 border-accent border-t-transparent animate-spin" />
    </div>
  );
}

function Shell() {
  const [settings, , loaded] = useSettings();
  const sync = useSyncStatus();
  useApplyTheme(settings);
  if (!loaded) return <Splash />;
  if (!settings.onboarded) {
    // wait for the first cloud pull so returning users skip onboarding on new devices
    if (!sync.initialDone) return <Splash />;
    return <Onboarding />;
  }
  return (
    <BrowserRouter basename={import.meta.env.BASE_URL}>
      <Layout>
        <Suspense fallback={<Loading />}>
          <Routes>
            <Route path="/" element={<Quarter />} />
            <Route path="/life" element={<Life />} />
            <Route path="/goals" element={<OldGoals />} />
            <Route path="/today" element={<Today />} />
            <Route path="/tasks" element={<Tasks />} />
            <Route path="/track" element={<Track />} />
            <Route path="/focus" element={<Focus />} />
            <Route path="/data" element={<Data />} />
            <Route path="/vision" element={<Vision />} />
            <Route path="/12wy" element={<TwelveWeek />} />
            <Route path="/calendar" element={<Calendar />} />
            <Route path="/habits" element={<Habits />} />
            <Route path="/journal" element={<Journal />} />
            <Route path="/reviews" element={<Reviews />} />
            <Route path="/health" element={<Health />} />
            <Route path="/learn" element={<Learn />} />
            <Route path="/notes" element={<Notes />} />
            <Route path="/finance" element={<Finance />} />
            <Route path="/character" element={<Character />} />
            <Route path="/insights" element={<Insights />} />
            <Route path="/coach" element={<Coach />} />
            <Route path="/settings" element={<SettingsPage />} />
            <Route path="*" element={<Navigate to="/" />} />
          </Routes>
        </Suspense>
      </Layout>
      <CommandPalette />
      <QuickAddHost />
      <Reminders />
    </BrowserRouter>
  );
}

function Root() {
  const { mode } = useAuth();
  const [settings] = useSettings();
  useApplyTheme(settings);
  if (mode === 'loading') return <Splash />;
  if (mode === 'setup') return <SetupScreen />;
  if (mode === 'signedOut') return <AuthScreen />;
  return (
    <PinGate>
      <Shell />
    </PinGate>
  );
}

export default function App() {
  return (
    <AuthProvider>
      <Root />
      <Overlays />
    </AuthProvider>
  );
}
