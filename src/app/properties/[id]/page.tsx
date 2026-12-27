import Link from 'next/link';
import { notFound } from 'next/navigation';
import { serverDb } from '@/lib/server';
import { isConfigured } from '@/config/site';
import { money } from '@/lib/format';
import { MakeOffer } from '@/components/ui/MakeOffer';
import { ContactForm } from '@/components/ui/Enquiry';
import { publicMedia } from '@/components/ui/Listings';
export const dynamic = 'force-dynamic';
type Unit = { id: string; unit_number: string; area_sqm: number; bedrooms: number; bathrooms: number; price: number | null; availability: string };

export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!isConfigured || !/^[0-9a-f-]{36}$/.test(id)) notFound();
  const sb = await serverDb();
  const { data: p } = await sb.from('properties')
    .select('*,destinations(name),property_assets(kind,storage_path,title),investment_offers(id,title,total_units,unit_price,min_units,currency,status),buildings(id,name,floors(id,level,apartments(id,unit_number,area_sqm,bedrooms,bathrooms,price,availability)))')
    .eq('id', id).maybeSingle();
  if (!p) notFound();
  const images = (p.property_assets as { kind: string; storage_path: string; title: string }[]).filter((a) => a.kind === 'image');
  const offers = (p.investment_offers as { id: string; title: string; total_units: number; unit_price: number; min_units: number; currency: string; status: string }[]).filter((o) => o.status === 'open');
  return (
    <div className="mx-auto max-w-6xl px-4 py-12">
      <p className="eyebrow">{p.destinations?.name} · {p.code}</p>
      <h1 className="mt-2 text-5xl">{p.title}</h1>
      <p className="mt-1 text-white/60">{p.address}</p>
      <Link className="btn-gold mt-5" href={`/city?d=${p.destination_slug}&p=${p.id}`}>Tour in 3D</Link>
      {images.length > 0 && <div className="mt-8 grid gap-3 sm:grid-cols-3">{images.map((i) => <img key={i.storage_path} src={publicMedia(i.storage_path)} alt={i.title || p.title} className="h-48 w-full rounded-xl object-cover" />)}</div>}
      <div className="mt-8 grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="min-w-0 space-y-6 lg:col-span-2">
          <section className="glass p-6"><h2 className="text-2xl">Details</h2>
            <p className="mt-2 whitespace-pre-line text-white/70">{p.description || 'No description provided.'}</p>
            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm"><dt className="text-white/50">Type</dt><dd>{p.property_type}</dd><dt className="text-white/50">Stated valuation</dt><dd>{money(p.total_valuation, p.currency)}</dd><dt className="text-white/50">Legal structure</dt><dd>{p.legal_structure || 'Not stated'}</dd></dl>
          </section>
          <section className="glass overflow-x-auto p-6"><h2 className="mb-3 text-2xl">Apartments</h2>
            <table className="w-full text-sm"><thead className="text-left text-white/50"><tr><th>Building</th><th>Floor</th><th>Unit</th><th>Area</th><th>Beds/Baths</th><th>Price</th><th>Status</th><th /></tr></thead>
              <tbody>{(p.buildings as { id: string; name: string; floors: { id: string; level: number; apartments: Unit[] }[] }[]).flatMap((b) => b.floors.flatMap((f) => f.apartments.map((a) => (
                <tr key={a.id} className="border-t border-white/10"><td className="py-2">{b.name}</td><td>{f.level}</td><td>{a.unit_number}</td><td>{a.area_sqm} m²</td><td>{a.bedrooms}/{a.bathrooms}</td><td>{money(a.price, p.currency)}</td><td>{a.availability}</td>
                  <td><Link className="text-gold underline" href={`/city?d=${p.destination_slug}&p=${p.id}&b=${b.id}&f=${f.id}&a=${a.id}`}>Tour</Link></td></tr>))))}</tbody></table>
          </section>
        </div>
        <aside className="min-w-0 space-y-6">
          <section className="glass p-6"><h2 className="text-2xl">Investment offers</h2>
            {offers.length === 0 ? <p className="mt-2 text-sm text-white/60">No open offer.</p> : offers.map((o) => (
              <div key={o.id} className="mt-3 text-sm"><p className="font-semibold">{o.title}</p><p className="text-white/60">{money(o.unit_price, o.currency)} per unit · minimum {o.min_units} · {o.total_units} eligible units</p>
                <Link className="btn-primary mt-2" href="/investor?tab=invest">Apply (sandbox)</Link></div>))}
            <p className="mt-3 text-xs text-white/40">Units are not legal title. No return is guaranteed.</p>
          </section>
          <section className="glass p-6 [&_form]:grid-cols-1" data-offer><h2 className="mb-3 text-2xl">Purchase offer</h2>
            <MakeOffer currency={p.currency} units={(p.buildings as { name: string; floors: { apartments: Unit[] }[] }[]).flatMap((b) => b.floors.flatMap((f) => f.apartments.filter((a) => a.availability === 'available').map((a) => ({ id: a.id, label: `${b.name} · ${a.unit_number}` }))))} />
          </section>
          <section className="glass p-6 [&_form]:grid-cols-1"><h2 className="mb-3 text-2xl">Enquire</h2><ContactForm propertyId={p.id} /></section>
        </aside>
      </div>
    </div>
  );
}
