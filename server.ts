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
