import Link from 'next/link';
import { ContentPage, Draft } from '@/components/ui/Content';
export const metadata = { title: 'Sellers and Brokers' };
export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <ContentPage slug="sellers" eyebrow="For brokers" title="Sellers and Brokers">
      <p>Publish verified listings, work enquiries through a lead pipeline, negotiate offers and follow commissions recorded by the platform.</p>
      <p><Link className="btn-gold" href="/register?role=seller">Register as a broker</Link></p>
    </ContentPage>
  );
}
