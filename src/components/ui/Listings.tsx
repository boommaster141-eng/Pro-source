import Link from 'next/link';
import { serverDb } from '@/lib/server';
import { isConfigured, site } from '@/config/site';
import { money } from '@/lib/format';
import { Blueprint } from './art';
import { EmptyState } from './Empty';

export const publicMedia = (path: string) => `${site.supabaseUrl}/storage/v1/object/public/property-media/${path}`;

export type Filters = { destination?: string; q?: string; type?: string; sort?: string; exclude?: string; limit?: number };
type Unit = { price: number | null; selling_price: number | null; availability: string; bedrooms: number; area_sqm: number };
export type Listing = {
  id: string; title: string; address: string; currency: string; total_valuation: number | null; property_type: string; destination_slug: string;
  destinations: { name: string } | null; property_assets: { kind: string; storage_path: string }[]; buildings: { floors: { apartments: Unit[] }[] }[];
};

/** `null` means the listings could not be read; callers never show the raw database error. */
export async function fetchListings({ destination, q, type, sort, exclude, limit }: Filters): Promise<Listing[] | null> {
  if (!isConfigured) return [];
  try {
    let query = (await serverDb()).from('properties')
      .select('id,title,address,currency,total_valuation,property_type,destination_slug,destinations(name),property_assets(kind,storage_path),buildings(floors(apartments(price,selling_price,availability,bedrooms,area_sqm)))')
      .eq('status', 'approved');
    query = sort === 'name' ? query.order('title') : sort?.startsWith('value') ? query.order('total_valuation', { ascending: sort === 'value-asc', nullsFirst: false }) : query.order('created_at', { ascending: false });
    if (destination) query = query.eq('destination_slug', destination);
    if (type) query = query.eq('property_type', type);
    if (q) query = query.ilike('title', `%${q.replace(/[%_\\]/g, '\\$&')}%`);
    if (exclude) query = query.neq('id', exclude);
    if (limit) query = query.limit(limit);
    const { data, error } = await query;
    if (error) { console.error('listings query failed:', error.message); return null; }
    return data as unknown as Listing[];
  } catch (e) { console.error('listings query failed:', e); return null; }
}

export function PropertyCard({ p }: { p: Listing }) {
  const image = p.property_assets?.find((a) => a.kind === 'image');
  const units = p.buildings?.flatMap((b) => b.floors.flatMap((f) => f.apartments)) ?? [];
  const open = units.filter((u) => u.availability === 'available');
  const prices = open.map((u) => Number(u.selling_price ?? u.price)).filter((n) => n > 0);
  const beds = open.map((u) => u.bedrooms);
  const range = beds.length ? (Math.min(...beds) === Math.max(...beds) ? `${beds[0]}` : `${Math.min(...beds)}–${Math.max(...beds)}`) : '—';
  return (
    <article className="glass lift reveal group relative flex flex-col overflow-hidden">
      <div className="relative aspect-[5/3] overflow-hidden">
        {image ? <img src={publicMedia(image.storage_path)} alt={p.title} className="h-full w-full object-cover transition duration-700 group-hover:scale-105" />
          : <><Blueprint className="h-full w-full" /><span className="chip absolute bottom-3 right-3 !normal-case">Illustration · no photo yet</span></>}
        <div className="absolute left-3 top-3 flex gap-2"><span className="chip">{p.destinations?.name}</span><span className="chip">{p.property_type}</span></div>
      </div>
      <div className="flex flex-1 flex-col p-5">
        <h3 className="text-2xl leading-tight"><Link href={`/properties/${p.id}`} className="after:absolute after:inset-0">{p.title}</Link></h3>
        <p className="mt-1 truncate text-sm text-white/50">{p.address || p.destinations?.name}</p>
        <p className="mt-4 text-[11px] uppercase tracking-widest text-white/45">{prices.length ? 'Units from' : 'Stated valuation'}</p>
        <p className="font-display text-3xl text-gold">{money(prices.length ? Math.min(...prices) : p.total_valuation, p.currency)}</p>
        <dl className="mt-4 grid grid-cols-3 border-t border-white/10 pt-4 text-center text-xs text-white/50">
          <div><dd className="text-base text-white">{open.length}</dd><dt>available</dt></div>
          <div className="border-x border-white/10"><dd className="text-base text-white">{range}</dd><dt>bedrooms</dt></div>
          <div><dd className="text-base text-white">{open.length ? `${Math.min(...open.map((u) => Number(u.area_sqm)))} m²` : '—'}</dd><dt>from</dt></div>
        </dl>
        <div className="relative z-10 mt-5 flex gap-2"><Link className="btn-ghost flex-1" href={`/properties/${p.id}`}>View details</Link><Link className="btn-primary flex-1" href={`/city?d=${p.destination_slug}&p=${p.id}`}>Tour in 3D</Link></div>
      </div>
    </article>
  );
}

export const Grid = ({ items }: { items: Listing[] }) => <div className="grid gap-6 sm:grid-cols-2 lg:grid-cols-3">{items.map((p) => <PropertyCard key={p.id} p={p} />)}</div>;

export async function Listings(f: Filters) {
  const data = await fetchListings(f);
  if (data === null) return (
    <EmptyState city={f.destination} title="Listings are taking a moment" text="We could not load properties just now. Please try again shortly. The 3D cities remain open to explore.">
      <a className="btn-gold" href="">Try again</a><Link className="btn-ghost" href="/city">Explore the 3D city</Link>
    </EmptyState>
  );
  if (!data.length) {
    const filtered = f.q || f.type;
    return (
      <EmptyState city={f.destination} title={filtered ? 'Nothing matches that search' : 'No verified properties are listed yet.'}
        text={filtered ? 'Try a different name, type or destination.' : 'Each property is reviewed, with its documents, before it appears here. In the meantime, walk the skylines or put your own property forward for review.'}>
        {filtered ? <Link className="btn-gold" href="/explore">Clear filters</Link> : <Link className="btn-gold" href="/register?role=owner">List a property</Link>}
        <Link className="btn-ghost" href={`/city${f.destination ? `?d=${f.destination}` : ''}`}>Explore the 3D city</Link>
      </EmptyState>
    );
  }
  return <Grid items={data} />;
}
