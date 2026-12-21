import { useState, type ReactNode } from 'react';
import { motion } from 'framer-motion';
import { Mail, KeyRound, Cloud, Loader2, Check, ExternalLink, Database, Copy } from 'lucide-react';
import { useAuth } from '../lib/auth';
import { saveCloudConfig, testCloudConfig, clearCloudConfig, cloudUrl } from '../lib/supabase';
import { Button, Input, Field, Tabs } from './ui';
import { cn } from '../lib/utils';
import schemaSql from '../../supabase/schema.sql?raw';

function Shell({ children }: { children: ReactNode }) {
  return (
    <div className="relative min-h-screen flex items-center justify-center p-4">
      <div className="ambient" />
      <motion.div initial={{ opacity: 0, y: 16 }} animate={{ opacity: 1, y: 0 }} className="relative w-full max-w-md">
        <div className="flex flex-col items-center mb-6">
          <motion.img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="w-16 h-16 rounded-2xl shadow-2xl" initial={{ rotate: -20, scale: 0.6 }} animate={{ rotate: 0, scale: 1 }} transition={{ type: 'spring' }} />
          <h1 className="text-3xl font-black mt-4 tracking-tight">
            Life<span className="grad-text">OS</span>
          </h1>
          <p className="text-muted text-sm mt-1">Build the ultimate version of you.</p>
        </div>
        <div className="card !bg-surface p-6">{children}</div>
      </motion.div>
    </div>
  );
}

export function Splash() {
  return (
    <div className="min-h-screen flex items-center justify-center">
      <div className="ambient" />
      <motion.img src={`${import.meta.env.BASE_URL}icon.svg`} alt="" className="w-14 h-14 rounded-2xl" animate={{ scale: [1, 1.08, 1] }} transition={{ repeat: Infinity, duration: 1.4 }} />
    </div>
  );
}

export function AuthScreen() {
  const auth = useAuth();
  const [tab, setTab] = useState<'signin' | 'signup' | 'magic'>('signin');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const submit = async () => {
    setBusy(true);
    setMsg(null);
    let err: string | null = null;
    if (tab === 'signin') err = await auth.signIn(email, password);
    else if (tab === 'signup') {
      err = await auth.signUp(email, password);
      if (err === 'CHECK_EMAIL') {
        setMsg({ ok: true, text: 'Check your email to confirm your account, then sign in.' });
        err = null;
        setTab('signin');
      }
    } else {
      err = await auth.magicLink(email);
      if (!err) setMsg({ ok: true, text: 'Magic link sent. Open it on this device to sign in.' });
    }
    if (err) setMsg({ ok: false, text: err });
    setBusy(false);
  };

  return (
    <Shell>
      <Tabs
        className="w-full mb-5 [&>button]:flex-1 justify-center"
        tabs={[
          { key: 'signin', label: 'Sign in' },
          { key: 'signup', label: 'Create account' },
          { key: 'magic', label: 'Magic link' },
        ]}
        value={tab}
        onChange={(k) => {
          setTab(k);
          setMsg(null);
        }}
      />
      <form
        className="space-y-4"
        onSubmit={(e) => {
          e.preventDefault();
          void submit();
        }}
      >
        <Field label="Email">
          <div className="relative">
            <Mail size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
            <Input type="email" required autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} className="!pl-9" placeholder="you@example.com" />
          </div>
        </Field>
        {tab !== 'magic' && (
          <Field label="Password">
            <div className="relative">
              <KeyRound size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-faint" />
              <Input
                type="password"
                required
                minLength={6}
                autoComplete={tab === 'signup' ? 'new-password' : 'current-password'}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="!pl-9"
                placeholder="••••••••"
              />
            </div>
          </Field>
        )}
        {msg && <div className={cn('text-sm rounded-xl px-3 py-2', msg.ok ? 'bg-emerald-500/15 text-emerald-400' : 'bg-rose-500/15 text-rose-400')}>{msg.text}</div>}
        <Button variant="primary" size="lg" className="w-full" disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />}
          {tab === 'signin' ? 'Sign in' : tab === 'signup' ? 'Create account' : 'Send magic link'}
        </Button>
        {tab === 'signin' && (
          <button
            type="button"
            className="text-xs text-muted hover:text-fg w-full text-center"
            onClick={async () => {
              if (!email) return setMsg({ ok: false, text: 'Enter your email first.' });
              const err = await auth.resetPassword(email);
              setMsg(err ? { ok: false, text: err } : { ok: true, text: 'Password reset email sent.' });
            }}
          >
            Forgot password?
          </button>
        )}
      </form>
      <p className="text-[11px] text-faint text-center mt-5 flex items-center justify-center gap-1.5">
        <Cloud size={12} /> Your data syncs securely across all your devices.
      </p>
      {cloudUrl && !import.meta.env.VITE_SUPABASE_URL && (
        <p className="text-[11px] text-faint text-center mt-2">
          Project: {cloudUrl.replace(/^https?:\/\//, '')} ·{' '}
          <button
            type="button"
            className="underline hover:text-fg"
            onClick={() => {
              if (!confirm('Disconnect this Supabase project and enter a different one?')) return;
              clearCloudConfig();
              location.reload();
            }}
          >
            Change
          </button>
        </p>
      )}
    </Shell>
  );
}

