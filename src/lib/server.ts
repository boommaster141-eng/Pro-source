import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import { site, isConfigured } from '@/config/site';

export async function serverDb() {
  const jar = await cookies();
  return createServerClient(site.supabaseUrl, site.supabaseAnonKey, {
    cookies: {
      getAll: () => jar.getAll(),
      setAll: (list) => { try { list.forEach(({ name, value, options }) => jar.set(name, value, options)); } catch { /* Server Components cannot set cookies; middleware refreshes the session. */ } },
    },
  });
}

export type Me = { id: string; email: string | null; phone: string | null; role_key: string; status: string };
export async function getMe(): Promise<{ me: Me; perms: string[] } | null> {
  if (!isConfigured) return null;
  const sb = await serverDb();
  const { data: { user } } = await sb.auth.getUser();
  if (!user) return null;
  const [{ data: me }, { data: perms }] = await Promise.all([
    sb.from('users').select('id,email,phone,role_key,status').eq('id', user.id).single(),
    sb.from('staff_permissions').select('permission').eq('user_id', user.id),
  ]);
  return me ? { me: me as Me, perms: (perms ?? []).map((p) => p.permission as string) } : null;
}
export const homeFor = (role: string) => role === 'owner' ? '/owner' : role === 'seller' ? '/seller' : role === 'admin_staff' || role === 'super_admin' ? '/admin' : '/investor';

let readyUntil = 0;
/** Probes a public reference table. Success is cached for a minute; failure is logged and rechecked next request. */
export async function backendReady(): Promise<boolean> {
  if (!isConfigured) return false;
  if (Date.now() < readyUntil) return true;
  try {
    const res = await fetch(`${site.supabaseUrl}/rest/v1/destinations?select=slug&limit=1`, { headers: { apikey: site.supabaseAnonKey, Authorization: `Bearer ${site.supabaseAnonKey}` }, cache: 'no-store', signal: AbortSignal.timeout(3000) });
    if (!res.ok) { console.error(`backend not ready: HTTP ${res.status} ${await res.text()}`); return false; }
    readyUntil = Date.now() + 60_000;
    return true;
  } catch (e) { console.error('backend not reachable:', e); return false; }
}
