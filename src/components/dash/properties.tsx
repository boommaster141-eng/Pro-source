'use client';
import Link from 'next/link';
import { useState } from 'react';
import { db } from '@/lib/supabase';
import { DESTINATIONS } from '@/config/destinations';
import { money } from '@/lib/format';
import { Form, type Field, type Values } from '@/components/ui/Form';
import { Act, Badge, Card, Loaded, Table, must, openPrivate, rpc, uid, upload, useLoad, type Row } from './kit';

const num = (v: string) => (v === '' || v === undefined ? null : Number(v));
const propertyFields = (p: Row = {}): Field[] => [
  { name: 'title', label: 'Property name', required: true, minLength: 3, maxLength: 160, defaultValue: p.title },
  { name: 'destination_slug', label: 'Destination', type: 'select', required: true, options: DESTINATIONS.map((d) => [d.slug, d.name]), defaultValue: p.destination_slug },
  { name: 'property_type', label: 'Type', type: 'select', required: true, options: ['residential', 'commercial', 'mixed', 'hospitality'].map((v) => [v, v]), defaultValue: p.property_type ?? 'residential' },
  { name: 'currency', label: 'Currency (ISO code)', required: true, minLength: 3, maxLength: 3, defaultValue: p.currency ?? 'USD' },
  { name: 'total_valuation', label: 'Total valuation', type: 'number', min: 1, defaultValue: p.total_valuation },
  { name: 'address', label: 'Address', maxLength: 300, defaultValue: p.address },
  { name: 'description', label: 'Description', type: 'textarea', maxLength: 5000, defaultValue: p.description },
  { name: 'legal_structure', label: 'Legal ownership structure (as documented)', type: 'textarea', maxLength: 3000, defaultValue: p.legal_structure },
];
const propertyRow = (v: Values) => ({ title: v.title, destination_slug: v.destination_slug, property_type: v.property_type, currency: v.currency.toUpperCase(), total_valuation: num(v.total_valuation), address: v.address, description: v.description, legal_structure: v.legal_structure });

/** Standard layout in metres, offered as an explicit lister action; it can be edited room by room. */
export const STANDARD_LAYOUT = [
  ['Living room', 'living', 0, 0, 6, 5], ['Kitchen', 'kitchen', 5, 0, 4, 5], ['Bedroom', 'bedroom', 0, -4.5, 6, 4], ['Bathroom', 'bathroom', 5, -4.5, 4, 4], ['Balcony', 'balcony', 2, 3.5, 10, 2],
] as const;

export function PropertyList({ admin = false }: { admin?: boolean }) {
  const [open, setOpen] = useState<string | null>(null);
  const q = useLoad(async () => {
    let query = db().from('properties').select('*,users!properties_owner_id_fkey(email)').order('created_at', { ascending: false });
    if (!admin) query = query.eq('owner_id', await uid());
    return must(query) as Promise<Row[]>;
  }, [admin]);
  if (open) return <><button className="btn-ghost" onClick={() => { setOpen(null); q.reload(); }}>← All properties</button><Editor id={open} admin={admin} onDeleted={() => { setOpen(null); q.reload(); }} /></>;
  return (
    <>
      <Card title={admin ? 'All properties' : 'My properties'}>
        <Loaded q={q}>{(rows) => <Table rows={rows} empty="No properties yet." cols={[
          ['ID', (r) => r.code], ['Name', (r) => r.title], ...(admin ? [['Lister', (r: Row) => r.users?.email ?? r.owner_id.slice(0, 8)] as [string, (r: Row) => React.ReactNode]] : []),
          ['Destination', (r) => r.destination_slug], ['Status', (r) => <Badge v={r.status} />], ['Review note', (r) => r.review_note || '—'],
          ['', (r) => <button className="btn-primary !px-3 !py-1 text-xs" onClick={() => setOpen(r.id)}>Manage</button>]]} />}</Loaded>
      </Card>
      {!admin && <Card title="Add new property"><Form submit="Create draft" success="Draft created. Open it to add buildings." fields={propertyFields()}
        onSubmit={async (v) => { await must(db().from('properties').insert(propertyRow(v))); await q.reload(); }} /></Card>}
    </>
  );
}

