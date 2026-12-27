import Link from 'next/link';
import { ContentPage, Draft } from '@/components/ui/Content';
export const metadata = { title: 'About Us' };
export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <ContentPage slug="about" eyebrow="Company" title="About Us">
      <p>This platform presents verified properties as explorable 3D spaces and keeps transparent records of interest, applications and allocations.</p><p>Company details, registration numbers and leadership will be published here once confirmed.</p>
    </ContentPage>
  );
}
