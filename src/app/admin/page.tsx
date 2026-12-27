import { Suspense } from 'react';
import { redirect } from 'next/navigation';
import { AdminDashboard } from '@/components/dash/admin';
import { getMe } from '@/lib/server';
export const metadata = { title: 'Administration' };
export const dynamic = 'force-dynamic';
export default async function Page() {
  const s = await getMe();
  if (!s || !['super_admin', 'admin_staff'].includes(s.me.role_key)) redirect('/dashboard');
  if (s.me.status !== 'approved') return <p className="py-24 text-center">Your staff access is {s.me.status}.</p>;
  return <Suspense><AdminDashboard role={s.me.role_key} perms={s.perms} /></Suspense>;
}
