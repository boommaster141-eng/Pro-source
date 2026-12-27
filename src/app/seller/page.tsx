import { Suspense } from 'react';
import { SellerDashboard } from '@/components/dash/lister';
export const metadata = { title: 'seller dashboard' };
export default function Page() { return <Suspense><SellerDashboard /></Suspense>; }
