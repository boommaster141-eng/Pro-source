import { db } from '@/lib/supabase';
import { site } from '@/config/site';

export type Room = { id: string; name: string; type: 'living' | 'bedroom' | 'kitchen' | 'bathroom' | 'balcony' | 'other'; x: number; z: number; width: number; depth: number };
export type Apartment = { id: string; unit_number: string; area_sqm: number; bedrooms: number; bathrooms: number; price: number | null; selling_price: number | null; availability: string; specifications: string; rooms: Room[] };
export type Floor = { id: string; level: number; label: string; apartments: Apartment[] };
export type Building = { id: string; name: string; pos_x: number; pos_z: number; width: number; depth: number; style: 'glass' | 'stone' | 'residential'; floors: Floor[] };
export type Asset = { id: string; apartment_id: string | null; kind: 'image' | 'model_glb' | 'panorama'; storage_path: string; title: string; licence: string };
export type Property = { id: string; code: string; title: string; currency: string; destination_slug: string; status: string; buildings: Building[]; property_assets: Asset[] };

export const assetUrl = (a: Asset) => `${site.supabaseUrl}/storage/v1/object/public/property-media/${a.storage_path}`;
const n = Number;

/** Approved properties of a destination, or one specific property the caller may see (owner preview). */
export async function loadProperties(destination: string, only?: string | null): Promise<Property[]> {
  let q = db().from('properties').select('id,code,title,currency,destination_slug,status,property_assets(*),buildings(*,floors(*,apartments(*,rooms(*))))');
  q = only ? q.eq('id', only) : q.eq('status', 'approved').eq('destination_slug', destination);
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const list = (data ?? []) as unknown as Property[];
  for (const p of list) for (const b of p.buildings) {
    Object.assign(b, { pos_x: n(b.pos_x), pos_z: n(b.pos_z), width: n(b.width), depth: n(b.depth) });
    b.floors.sort((x, y) => x.level - y.level);
    for (const f of b.floors) {
      f.apartments.sort((x, y) => x.unit_number.localeCompare(y.unit_number, undefined, { numeric: true }));
      for (const a of f.apartments) a.rooms = a.rooms.map((r) => ({ ...r, x: n(r.x), z: n(r.z), width: n(r.width), depth: n(r.depth) }));
    }
  }
  return list;
}
