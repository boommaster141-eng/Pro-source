import Link from 'next/link';
import { ContentPage, Draft } from '@/components/ui/Content';
export const metadata = { title: 'FAQs' };
export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <ContentPage slug="faqs" eyebrow="Help" title="FAQs">
      <h2>Is real money accepted?</h2><p>No. All wallet activity is sandbox test data.</p>
      <h2>Does a token mean I own the property?</h2><p>No. It is an allocation record, not legal title.</p>
      <h2>Why is the city empty?</h2><p>Only properties approved by an administrator are shown. The faded skyline is scenery, not listings.</p>
      <h2>Are returns guaranteed?</h2><p>No.</p>
      <h2>How long does verification take?</h2><p>No service level has been set yet. You will receive a notification when a decision is recorded.</p>
    </ContentPage>
  );
}
