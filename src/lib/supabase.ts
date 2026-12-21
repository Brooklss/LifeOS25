import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const LS_KEY = 'lifeos.cloud';

export function getCloudConfig(): { url: string; key: string } | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (url && key && !url.includes('YOUR-PROJECT')) return { url, key };
  try {
    const saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (saved?.url && saved?.key) return saved;
  } catch {
    /* ignore */
  }
  return null;
}

export function saveCloudConfig(url: string, key: string) {
  localStorage.setItem(LS_KEY, JSON.stringify({ url: url.trim().replace(/\/$/, ''), key: key.trim() }));
}

export function clearCloudConfig() {
  localStorage.removeItem(LS_KEY);
}

const cfg = getCloudConfig();
export const supabase: SupabaseClient | null = cfg
  ? createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;
export const isCloudConfigured = !!supabase;

/** Checks the records table exists and is reachable with these credentials. */
export async function testCloudConfig(url: string, key: string): Promise<string | null> {
  try {
    const c = createClient(url.trim(), key.trim(), { auth: { persistSession: false } });
    const { error } = await c.from('records').select('id', { head: true, count: 'exact' }).limit(1);
    if (error) {
      if (/relation|does not exist|schema cache/i.test(error.message))
        return 'Connected, but the "records" table is missing. Run supabase/schema.sql in the SQL editor first.';
      return error.message;
    }
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : 'Could not reach that URL';
  }
}
