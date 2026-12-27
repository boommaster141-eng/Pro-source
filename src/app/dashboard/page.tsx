import { redirect } from 'next/navigation';
import { getMe, homeFor } from '@/lib/server';
export const dynamic = 'force-dynamic';
export default async function Dashboard() {
  const s = await getMe();
  if (!s) redirect('/login');
  redirect(homeFor(s.me.role_key));
}
