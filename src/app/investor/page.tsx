import { Suspense } from 'react';
import { InvestorDashboard } from '@/components/dash/investor';
export const metadata = { title: 'investor dashboard' };
export default function Page() { return <Suspense><InvestorDashboard /></Suspense>; }
