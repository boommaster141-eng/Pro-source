import Link from 'next/link';
import { ContentPage, Draft } from '@/components/ui/Content';
export const metadata = { title: 'Investment Information' };
export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <ContentPage slug="investment" eyebrow="Information" title="Investment Information">
      <p>The platform currently runs in <strong>sandbox mode</strong>: balances are test figures and no real money is collected.</p>
      <p>An investment offer can only open after the legal ownership structure and a verification reference have been recorded. Real issuance, transfers and payments need the applicable regulatory approvals and an authorised payment arrangement, which are not in place.</p>
      <h2>What a unit is</h2><p>A unit or token is an internal allocation record. It does not by itself give legal title, rent, voting or resale rights. Any such rights depend on signed legal documents.</p>
      <h2>No guarantees</h2><p>Property values can fall, investments can be illiquid and no return is promised. Read the <Link className="underline" href="/risk">risk disclosure</Link>.</p>
    </ContentPage>
  );
}
