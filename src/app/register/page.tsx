import { Suspense } from 'react';
import { Register } from '@/components/ui/AuthForms';
export const metadata = { title: 'Register' };
export default function Page() { return <Suspense><Register /></Suspense>; }