function Editor({ id, admin, onDeleted }: { id: string; admin: boolean; onDeleted: () => void }) {
  const q = useLoad(async () => {
    const [p, docs] = await Promise.all([
      must(db().from('properties').select('*,buildings(*,floors(*,apartments(*,rooms(*)))),property_assets(*)').eq('id', id).single()),
      must(db().from('property_documents').select('*').eq('property_id', id)),
    ]);
    return { p: p as Row, docs: docs as Row[] };
  }, [id]);
  const save = async (promise: PromiseLike<{ data: unknown; error: { message: string } | null }>) => { await must(promise); await q.reload(); };
  const remove = (table: string, rowId: string) => <Act label="Delete" confirm="Delete this item and everything inside it?" done={q.reload} run={async () => {
    const gone = await must(db().from(table).delete().eq('id', rowId).select()) as Row[];
    if (!gone.length) throw new Error('Not allowed in the current status.');
  }} />;
  return (
    <Loaded q={q}>{({ p, docs }) => {
      const editable = admin || p.status === 'draft' || p.status === 'rejected';
      const buildings = [...p.buildings].sort((a: Row, b: Row) => a.name.localeCompare(b.name));
      const floors = buildings.flatMap((b: Row) => b.floors.map((f: Row) => ({ ...f, building: b.name }))).sort((a: Row, b: Row) => a.building.localeCompare(b.building) || a.level - b.level);
      const apartments = floors.flatMap((f: Row) => f.apartments.map((a: Row) => ({ ...a, where: `${f.building} · floor ${f.level}` })));
      const aptOptions: [string, string][] = apartments.map((a: Row) => [a.id, `${a.where} · ${a.unit_number}`]);
      return (
        <>
          <Card title={`${p.title} · ${p.code}`} action={<span className="flex items-center gap-2"><Badge v={p.status} /><Link className="btn-ghost !py-1 text-xs" href={`/city?d=${p.destination_slug}&p=${p.id}`}>3D preview</Link></span>}>
            {p.review_note && <p className="mb-2 text-sm text-gold">Reviewer: {p.review_note}</p>}
            <div className="flex flex-wrap gap-2">
              {!admin && (p.status === 'draft' || p.status === 'rejected') && <Act tone="primary" label="Submit for verification" done={q.reload} run={() => rpc('submit_property', { p_id: id })} />}
              {!admin && p.status === 'draft' && <Act label="Delete draft" confirm="Delete this draft permanently?" done={onDeleted} run={async () => { await must(db().from('properties').delete().eq('id', id)); }} />}
              {admin && p.status === 'submitted' && <><Act tone="primary" label="Approve" ask="Note (optional)" done={q.reload} run={(n) => rpc('review_property', { p_id: id, p_decision: 'approved', p_note: n || null })} />
                <Act label="Reject" ask="Reason for rejection" done={q.reload} run={(n) => rpc('review_property', { p_id: id, p_decision: 'rejected', p_note: n })} /></>}
              {admin && p.status === 'approved' && <Act label="Suspend listing" ask="Reason" done={q.reload} run={(n) => rpc('review_property', { p_id: id, p_decision: 'suspended', p_note: n })} />}
              {admin && p.status === 'suspended' && <Act label="Reinstate" done={q.reload} run={() => rpc('review_property', { p_id: id, p_decision: 'approved', p_note: null })} />}
            </div>
            {!editable && <p className="mt-2 text-sm text-white/50">Content is locked while {p.status}. Availability can still be changed below.</p>}
          </Card>

          {editable && <Card title="Property information"><Form keep submit="Save" fields={propertyFields(p)} onSubmit={async (v) => {
            const rows = await must(db().from('properties').update(propertyRow(v)).eq('id', id).select()) as Row[];
            if (!rows.length) throw new Error('Not allowed in the current status.');
            await q.reload();
          }} /></Card>}

          <Card title="Buildings">
            <Table rows={buildings} cols={[['Name', (b) => b.name], ['Style', (b) => b.style], ['Position x / z', (b) => `${b.pos_x} / ${b.pos_z}`], ['Footprint', (b) => `${b.width} × ${b.depth} m`], ['Floors', (b) => b.floors.length], ['', (b) => editable && remove('buildings', b.id)]]} />
            {editable && <div className="mt-4"><Form submit="Create building" fields={[
              { name: 'name', label: 'Building name', required: true, maxLength: 120 }, { name: 'style', label: 'Facade', type: 'select', required: true, options: [['glass', 'Glass'], ['stone', 'Stone'], ['residential', 'Residential']] },
              { name: 'pos_x', label: 'City position X (-60 to 60)', type: 'number', min: -60, max: 60, required: true, defaultValue: 0 }, { name: 'pos_z', label: 'City position Z (-60 to 60)', type: 'number', min: -60, max: 60, required: true, defaultValue: 0 },
              { name: 'width', label: 'Width (3–30 m)', type: 'number', min: 3, max: 30, required: true, defaultValue: 10 }, { name: 'depth', label: 'Depth (3–30 m)', type: 'number', min: 3, max: 30, required: true, defaultValue: 10 }]}
              onSubmit={(v) => save(db().from('buildings').insert({ property_id: id, name: v.name, style: v.style, pos_x: +v.pos_x, pos_z: +v.pos_z, width: +v.width, depth: +v.depth }))} /></div>}
          </Card>

          <Card title="Floors">
            <Table rows={floors} cols={[['Building', (f) => f.building], ['Level', (f) => f.level], ['Label', (f) => f.label || '—'], ['Apartments', (f) => f.apartments.length], ['', (f) => editable && remove('floors', f.id)]]} />
            {editable && buildings.length > 0 && <div className="mt-4"><Form inline submit="Add floor" fields={[
              { name: 'building_id', label: 'Building', type: 'select', required: true, options: buildings.map((b: Row) => [b.id, b.name]) },
              { name: 'level', label: 'Level', type: 'number', required: true, min: 0, max: 200, step: '1' }, { name: 'label', label: 'Label', maxLength: 60 }]}
              onSubmit={(v) => save(db().from('floors').insert({ property_id: id, building_id: v.building_id, level: +v.level, label: v.label }))} /></div>}
          </Card>

          <Card title="Apartments & availability">
            <Table rows={apartments} cols={[['Location', (a) => a.where], ['Unit', (a) => a.unit_number], ['Area', (a) => `${a.area_sqm} m²`], ['Unit price', (a) => money(a.price, p.currency)], ['Selling price', (a) => money(a.selling_price, p.currency)],
              ['Availability', (a) => <select className="input !w-auto" aria-label={`Availability ${a.unit_number}`} value={a.availability} onChange={async (e) => {
                try { await rpc('set_apartment_availability', { p_id: a.id, p_value: e.target.value }); await q.reload(); } catch (err) { alert((err as Error).message); } }}>{['available', 'reserved', 'sold', 'unavailable'].map((s) => <option key={s}>{s}</option>)}</select>],
              ['Rooms', (a) => <>{a.rooms.map((r: Row) => r.name).join(', ') || 'none'} {editable && a.rooms.length === 0 && <Act label="Add standard layout" done={q.reload} run={() => must(db().from('rooms').insert(STANDARD_LAYOUT.map(([name, type, x, z, width, depth]) => ({ property_id: id, apartment_id: a.id, name, type, x, z, width, depth }))))} />}
                {editable && a.rooms.length > 0 && <Act label="Clear" confirm="Remove all rooms of this unit?" done={q.reload} run={() => must(db().from('rooms').delete().eq('apartment_id', a.id))} />}</>],
              ['', (a) => editable && remove('apartments', a.id)]]} />
            {editable && floors.length > 0 && <div className="mt-4"><Form submit="Add apartment" fields={[
              { name: 'floor_id', label: 'Floor', type: 'select', required: true, options: floors.map((f: Row) => [f.id, `${f.building} · floor ${f.level}`]) },
              { name: 'unit_number', label: 'Unit number', required: true, maxLength: 20 }, { name: 'area_sqm', label: 'Area (m²)', type: 'number', required: true, min: 1 },
              { name: 'price', label: `Price (${p.currency})`, type: 'number', min: 1 }, { name: 'bedrooms', label: 'Bedrooms', type: 'number', required: true, min: 0, max: 20, step: '1', defaultValue: 1 },
              { name: 'bathrooms', label: 'Bathrooms', type: 'number', required: true, min: 0, max: 20, step: '1', defaultValue: 1 }, { name: 'specifications', label: 'Specifications', type: 'textarea', maxLength: 3000 }]}
              onSubmit={(v) => save(db().from('apartments').insert({ property_id: id, floor_id: v.floor_id, unit_number: v.unit_number, area_sqm: +v.area_sqm, price: num(v.price), bedrooms: +v.bedrooms, bathrooms: +v.bathrooms, specifications: v.specifications }))} /></div>}
            {editable && apartments.length > 0 && <div className="mt-6"><p className="eyebrow mb-2">Add or edit a single room (metres)</p><Form submit="Add room" fields={[
              { name: 'apartment_id', label: 'Apartment', type: 'select', required: true, options: aptOptions }, { name: 'name', label: 'Room name', required: true },
              { name: 'type', label: 'Type', type: 'select', required: true, options: ['living', 'bedroom', 'kitchen', 'bathroom', 'balcony', 'other'].map((t) => [t, t]) },
              { name: 'x', label: 'Centre X', type: 'number', required: true, min: -50, max: 50 }, { name: 'z', label: 'Centre Z', type: 'number', required: true, min: -50, max: 50 },
              { name: 'width', label: 'Width', type: 'number', required: true, min: 1, max: 30 }, { name: 'depth', label: 'Depth', type: 'number', required: true, min: 1, max: 30 }]}
              onSubmit={(v) => save(db().from('rooms').insert({ property_id: id, apartment_id: v.apartment_id, name: v.name, type: v.type, x: +v.x, z: +v.z, width: +v.width, depth: +v.depth }))} /></div>}
          </Card>

          <Card title="Images, 3D models and panoramas">
            <Table rows={p.property_assets} cols={[['Kind', (a) => a.kind.replace('_', ' ')], ['Title', (a) => a.title || '—'], ['Licence / rights', (a) => a.licence || '—'], ['Apartment', (a) => aptOptions.find(([v]) => v === a.apartment_id)?.[1] ?? 'Whole property'],
              ['', (a) => editable && <Act label="Delete" confirm="Delete this asset?" done={q.reload} run={async () => { await must(db().storage.from('property-media').remove([a.storage_path])); await must(db().from('property_assets').delete().eq('id', a.id)); }} />]]} />
            {editable && <div className="mt-4"><Form submit="Upload" fields={[
              { name: 'kind', label: 'Kind', type: 'select', required: true, options: [['image', 'Image (JPEG/PNG/WebP)'], ['model_glb', '3D model (.glb)'], ['panorama', '360° equirectangular panorama']] },
              { name: 'apartment_id', label: 'Apartment (optional)', type: 'select', options: aptOptions }, { name: 'title', label: 'Title', maxLength: 120 },
              { name: 'licence', label: 'Licence / rights (required for 3D and panorama)', maxLength: 200 }, { name: 'file', label: 'File (max 50 MB)', type: 'file', accept: '.jpg,.jpeg,.png,.webp,.glb', required: true }]}
              onSubmit={async (v) => {
                if (v.kind !== 'image' && !v.licence) throw new Error('State the licence or rights for 3D models and panoramas.');
                if ((v.kind === 'model_glb') !== v.files!.file.name.toLowerCase().endsWith('.glb')) throw new Error('The file type does not match the selected kind.');
                const path = await upload('property-media', id, v.files!.file);
                await save(db().from('property_assets').insert({ property_id: id, apartment_id: v.apartment_id || null, kind: v.kind, storage_path: path, title: v.title, licence: v.licence }));
              }} /></div>}
          </Card>

          <Card title="Property documents (private)">
            <Table rows={docs} cols={[['Type', (d) => d.doc_type.replace('_', ' ')], ['Title', (d) => d.title], ['', (d) => <span className="flex gap-1"><Act label="View" run={() => openPrivate('property-documents', d.storage_path)} />{editable && remove('property_documents', d.id)}</span>]]} />
            {editable && <div className="mt-4"><Form submit="Upload document" fields={[
              { name: 'doc_type', label: 'Type', type: 'select', required: true, options: ['title', 'ownership', 'legal_structure', 'valuation', 'permit', 'other'].map((t) => [t, t.replace('_', ' ')]) },
              { name: 'title', label: 'Title', required: true, maxLength: 160 }, { name: 'file', label: 'PDF, JPEG or PNG (max 20 MB)', type: 'file', accept: '.pdf,.jpg,.jpeg,.png', required: true }]}
              onSubmit={async (v) => { const path = await upload('property-documents', id, v.files!.file); await save(db().from('property_documents').insert({ property_id: id, doc_type: v.doc_type, title: v.title, storage_path: path })); }} /></div>}
          </Card>
        </>
      );
    }}</Loaded>
  );
}
