import { NextResponse } from 'next/server';
import { serverDb } from '@/lib/server';
import { site } from '@/config/site';

export async function POST() {
  await (await serverDb()).auth.signOut();
  return NextResponse.redirect(new URL('/', site.url), 303);
}