export function SetupScreen() {
  const { enterPreview } = useAuth();
  const [url, setUrl] = useState('');
  const [key, setKey] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const connect = async () => {
    setBusy(true);
    setErr(null);
    const e = await testCloudConfig(url, key);
    if (e) {
      setErr(e);
      setBusy(false);
      return;
    }
    saveCloudConfig(url, key);
    location.reload();
  };

  const steps = [
    <>
      Create a free project at{' '}
      <a href="https://supabase.com/dashboard" target="_blank" rel="noreferrer" className="text-accent underline inline-flex items-center gap-0.5">
        supabase.com <ExternalLink size={11} />
      </a>
    </>,
    <>
      Open <b>SQL Editor</b>, paste the schema, and click <b>Run</b>.{' '}
      <button
        type="button"
        className="text-accent underline inline-flex items-center gap-1"
        onClick={() => {
          void navigator.clipboard.writeText(schemaSql);
          setCopied(true);
          setTimeout(() => setCopied(false), 2000);
        }}
      >
        {copied ? <Check size={12} /> : <Copy size={12} />} {copied ? 'Copied' : 'Copy schema'}
      </button>
    </>,
    <>
      Go to <b>Project Settings → API</b> and paste the Project URL and anon (publishable) key below.
    </>,
  ];

  return (
    <Shell>
      <div className="flex items-center gap-2 mb-1">
        <Database size={18} className="text-accent" />
        <h2 className="font-semibold">Connect your cloud</h2>
      </div>
      <p className="text-sm text-muted mb-4">LifeOS keeps your data in your own private Supabase database so it syncs across every device. One-time setup, about 2 minutes.</p>
      <ol className="space-y-2.5 mb-5">
        {steps.map((s, i) => (
          <li key={i} className="flex gap-3 text-sm">
            <span className="w-6 h-6 rounded-full grad-bg text-white text-xs font-bold flex items-center justify-center shrink-0">{i + 1}</span>
            <span className="pt-0.5">{s}</span>
          </li>
        ))}
      </ol>
      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault();
          void connect();
        }}
      >
        <Field label="Project URL">
          <Input required value={url} onChange={(e) => setUrl(e.target.value)} placeholder="https://abcd1234.supabase.co" />
        </Field>
        <Field label="Anon / publishable key">
          <Input required value={key} onChange={(e) => setKey(e.target.value)} placeholder="eyJhbGciOi… or sb_publishable_…" />
        </Field>
        {err && <div className="text-sm rounded-xl px-3 py-2 bg-rose-500/15 text-rose-400">{err}</div>}
        <Button variant="primary" size="lg" className="w-full" disabled={busy}>
          {busy && <Loader2 size={16} className="animate-spin" />} Connect
        </Button>
      </form>
      <button onClick={enterPreview} className="mt-4 text-xs text-muted hover:text-fg w-full text-center">
        Preview offline first (data stays on this device until you connect)
      </button>
    </Shell>
  );
}
