import { createContext, useContext, useEffect, useState, type ReactNode } from 'react';
import type { User } from '@supabase/supabase-js';
import { supabase, isCloudConfigured } from './supabase';
import { prepareLocalForUser, startSync, signOutAndWipe, markPreview } from './sync';

type Mode = 'loading' | 'setup' | 'signedOut' | 'signedIn' | 'preview';

interface AuthCtx {
  mode: Mode;
  user: User | null;
  signIn: (email: string, password: string) => Promise<string | null>;
  signUp: (email: string, password: string) => Promise<string | null>;
  magicLink: (email: string) => Promise<string | null>;
  resetPassword: (email: string) => Promise<string | null>;
  signOut: () => Promise<void>;
  enterPreview: () => void;
}

const Ctx = createContext<AuthCtx | null>(null);
const PREVIEW_KEY = 'lifeos.preview';
/** Where auth emails send the user back to: the app's root, including the Pages sub-path. */
const appUrl = () => location.origin + import.meta.env.BASE_URL;

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [mode, setMode] = useState<Mode>('loading');

  useEffect(() => {
    if (!supabase) {
      if (localStorage.getItem(PREVIEW_KEY) === '1') {
        markPreview();
        setMode('preview');
      } else setMode('setup');
      return;
    }
    let activeId: string | null = null;
    const handle = async (u: User | null) => {
      setUser(u);
      if (u) {
        if (activeId !== u.id) {
          activeId = u.id;
          await prepareLocalForUser(u.id);
          startSync(u.id);
        }
        localStorage.removeItem(PREVIEW_KEY);
        setMode('signedIn');
      } else {
        activeId = null;
        setMode('signedOut');
      }
    };
    void supabase.auth.getSession().then(({ data }) => handle(data.session?.user ?? null));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => {
      void handle(session?.user ?? null);
    });
    return () => sub.subscription.unsubscribe();
  }, []);

  const value: AuthCtx = {
    mode,
    user,
    async signIn(email, password) {
      if (!supabase) return 'Cloud is not configured';
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return error?.message ?? null;
    },
    async signUp(email, password) {
      if (!supabase) return 'Cloud is not configured';
      const { data, error } = await supabase.auth.signUp({ email, password, options: { emailRedirectTo: appUrl() } });
      if (error) return error.message;
      if (!data.session) return 'CHECK_EMAIL';
      return null;
    },
    async magicLink(email) {
      if (!supabase) return 'Cloud is not configured';
      const { error } = await supabase.auth.signInWithOtp({ email, options: { emailRedirectTo: appUrl() } });
      return error?.message ?? null;
    },
    async resetPassword(email) {
      if (!supabase) return 'Cloud is not configured';
      const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: appUrl() });
      return error?.message ?? null;
    },
    async signOut() {
      await signOutAndWipe();
      await supabase?.auth.signOut();
      setUser(null);
      setMode(isCloudConfigured ? 'signedOut' : 'setup');
    },
    enterPreview() {
      localStorage.setItem(PREVIEW_KEY, '1');
      markPreview();
      setMode('preview');
    },
  };

  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useAuth() {
  const c = useContext(Ctx);
  if (!c) throw new Error('useAuth outside provider');
  return c;
}
