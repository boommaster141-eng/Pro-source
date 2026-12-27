import Link from 'next/link';
import { ContentPage, Draft } from '@/components/ui/Content';
export const metadata = { title: 'Privacy Policy' };
export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <ContentPage slug="privacy" eyebrow="Legal" title="Privacy Policy">
      <Draft /><h2>Data collected</h2><p>Account details, contact information, identity documents for KYC, property documents, enquiries, support messages and activity logs.</p><h2>Use and access</h2><p>Data is used to operate accounts, verification and records. Identity documents are stored privately and visible only to you and authorised reviewers.</p><h2>To be completed</h2><p>Data controller identity, legal bases, retention periods, processors, cross-border transfers and your rights under applicable law.</p>
    </ContentPage>
  );
}
