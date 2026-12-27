import { Suspense } from 'react';
import { Explorer } from '@/components/three/Explorer';
export const metadata = { title: '3D Virtual City' };
export default function Page() { return <Suspense><Explorer /></Suspense>; }
