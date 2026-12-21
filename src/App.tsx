import { lazy, Suspense, useEffect, useState } from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AuthProvider, useAuth } from './lib/auth';
import { useSettings, useApplyTheme, getSettings } from './lib/settings';
import { useSyncStatus } from './lib/sync';
import { on } from './lib/bus';
import { useCol } from './lib/store';
import { startReminderLoop } from './lib/notify';
import { Layout } from './components/Layout';
import { Overlays } from './components/Overlays';
import { CommandPalette } from './components/CommandPalette';
import { QuickAdd } from './components/TaskEditor';
import { AuthScreen, SetupScreen, Splash } from './components/AuthScreens';
import { PinGate } from './components/PinLock';
import { Onboarding } from './components/Onboarding';

const Today = lazy(() => import('./pages/Today'));
const Goals = lazy(() => import('./pages/Goals'));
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

function Reminders() {
  const habits = useCol('habits');
  useEffect(
    () =>
      startReminderLoop(() => {
        if (!getSettings().notifications) return [];
        const s = getSettings();
        return [
          ...habits.filter((h) => h.reminder && !h.archived).map((h) => ({ key: h.id, time: h.reminder!, title: `${h.icon} ${h.name}`, body: h.identity ? `Remember: ${h.identity}` : 'Time for your habit' })),
          { key: 'plan', time: s.workStart, title: '☀️ Plan your day', body: 'Pick your most important tasks and time-block them.' },
          { key: 'shutdown', time: s.workEnd, title: '🌙 Shutdown ritual', body: 'Review your day and plan tomorrow.' },
        ];
      }),
    [habits],
  );
  return null;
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
            <Route path="/" element={<Today />} />
            <Route path="/goals" element={<Goals />} />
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
