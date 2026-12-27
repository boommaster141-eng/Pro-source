import Link from 'next/link';
import { DESTINATIONS } from '@/config/destinations';
export const metadata = { title: 'International Properties' };
export default function Page() {
  return (
    <div className="mx-auto max-w-7xl px-4 py-12">
      <p className="eyebrow">Destinations</p><h1 className="mt-2 mb-8 text-5xl">International Properties</h1>
      <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
        {DESTINATIONS.map((d) => (
          <Link key={d.slug} href={`/international/${d.slug}`} className="glass p-6 transition hover:-translate-y-1 hover:border-gold/50">
            <p className="eyebrow">{d.country}</p><h2 className="mt-2 text-3xl">{d.name}</h2><p className="mt-2 text-sm text-white/60">{d.blurb}</p>
          </Link>
        ))}
      </div>
    </div>
  );
}
