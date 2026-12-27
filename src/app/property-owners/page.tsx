import Link from 'next/link';
import { ContentPage, Draft } from '@/components/ui/Content';
export const metadata = { title: 'Property Owners' };
export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <ContentPage slug="property-owners" eyebrow="For owners" title="Property Owners">
      <p>List your property with its real buildings, floors, apartments and documents. Upload your own images, GLB models and 360 degree panoramas.</p><ul><li>Draft privately, then submit for verification</li><li>Track the approval decision and reviewer notes</li><li>Manage availability and see aggregated interest</li></ul>
      <p><Link className="btn-gold" href="/register?role=owner">Register as an owner</Link></p>
    </ContentPage>
  );
}
