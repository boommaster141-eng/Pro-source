import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';

const AREAS: Record<string, string[]> = {
  '/investor': ['investor'], '/owner': ['owner'], '/seller': ['seller'],
  '/admin': ['admin_staff', 'super_admin'], '/account': [], '/dashboard': [],
};

/** Convenience guard and session refresh. Data access is enforced by RLS, not here. */
export async function middleware(req: NextRequest) {
  const area = Object.keys(AREAS).find((p) => req.nextUrl.pathname === p || req.nextUrl.pathname.startsWith(p + '/'));
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL, key = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const to = (path: string) => NextResponse.redirect(new URL(path, req.url));
  if (!url || !key || url.includes('YOUR-PROJECT')) return area ? to('/login?setup=1') : NextResponse.next();
  let res = NextResponse.next({ request: req });
  const sb = createServerClient(url, key, {
    cookies: {
      getAll: () => req.cookies.getAll(),
      setAll: (list) => {
        list.forEach(({ name, value }) => req.cookies.set(name, value));
        res = NextResponse.next({ request: req });
        list.forEach(({ name, value, options }) => res.cookies.set(name, value, options));
      },
    },
  });
  const { data: { user } } = await sb.auth.getUser();
  if (!area) return res;
  if (!user) return to(`/login?next=${encodeURIComponent(req.nextUrl.pathname)}`);
  const allowed = AREAS[area];
  if (allowed.length) {
    const { data } = await sb.from('users').select('role_key').eq('id', user.id).single();
    if (!data || !allowed.includes(data.role_key)) return to('/dashboard?denied=1');
  }
  return res;
}
export const config = { matcher: ['/((?!_next|assets|favicon.ico).*)'] };
