import { createClient, type SupabaseClient } from '@supabase/supabase-js';

const LS_KEY = 'lifeos.cloud';

/**
 * Reduces whatever the user pasted to the bare project URL (https://<ref>.supabase.co).
 * People often paste the REST endpoint (…/rest/v1/) or a dashboard link. The client
 * appends auth/v1 and rest/v1 itself, so any extra path breaks every request.
 */
export function normalizeSupabaseUrl(raw: string): string {
  let s = raw.trim();
  if (!s) return s;
  if (!/^https?:\/\//i.test(s)) s = `https://${s}`;
  try {
    const u = new URL(s);
    // https://supabase.com/dashboard/project/<ref>/… → https://<ref>.supabase.co
    const dash = /^(?:www\.)?supabase\.com$/i.test(u.hostname) && u.pathname.match(/\/project\/([a-z0-9]+)/i);
    if (dash) return `https://${dash[1].toLowerCase()}.supabase.co`;
    return u.origin;
  } catch {
    return s.replace(/\/+$/, '');
  }
}

export function getCloudConfig(): { url: string; key: string } | null {
  const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined;
  if (url && key && !url.includes('YOUR-PROJECT')) return { url: normalizeSupabaseUrl(url), key: key.trim() };
  try {
    const saved = JSON.parse(localStorage.getItem(LS_KEY) || 'null');
    if (saved?.url && saved?.key) {
      const fixed = { url: normalizeSupabaseUrl(saved.url), key: String(saved.key).trim() };
      // heal configs saved before normalization existed
      if (fixed.url !== saved.url) localStorage.setItem(LS_KEY, JSON.stringify(fixed));
      return fixed;
    }
  } catch {
    /* ignore */
  }
  return null;
}

export function saveCloudConfig(url: string, key: string) {
  localStorage.setItem(LS_KEY, JSON.stringify({ url: normalizeSupabaseUrl(url), key: key.trim() }));
}

export function clearCloudConfig() {
  localStorage.removeItem(LS_KEY);
}

const cfg = getCloudConfig();
export const supabase: SupabaseClient | null = cfg
  ? createClient(cfg.url, cfg.key, { auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true } })
  : null;
export const isCloudConfigured = !!supabase;
export const cloudUrl = cfg?.url ?? null;

/**
 * Verifies both the auth service and the records table with these credentials.
 * Uses real GET requests: a HEAD request that 404s comes back with no error from
 * the client, which would let a broken URL through.
 */
export async function testCloudConfig(rawUrl: string, rawKey: string): Promise<string | null> {
  const url = normalizeSupabaseUrl(rawUrl);
  const key = rawKey.trim();
  if (!url || !key) return 'Enter both the project URL and the key.';
  try {
    const auth = await fetch(`${url}/auth/v1/settings`, { headers: { apikey: key } });
    if (auth.status === 401 || auth.status === 403) return 'That key was rejected. Copy the anon / publishable key from Project Settings → API.';
    if (!auth.ok) return `Could not reach Supabase Auth at ${url} (HTTP ${auth.status}). Check the project URL: it should look like https://abcd1234.supabase.co`;
  } catch {
    return `Could not reach ${url}. Check the project URL and your connection.`;
  }
  try {
    const c = createClient(url, key, { auth: { persistSession: false } });
    const { error, status } = await c.from('records').select('id').limit(1);
    if (error) {
      if (/relation|does not exist|schema cache/i.test(error.message))
        return 'Connected, but the "records" table is missing. Run supabase/schema.sql in the SQL editor first.';
      return error.message || `Database check failed (HTTP ${status}).`;
    }
    if (status >= 400) return `Database check failed (HTTP ${status}).`;
    return null;
  } catch (e) {
    return e instanceof Error ? e.message : 'Could not reach that URL';
  }
}
