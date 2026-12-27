import Link from 'next/link';
import { ContentPage, Draft } from '@/components/ui/Content';
export const metadata = { title: 'Risk Disclosure' };
export const dynamic = 'force-dynamic';
export default function Page() {
  return (
    <ContentPage slug="risk" eyebrow="Legal" title="Risk Disclosure">
      <Draft /><ul><li>Capital can be lost in whole or in part.</li><li>Units may be impossible to sell; there is no secondary market here.</li><li>Valuations are estimates supplied with a listing and may be wrong.</li><li>Rental income, if any, can change or stop.</li><li>Regulation of fractional and tokenised property differs by country and can change.</li><li>A token is not legal title.</li><li>No return is guaranteed.</li></ul>
    </ContentPage>
  );
}
