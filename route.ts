import { NextResponse, type NextRequest } from 'next/server';
import { serverDb } from '@/lib/server';
import { site } from '@/config/site';

export async function GET(req: NextRequest) {
  const code = req.nextUrl.searchParams.get('code');
  const next = req.nextUrl.searchParams.get('next') || '/dashboard';
  const safe = next.startsWith('/') && !next.startsWith('//') ? next : '/dashboard';
  const base = site.url;
  if (code) {
    const { error } = await (await serverDb()).auth.exchangeCodeForSession(code);
    if (!error) return NextResponse.redirect(new URL(safe, base));
  }
  return NextResponse.redirect(new URL('/login?error=link', base));
}
