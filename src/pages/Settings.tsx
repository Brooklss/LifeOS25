import { useEffect, useRef, useState, type ReactNode } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Settings as Cog, Cloud, Download, Upload, LogOut, RefreshCw, Lock, Bot, Trash2, CalendarCheck, LayoutGrid, SlidersHorizontal, Check } from 'lucide-react';
import { useSettings, ACCENTS, type Settings as S } from '../lib/settings';
import { useAuth } from '../lib/auth';
import { useSyncStatus, syncNow } from '../lib/sync';
import { exportAll, importAll } from '../lib/store';
import { wipeLocal } from '../lib/db';
import { getApiKey, setApiKey, AI_MODELS } from '../lib/ai';
import { requestNotifications } from '../lib/notify';
import { hasPin, setPin } from '../components/PinLock';
import { toast } from '../lib/bus';
import { EXTRA_NAV } from '../lib/nav';
import { cn, download, todayStr } from '../lib/utils';
import { Card, PageHeader, Button, Input, Select, Toggle } from '../components/ui';

const CURRENCIES = ['USD', 'EUR', 'GBP', 'CAD', 'AUD', 'JPY', 'INR', 'ETB', 'NGN', 'KES', 'ZAR', 'BRL', 'MXN', 'CHF', 'SEK', 'AED'];

function Row({ label, hint, children }: { label: string; hint?: string; children: ReactNode }) {
  return (
    <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-6 py-3.5 border-b border-line last:border-0">
      <div className="sm:w-56 shrink-0">
        <div className="text-sm font-medium">{label}</div>
        {hint && <div className="text-xs text-muted">{hint}</div>}
      </div>
      <div className="flex-1 flex flex-wrap items-center gap-2">{children}</div>
    </div>
  );
}

function Group({ id, title, icon, children }: { id?: string; title: string; icon: ReactNode; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-20">
      <div className="flex items-center gap-2 text-sm font-semibold text-muted mb-2 px-1">
        {icon} {title}
      </div>
      <Card className="!py-1">{children}</Card>
    </section>
  );
}

