import { Suspense } from 'react';
import { OwnerDashboard } from '@/components/dash/lister';
export const metadata = { title: 'owner dashboard' };
export default function Page() { return <Suspense><OwnerDashboard /></Suspense>; }
