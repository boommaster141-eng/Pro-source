import Link from 'next/link';
import { notFound } from 'next/navigation';
import { serverDb } from '@/lib/server';
import { isConfigured } from '@/config/site';
import { money } from '@/lib/format';
import { MakeOffer } from '@/components/ui/MakeOffer';
import { ContactForm } from '@/components/ui/Enquiry';
import { publicMedia, fetchListings, Grid } from '@/components/ui/Listings';
import { Blueprint, Icon } from '@/components/ui/art';
import { EmptyState } from '@/components/ui/Empty';
export const dynamic = 'force-dynamic';
type Unit = { id: string; unit_number: string; area_sqm: number; bedrooms: number; bathrooms: number; price: number | null; selling_price: number | null; availability: string };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isConfigured || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const sb = await serverDb();
  const { data: p, error } = await sb.from('properties')
    .select('*,destinations(name),property_assets(kind,storage_path,title),investment_offers(id,title,total_units,unit_price,min_units,currency,status),buildings(id,name,floors(id,level,apartments(id,unit_number,area_sqm,bedrooms,bathrooms,price,selling_price,availability)))')
    .eq('id', id).maybeSingle();
  if (error) {
    console.error('property query failed:', error.message);
    return <div className="wrap py-20"><EmptyState title="This property is taking a moment" text="We could not load it just now. Please try again shortly."><Link className="btn-gold" href="/explore">Back to properties</Link></EmptyState></div>;
  }
  if (!p) notFound();
  const images = (p.property_assets as { kind: string; storage_path: string; title: string }[]).filter((a) => a.kind === 'image');
  const offers = (p.investment_offers as { id: string; title: string; total_units: number; unit_price: number; min_units: number; currency: string; status: string }[]).filter((o) => o.status === 'open');
  type B = { id: string; name: string; floors: { id: string; level: number; apartments: Unit[] }[] };
  const buildings = p.buildings as B[];
  const rows = buildings.flatMap((b) => b.floors.flatMap((f) => f.apartments.map((a) => ({ b, f, a })))).sort((x, y) => x.f.level - y.f.level);
  const open = rows.filter((r) => r.a.availability === 'available');
  const prices = open.map((r) => Number(r.a.selling_price ?? r.a.price)).filter((n) => n > 0);
  const similar = (await fetchListings({ destination: p.destination_slug, exclude: p.id, limit: 3 })) ?? [];
  const tour = `/city?d=${p.destination_slug}&p=${p.id}`;
  const facts: [string, string][] = [['Units from', prices.length ? money(Math.min(...prices), p.currency) : '—'], ['Available units', String(open.length)], ['Stated valuation', money(p.total_valuation, p.currency)], ['Type', p.property_type]];
  return (
    <div className="wrap pt-8">
      <nav aria-label="Breadcrumb" className="mb-6 flex flex-wrap gap-2 text-xs text-white/45"><Link href="/explore" className="hover:text-white">Properties</Link>/<Link href={`/international/${p.destination_slug}`} className="hover:text-white">{p.destinations?.name}</Link>/<span className="text-white/70">{p.title}</span></nav>
      <div className="flex flex-wrap items-end justify-between gap-5">
        <div className="min-w-0"><p className="eyebrow">{p.destinations?.name} · {p.code}</p><h1 className="mt-3 break-words text-4xl leading-tight sm:text-6xl">{p.title}</h1>{p.address && <p className="mt-2 text-white/55">{p.address}</p>}</div>
        <Link className="btn-gold" href={tour}>Tour in 3D <Icon name="arrow" className="h-4 w-4" /></Link>
      </div>
      <div className={`mt-8 grid gap-3 ${images.length > 1 ? 'md:grid-cols-3 md:grid-rows-2' : ''}`}>
        {images.length === 0 && <div className="relative h-64 overflow-hidden rounded-3xl border border-white/10 sm:h-[26rem]"><Blueprint className="h-full w-full" /><span className="chip absolute bottom-4 right-4 !normal-case">Illustration · no photo uploaded</span></div>}
        {images.slice(0, 3).map((i, n) => <img key={i.storage_path} src={publicMedia(i.storage_path)} alt={i.title || p.title} className={`w-full rounded-3xl border border-white/10 object-cover ${n === 0 && images.length > 1 ? 'h-64 md:col-span-2 md:row-span-2 md:h-full' : images.length === 1 ? 'h-64 sm:h-[26rem]' : 'h-52'}`} />)}
      </div>
      {images.length > 3 && <div className="mt-3 flex gap-3 overflow-x-auto">{images.slice(3).map((i) => <img key={i.storage_path} src={publicMedia(i.storage_path)} alt={i.title || p.title} className="h-28 w-44 shrink-0 rounded-2xl object-cover" />)}</div>}
      <dl className="glass mt-6 grid grid-cols-2 gap-px overflow-hidden !bg-white/10 lg:grid-cols-4">
        {facts.map(([k, v]) => <div key={k} className="bg-panel p-5"><dt className="text-[11px] uppercase tracking-widest text-white/45">{k}</dt><dd className="mt-1 font-display text-2xl capitalize sm:text-3xl">{v}</dd></div>)}
      </dl>
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <section className="glass p-6 sm:p-8"><h2 className="text-3xl">Details</h2>
            <p className="mt-3 whitespace-pre-line leading-7 text-white/65">{p.description || 'No description provided.'}</p>
            <p className="mt-6 text-[11px] uppercase tracking-widest text-white/45">Legal structure</p><p className="mt-1 text-sm">{p.legal_structure || 'Not stated'}</p>
          </section>
          <section className="glass p-6 sm:p-8"><h2 className="mb-4 text-3xl">Apartments</h2>
            {rows.length === 0 ? <p className="text-sm text-white/55">No apartments have been added to this property yet.</p> : (
              <ul className="grid gap-3 sm:grid-cols-2">{rows.map(({ b, f, a }) => (
                <li key={a.id} className="rounded-2xl border border-white/10 bg-black/30 p-4">
                  <div className="flex items-start justify-between gap-2"><p className="font-display text-2xl">Unit {a.unit_number}</p><span className={`chip ${a.availability === 'available' ? '!text-emerald-300' : '!text-gold'}`}>{a.availability}</span></div>
                  <p className="text-xs text-white/45">{b.name} · Floor {f.level}</p>
                  <p className="mt-3 text-sm text-white/70">{a.area_sqm} m² · {a.bedrooms} bed · {a.bathrooms} bath</p>
                  <div className="mt-3 flex items-center justify-between gap-2"><p className="text-gold">{money(a.selling_price ?? a.price, p.currency)}{a.selling_price && a.price ? <span className="ml-2 text-xs text-white/40">unit price {money(a.price, p.currency)}</span> : null}</p><Link className="btn-ghost !px-3 !py-1.5 text-xs" href={`${tour}&b=${b.id}&f=${f.id}&a=${a.id}`}>Tour</Link></div>
                </li>))}</ul>)}
          </section>
        </div>
        <aside className="min-w-0 space-y-6">
          <section className="glass p-6"><h2 className="text-2xl">Investment offers</h2>
            {offers.length === 0 ? <p className="mt-2 text-sm text-white/60">No open offer.</p> : offers.map((o) => (
              <div key={o.id} className="mt-3 text-sm"><p className="font-semibold">{o.title}</p><p className="text-white/60">{money(o.unit_price, o.currency)} per unit · minimum {o.min_units} · {o.total_units} eligible units</p>
                <Link className="btn-primary mt-3" href="/investor?tab=invest">Apply (sandbox)</Link></div>))}
            <p className="mt-4 text-xs text-white/40">Units are not legal title. No return is guaranteed.</p>
          </section>
          <section className="glass p-6" data-offer><h2 className="mb-4 text-2xl">Purchase offer</h2>
            <MakeOffer currency={p.currency} units={open.map(({ b, a }) => ({ id: a.id, label: `${b.name} · ${a.unit_number}` }))} />
          </section>
          <section className="glass p-6"><h2 className="mb-4 text-2xl">Enquire</h2><ContactForm propertyId={p.id} /></section>
        </aside>
      </div>
      {similar.length > 0 && <section className="mt-20"><p className="eyebrow">Also in {p.destinations?.name}</p><h2 className="mb-6 mt-2 text-4xl">You may also like</h2><Grid items={similar} /></section>}
    </div>
  );
}
