import Link from 'next/link';
import { notFound } from 'next/navigation';
import { DESTINATIONS } from '@/config/destinations';
import { Listings } from '@/components/ui/Listings';
export const dynamic = 'force-dynamic';
export default async function Page({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const d = DESTINATIONS.find((x) => x.slug === slug);
  if (!d) notFound();
  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <p className="eyebrow">{d.country}</p><h1 className="mt-2 text-5xl">{d.name}</h1>
      <p className="mt-2 mb-6 text-white/60">{d.blurb}</p>
      <Link className="btn-gold mb-8" href={`/city?d=${d.slug}`}>Enter the 3D city</Link>
      <Listings destination={d.slug} />
    </div>
  );
}
