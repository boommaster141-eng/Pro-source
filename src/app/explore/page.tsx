import Link from 'next/link';
import { DESTINATIONS } from '@/config/destinations';
import { Listings } from '@/components/ui/Listings';
import { PageHero } from '@/components/ui/PageHero';
export const metadata = { title: 'Explore Properties' };
export const dynamic = 'force-dynamic';
type Query = { q?: string; d?: string; type?: string; sort?: string };

export default async function Page({ searchParams }: { searchParams: Promise<Query> }) {
  const sp = await searchParams;
  const d = DESTINATIONS.find((x) => x.slug === sp.d)?.slug;
  const type = ['residential', 'commercial', 'mixed', 'hospitality'].find((t) => t === sp.type);
  const href = (slug?: string) => `/explore?${new URLSearchParams(Object.entries({ ...sp, d: slug ?? '' }).filter(([, v]) => v) as [string, string][])}`;
  return (
    <>
      <PageHero eyebrow="Verified only" title="Explore Properties" text="Search reviewed listings, then tour them floor by floor." city={d} />
      <div className="wrap">
        <form className="glass relative z-10 -mt-8 grid gap-3 !rounded-2xl !bg-panel/90 p-3 sm:grid-cols-[1fr_12rem_13rem_auto]">
          {d && <input type="hidden" name="d" value={d} />}
          <input name="q" defaultValue={sp.q} className="input" placeholder="Search by name" aria-label="Search by name" />
          <select name="type" defaultValue={type ?? ''} className="input capitalize" aria-label="Property type"><option value="">All types</option>{['residential', 'commercial', 'mixed', 'hospitality'].map((t) => <option key={t} value={t}>{t[0].toUpperCase() + t.slice(1)}</option>)}</select>
          <select name="sort" defaultValue={sp.sort ?? ''} className="input" aria-label="Sort"><option value="">Newest first</option><option value="value-asc">Valuation: low to high</option><option value="value-desc">Valuation: high to low</option><option value="name">Name</option></select>
          <button className="btn-primary">Search</button>
        </form>
        <nav aria-label="Destination" className="mb-8 mt-6 flex gap-2 overflow-x-auto pb-1">
          {[{ slug: undefined, name: 'All destinations' }, ...DESTINATIONS].map((x) => <Link key={x.name} href={href(x.slug)} aria-current={x.slug === d} className={x.slug === d ? 'btn-gold' : 'btn-ghost'}>{x.name}</Link>)}
        </nav>
        <Listings q={sp.q} destination={d} type={type} sort={sp.sort} />
      </div>
    </>
  );
}
