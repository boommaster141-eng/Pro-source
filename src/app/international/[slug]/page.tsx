import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DESTINATIONS } from '@/config/destinations';
import { Listings } from '@/components/ui/Listings';
import { PageHero } from '@/components/ui/PageHero';
export const dynamic = 'force-dynamic';
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = DESTINATIONS.find((x) => x.slug === slug);
  if (!d) notFound();
  return (
    <>
      <PageHero eyebrow={d.country} title={d.name} text={d.blurb} city={d.slug}>
        <Link className="btn-gold" href={`/city?d=${d.slug}`}>Enter the 3D city</Link><Link className="btn-ghost" href="/international">All destinations</Link>
      </PageHero>
      <div className="wrap pt-12"><h2 className="mb-6 text-3xl">Properties in {d.name}</h2><Listings destination={d.slug} /></div>
    </>
  );
}
