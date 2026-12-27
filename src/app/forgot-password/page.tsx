import { Suspense } from 'react';
import { Forgot } from '@/components/ui/AuthForms';
export const metadata = { title: 'Forgot password' };
export default function Page() { return <Suspense><Forgot /></Suspense>; }
