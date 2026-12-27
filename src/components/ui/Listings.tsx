import Link from 'next/link';
import { serverDb } from '@/lib/server';
import { isConfigured, site } from '@/config/site';
import { money } from '@/lib/format';

export const publicMedia = (path: string) => `${site.supabaseUrl}/storage/v1/object/public/property-media/${path}`;

export async function Listings({ destination, q }: { destination?: string; q?: string }) {
  if (!isConfigured) return <Empty text="Connect the database to show verified properties." />;
  let query = (await serverDb()).from('properties').select('id,title,address,currency,total_valuation,property_type,destinations(name),property_assets(kind,storage_path),apartments:buildings(floors(apartments(price,availability)))').eq('status', 'approved').order('created_at', { ascending: false });
  if (destination) query = query.eq('destination_slug', destination);
  if (q) query = query.ilike('title', `%${q.replace(/[%_\\]/g, '\\$&')}%`);
  const { data, error } = await query;
  if (error) return <Empty text={`Could not load listings: ${error.message}`} />;
  if (!data?.length) return <Empty text="No verified properties are listed yet." />;
  return (
    <div className="grid gap-5 sm:grid-cols-2 lg:grid-cols-3">
      {data.map((p) => {
        const image = (p.property_assets as { kind: string; storage_path: string }[]).find((a) => a.kind === 'image');
        const units = (p.apartments as { floors: { apartments: { price: number | null; availability: string }[] }[] }[]).flatMap((b) => b.floors.flatMap((f) => f.apartments));
        const open = units.filter((u) => u.availability === 'available');
        const prices = open.flatMap((u) => (u.price ? [Number(u.price)] : []));
        return (
          <Link key={p.id} href={`/properties/${p.id}`} className="glass overflow-hidden transition hover:-translate-y-1 hover:border-gold/50">
            {image ? <img src={publicMedia(image.storage_path)} alt={p.title} className="h-44 w-full object-cover" /> : <div className="grid h-44 place-items-center bg-gradient-to-br from-royal/30 to-black text-sm text-white/50">No photo uploaded</div>}
            <div className="space-y-1 p-4">
              <p className="eyebrow">{(p.destinations as unknown as { name: string } | null)?.name}</p>
              <h3 className="text-lg font-semibold">{p.title}</h3>
              <p className="text-sm text-white/60">{open.length} of {units.length} units available{prices.length ? ` · from ${money(Math.min(...prices), p.currency)}` : ''}</p>
            </div>
          </Link>
        );
      })}
    </div>
  );
}
export const Empty = ({ text }: { text: string }) => <div className="glass p-10 text-center text-white/60">{text}</div>;