export default function Settings() {
  const [s, update] = useSettings();
  const auth = useAuth();
  const sync = useSyncStatus();
  const fileRef = useRef<HTMLInputElement>(null);
  const [key, setKey] = useState(getApiKey());
  const [pin, setPinInput] = useState('');
  const [pinOn, setPinOn] = useState(hasPin());
  const set = <K extends keyof S>(k: K, v: S[K]) => void update({ [k]: v } as Partial<S>);
  /** Turning on something that notifies asks the browser first. */
  const allowed = async (v: boolean) => {
    if (!v || (await requestNotifications())) return true;
    toast('Notifications are blocked', 'Allow them in your browser settings.', 'error');
    return false;
  };
  useEffect(() => {
    if (location.hash) document.querySelector(location.hash)?.scrollIntoView();
  }, []);

  return (
    <div className="max-w-3xl mx-auto space-y-8">
      <PageHeader title="Settings" />

      <Group title="Menu" icon={<LayoutGrid size={14} />}>
        <div className="py-4">
          <p className="text-sm text-muted mb-3">Quarter, Life, Tasks, Track and Data are always in the menu. Tap any of these to add it. Search opens them all, on or off.</p>
          <div className="flex flex-wrap gap-2">
            {EXTRA_NAV.map((t) => {
              const on = s.tools.includes(t.to);
              return (
                <button
                  key={t.to}
                  type="button"
                  aria-pressed={on}
                  onClick={() => set('tools', on ? s.tools.filter((x) => x !== t.to) : [...s.tools, t.to])}
                  className={cn('inline-flex items-center gap-2 px-3 py-2 rounded-xl border text-sm transition', on ? 'border-fg bg-surface-2 font-medium' : 'border-line text-muted hover:text-fg hover:bg-surface-2')}
                >
                  <t.icon size={16} aria-hidden /> {t.label}
                  {on && <Check size={14} strokeWidth={3} aria-hidden />}
                </button>
              );
            })}
          </div>
        </div>
      </Group>

      <Group title="Weekly check-in" icon={<CalendarCheck size={14} />}>
        <Row label="Day" hint="It waits for a few days, and skipping one is fine">
          <Select value={s.reviewDay} onChange={(e) => set('reviewDay', Number(e.target.value))} className="!w-40">
            {['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'].map((d, i) => (
              <option key={d} value={i}>
                {d}
              </option>
            ))}
          </Select>
        </Row>
        <Row label="Remind me" hint="One notification at 6 in the evening on that day, while LifeOS is open">
          <Toggle checked={s.notifications && s.checkinReminder} onChange={async (v) => (await allowed(v)) && void update(v ? { checkinReminder: true, notifications: true } : { checkinReminder: false })} />
        </Row>
      </Group>

      <Group title="Account & sync" icon={<Cloud size={13} />}>
        {auth.mode === 'signedIn' ? (
          <>
            <Row label="Signed in as">
              <span className="text-sm">{auth.user?.email}</span>
            </Row>
            <Row label="Cloud sync" hint={sync.lastSync ? `Last synced ${formatDistanceToNow(sync.lastSync, { addSuffix: true })}` : 'Not synced yet'}>
              <span className={cn('text-sm', sync.state === 'error' ? 'text-rose-400' : 'text-muted')}>
                {sync.state === 'syncing' ? 'Syncing…' : sync.state === 'error' ? sync.error ?? 'Error' : sync.state === 'offline' ? 'Offline: will sync when back online' : `Up to date${sync.pending ? ` · ${sync.pending} pending` : ''}`}
              </span>
              <Button size="sm" icon={<RefreshCw size={13} />} onClick={() => void syncNow()}>
                Sync now
              </Button>
            </Row>
            <Row label="Sign out" hint="Uploads pending changes, then clears this device">
              <Button
                size="sm"
                variant="danger"
                icon={<LogOut size={13} />}
                onClick={() => {
                  if (confirm('Sign out? Your data stays safe in the cloud and will be removed from this device.')) void auth.signOut();
                }}
              >
                Sign out
              </Button>
            </Row>
          </>
        ) : (
          <Row label="Cloud sync is off" hint="Preview mode: data lives only on this device">
            <Button
              size="sm"
              variant="primary"
              onClick={() => {
                localStorage.removeItem('lifeos.preview');
                location.reload();
              }}
            >
              Connect cloud
            </Button>
            <span className="text-xs text-muted">Your preview data is uploaded when you first sign in.</span>
          </Row>
        )}
      </Group>

      <Group title="Profile & appearance" icon={<Cog size={13} />}>
        <Row label="Name">
          <Input defaultValue={s.name} onBlur={(e) => set('name', e.target.value)} className="!w-60" />
        </Row>
        <Row label="Theme">
          {(['dark', 'light', 'system'] as const).map((t) => (
            <Button key={t} size="sm" variant={s.theme === t ? 'primary' : 'secondary'} onClick={() => set('theme', t)}>
              {t[0].toUpperCase() + t.slice(1)}
            </Button>
          ))}
        </Row>
        <Row label="Accent" hint="Mono keeps everything grayscale">
          {Object.entries(ACCENTS).map(([k, [a]]) => (
            <button key={k} title={k} onClick={() => set('accent', k)} className={cn('w-7 h-7 rounded-full border-2 transition', s.accent === k ? 'border-fg scale-110' : 'border-transparent')} style={{ background: k === 'mono' ? 'linear-gradient(135deg, var(--fg) 50%, var(--surface-3) 50%)' : a }} />
          ))}
        </Row>
        <Row label="Game mode" hint="XP, levels, achievements and confetti">
          <Toggle checked={!s.minimalMode} onChange={(v) => set('minimalMode', !v)} />
        </Row>
        <Row label="Sounds">
          <Toggle checked={s.sounds} onChange={(v) => set('sounds', v)} />
        </Row>
      </Group>

      <details className="group">
        <summary className="cursor-pointer text-sm font-semibold text-muted hover:text-fg px-1 mb-2 list-none flex items-center gap-2 [&::-webkit-details-marker]:hidden">
          <SlidersHorizontal size={14} /> <span className="group-open:hidden">Show settings for single tools</span>
          <span className="hidden group-open:inline">Settings for single tools</span>
        </summary>
        <Card className="!py-1">
          <Row label="Daily method" hint="Today">
            <Select value={s.dailyMethod} onChange={(e) => set('dailyMethod', e.target.value as S['dailyMethod'])} className="!w-64">
              <option value="mits">3 Most Important Tasks</option>
              <option value="ivylee">Ivy Lee (6 tasks, in order)</option>
              <option value="135">1-3-5 rule</option>
              <option value="frog">Eat the Frog</option>
            </Select>
          </Row>
          <Row label="Work hours" hint="Calendar">
            <Input type="time" defaultValue={s.workStart} onBlur={(e) => set('workStart', e.target.value)} className="!w-32" />
            <span className="text-muted">to</span>
            <Input type="time" defaultValue={s.workEnd} onBlur={(e) => set('workEnd', e.target.value)} className="!w-32" />
          </Row>
          <Row label="Pomodoro (min)" hint="Focus, short break, long break, long every">
            {(['focus', 'short', 'long', 'longEvery'] as const).map((k) => (
              <Input key={k} type="number" min={1} defaultValue={s.pomodoro[k]} onBlur={(e) => set('pomodoro', { ...s.pomodoro, [k]: Number(e.target.value) || s.pomodoro[k] })} className="!w-20" />
            ))}
          </Row>
          {(
            [
              ['focusGoal', 'Focus a day', 'Minutes'],
              ['waterGoal', 'Water a day', 'Glasses'],
              ['stepsGoal', 'Steps a day', undefined],
              ['sleepGoal', 'Sleep a night', 'Hours'],
              ['calorieGoal', 'Calories a day', undefined],
              ['proteinGoal', 'Protein a day', 'Grams'],
              ['readingGoal', 'Books a year', undefined],
              ['lifeExpectancy', 'Life expectancy', 'Years, for the life calendar in Vision'],
            ] as const
          ).map(([k, label, hint]) => (
            <Row key={k} label={label} hint={hint}>
              <Input type="number" defaultValue={s[k]} onBlur={(e) => set(k, Number(e.target.value) || s[k])} className="!w-32" />
            </Row>
          ))}
          <Row label="Currency">
            <Select value={s.currency} onChange={(e) => set('currency', e.target.value)} className="!w-32">
              {CURRENCIES.map((c) => (
                <option key={c}>{c}</option>
              ))}
            </Select>
          </Row>
          <Row label="Birthday" hint="For the life calendar in Vision">
            <Input type="date" defaultValue={s.birthday} onBlur={(e) => set('birthday', e.target.value)} className="!w-48" />
          </Row>
          <Row label="Notifications" hint="For habits with a set time and for the focus timer">
            <Toggle checked={s.notifications} onChange={async (v) => (await allowed(v)) && set('notifications', v)} />
          </Row>
        </Card>
      </details>

      <Group id="ai" title="AI coach" icon={<Bot size={13} />}>
        <Row label="Anthropic API key" hint="Stored only on this device, never synced">
          <Input type="password" value={key} onChange={(e) => setKey(e.target.value)} placeholder="sk-ant-…" className="!w-72" autoComplete="off" />
          <Button
            size="sm"
            variant="primary"
            onClick={() => {
              setApiKey(key);
              toast(key ? 'API key saved' : 'API key removed', undefined, 'success');
            }}
          >
            Save
          </Button>
        </Row>
        <Row label="Model">
          <Select value={s.aiModel} onChange={(e) => set('aiModel', e.target.value)} className="!w-72">
            {AI_MODELS.map((m) => (
              <option key={m.id} value={m.id}>
                {m.label}
              </option>
            ))}
          </Select>
        </Row>
      </Group>

      <Group title="Privacy" icon={<Lock size={13} />}>
        <Row label="PIN lock" hint="4 digits, on this device only">
          {pinOn ? (
            <Button
              size="sm"
              onClick={async () => {
                await setPin(null);
                setPinOn(false);
                toast('PIN removed');
              }}
            >
              Remove PIN
            </Button>
          ) : (
            <>
              <Input type="password" inputMode="numeric" maxLength={4} value={pin} onChange={(e) => setPinInput(e.target.value.replace(/\D/g, ''))} placeholder="••••" className="!w-24 text-center tracking-widest" />
              <Button
                size="sm"
                variant="primary"
                disabled={pin.length !== 4}
                onClick={async () => {
                  await setPin(pin);
                  setPinOn(true);
                  setPinInput('');
                  toast('PIN set', 'The app locks after 5 minutes in the background.', 'success');
                }}
              >
                Set PIN
              </Button>
            </>
          )}
        </Row>
      </Group>

      <Group title="Data" icon={<Download size={13} />}>
        <Row label="Export" hint="Everything as JSON">
          <Button size="sm" icon={<Download size={13} />} onClick={async () => download(`lifeos-backup-${todayStr()}.json`, JSON.stringify(await exportAll(), null, 1))}>
            Download backup
          </Button>
        </Row>
        <Row label="Import" hint="Merges a backup into your data">
          <Button size="sm" icon={<Upload size={13} />} onClick={() => fileRef.current?.click()}>
            Import JSON
          </Button>
          <input
            ref={fileRef}
            type="file"
            accept="application/json"
            hidden
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              try {
                const n = await importAll(JSON.parse(await f.text()));
                toast(`Imported ${n} records`, undefined, 'success');
              } catch {
                toast('That file is not a valid backup', undefined, 'error');
              }
              e.target.value = '';
            }}
          />
        </Row>
        <Row label="Clear this device" hint={auth.mode === 'signedIn' ? 'Cloud data is kept, and this device re-downloads it' : 'Permanently deletes preview data'}>
          <Button
            size="sm"
            variant="danger"
            icon={<Trash2 size={13} />}
            onClick={async () => {
              if (!confirm(auth.mode === 'signedIn' ? 'Clear local data on this device? It will re-download from the cloud.' : 'Permanently delete all data on this device? This cannot be undone.')) return;
              if (auth.mode === 'signedIn') {
                await syncNow().catch(() => undefined);
                await wipeLocal();
                localStorage.removeItem(`lifeos.cursor.${auth.user?.id}`);
              } else {
                await wipeLocal();
              }
              location.reload();
            }}
          >
            Clear
          </Button>
        </Row>
      </Group>
    </div>
  );
}
