import Link from 'next/link';
import { ContentPage, Draft } from '@/components/ui/Content';
export const metadata = { title: 'How It Works' };
export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <ContentPage slug="how-it-works" eyebrow="Process" title="How It Works">
      <h2>1. Register and verify</h2><p>Create an investor, owner or broker account, verify your email or phone, and submit identity documents. An administrator approves accounts and KYC.</p>
      <h2>2. Listings are verified</h2><p>Owners and brokers build a property floor by floor and upload documents. Nothing appears publicly until an administrator approves it.</p>
      <h2>3. Explore in 3D</h2><p>Walk from the city into a building, choose a floor, then tour an apartment with working lights and day or night views.</p>
      <h2>4. Sandbox investment records</h2><p>Where an offer has a recorded legal review, verified investors can apply using test funds. Approved applications create unit records in a ledger. A unit record is not legal title.</p>
      <p><Link className="btn-gold" href="/register">Get started</Link></p>
    </ContentPage>
  );
}
