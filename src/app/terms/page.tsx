import Link from 'next/link';
import { ContentPage, Draft } from '@/components/ui/Content';
export const metadata = { title: 'Terms and Conditions' };
export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <ContentPage slug="terms" eyebrow="Legal" title="Terms and Conditions">
      <Draft /><h2>Service</h2><p>The service is provided in sandbox mode. No offer of securities or property is made.</p><h2>Accounts</h2><p>You must provide accurate information and keep credentials secure. Accounts may be rejected or suspended.</p><h2>Listings</h2><p>Listers are responsible for the accuracy and licensing of everything they upload.</p><h2>To be completed</h2><p>Operating entity, governing law, liability, fees, disputes and termination.</p>
    </ContentPage>
  );
}
