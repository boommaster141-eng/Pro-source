'use client';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { Component, Suspense, useEffect, useMemo, useRef, useState } from 'react';
import { DESTINATIONS } from '@/config/destinations';
import { isConfigured } from '@/config/site';
import { money } from '@/lib/format';
import { Atmosphere, Rig, Scenery, Stage, type Style, type Vec } from './common';
import { assetUrl, loadProperties, type Property } from './data';
import { BuildingModel, CityBuildings, UploadedModel, buildingHeight, FLOOR_H } from './Exterior';
import { Apartment3D, Panorama, Walk } from './Interior';

class Safe extends Component<{ children: React.ReactNode; onError: () => void }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  componentDidCatch() { this.props.onError(); }
  render() { return this.state.failed ? null : this.props.children; }
}

const Btn = ({ on, ...p }: React.ButtonHTMLAttributes<HTMLButtonElement> & { on?: boolean }) => <button type="button" aria-pressed={on} {...p} className={`${on ? 'btn-gold' : 'btn-ghost bg-black/50'} !px-3 !py-1.5 text-xs`} />;

/** City -> building -> floor -> apartment. The selection lives in the URL, so back and deep links work. */
export function Explorer() {
  const router = useRouter();
  const q = useSearchParams();
  const destination = DESTINATIONS.find((d) => d.slug === q.get('d')) ?? DESTINATIONS[0];
  const style = destination.slug as Style;
  const only = q.get('p');
  const [props, setProps] = useState<Property[] | null>(null);
  const [error, setError] = useState('');
  const [night, setNight] = useState(true);
  const [lights, setLights] = useState<Record<string, boolean>>({});
  const [view, setView] = useState<'overview' | 'room' | 'pano'>('overview');
  const [roomId, setRoomId] = useState<string | null>(null);
  const [spin, setSpin] = useState(false);
  const [modelNote, setModelNote] = useState('');
  const [showModel, setShowModel] = useState(false);
  const [photo360, setPhoto360] = useState<string | null>(null);
  const root = useRef<HTMLDivElement>(null);
  const pad = useRef({ x: 0, z: 0 });

  useEffect(() => {
    setProps(null); setError('');
    if (!isConfigured) { setProps([]); return; }
    let live = true;
    loadProperties(destination.slug, only).then((p) => live && setProps(p)).catch((e) => { if (live) { setProps([]); console.error('city listings failed:', e); setError('Listings could not be loaded just now, so only the skyline is shown.'); } });
    return () => { live = false; };
  }, [destination.slug, only]);

  const buildings = useMemo(() => (props ?? []).flatMap((p) => p.buildings), [props]);
  const building = buildings.find((b) => b.id === q.get('b'));
  const property = props?.find((p) => p.buildings.some((b) => b.id === building?.id));
  const floor = building?.floors.find((f) => f.id === q.get('f'));
  const apartment = floor?.apartments.find((a) => a.id === q.get('a'));
  const room = apartment?.rooms.find((r) => r.id === roomId) ?? apartment?.rooms.find((r) => r.type === 'living') ?? apartment?.rooms[0];
  const assets = property?.property_assets ?? [];
  const panoramas = apartment ? assets.filter((a) => a.kind === 'panorama' && a.apartment_id === apartment.id) : [];
  const model = assets.find((a) => a.kind === 'model_glb' && a.apartment_id === (apartment?.id ?? null));

  useEffect(() => { setView('overview'); setRoomId(null); setLights({}); setShowModel(false); setPhoto360(null); setModelNote(''); }, [apartment?.id, building?.id]);

  const go = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(q.toString());
    for (const [k, v] of Object.entries(patch)) v ? next.set(k, v) : next.delete(k);
    router.push(`/city?${next}`, { scroll: false });
  };

  let camera: Vec = [66, 40, 104], target: Vec = [0, 26, 0];
  if (building && !apartment) {
    const h = buildingHeight(building), r = Math.max(h, building.width * 2.5, 18);
    camera = [r * 0.8, h * 0.8 + 6, r]; target = [0, h / 2, 0];
    if (floor) { const y = floor.level * FLOOR_H; camera = [building.width, y + building.width * 1.6 + 4, building.depth * 1.8]; target = [0, y, 0]; }
  }
  if (apartment) {
    camera = [8, 13, 14]; target = [1, 0, -1];
    if (room && view === 'room') { camera = [room.x - room.width * 0.3, 2.1, room.z + room.depth * 0.42]; target = [room.x + room.width * 0.1, 1.0, room.z - room.depth * 0.2]; }
    if (room && view === 'pano') { camera = [room.x, 1.6, room.z]; target = [room.x, 1.58, room.z - 0.05]; }
    if (photo360) { camera = [0, 0, 0.05]; target = [0, 0, 0]; }
  }
  const altitude = floor ? floor.level * FLOOR_H + 4 : 0;
  const fullscreen = () => (document.fullscreenElement ? document.exitFullscreen() : root.current?.requestFullscreen());

  return (
    <div ref={root} className="relative h-[calc(100svh-4.5rem)] min-h-[600px] overflow-hidden bg-ink" data-level={apartment ? 'apartment' : floor ? 'floor' : building ? 'building' : 'city'} data-loaded={props !== null}>
      <Stage camera={[120, 80, 150]}>
        <Atmosphere night={night} style={style} />
        {!photo360 && <group position={[0, apartment ? -altitude - 0.3 : 0, 0]} visible={!building || Boolean(apartment)}><Scenery style={style} night={night} /></group>}
        {building && !apartment && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.1, 0]}><circleGeometry args={[80, 64]} /><meshStandardMaterial color={night ? '#0b0f1c' : '#8a8f99'} /></mesh>}
        {!building && <CityBuildings buildings={buildings} night={night} onPick={(b) => go({ b: b.id, f: null, a: null })} />}
        {building && !apartment && !showModel && <BuildingModel b={building} night={night} floorId={floor?.id ?? null} onFloor={(f) => go({ f, a: null })} onApartment={(a) => go({ a })} />}
        <Suspense fallback={null}>
          {showModel && model && <Safe key={model.id} onError={() => { setModelNote('The uploaded model could not be loaded.'); setShowModel(false); }}>
            <UploadedModel url={assetUrl(model)} size={apartment ? 8 : building ? buildingHeight(building) : 10} /></Safe>}
          {apartment && !photo360 && apartment.rooms.length > 0 && !showModel && <Apartment3D rooms={apartment.rooms} lights={lights} night={night} cut={view === 'overview'} onToggle={(id) => setLights((l) => ({ ...l, [id]: !(l[id] ?? true) }))} />}
          {photo360 && <Safe key={photo360} onError={() => { setModelNote('The panorama could not be loaded.'); setPhoto360(null); }}><Panorama url={photo360} /></Safe>}
        </Suspense>
        {apartment && view !== 'overview' && !photo360 && <Walk rooms={apartment.rooms} pad={pad} />}
        <Rig position={camera} target={target} look={view === 'pano' || Boolean(photo360)} autoRotate={spin} min={apartment ? 1 : 8} max={apartment ? 45 : 260} />
      </Stage>

      {/* top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-20 flex flex-wrap items-start justify-between gap-2 p-3">
        <div className="pointer-events-auto flex flex-wrap gap-2">
          {DESTINATIONS.map((d) => <Btn key={d.slug} on={d.slug === destination.slug} onClick={() => router.push(`/city?d=${d.slug}`)}>{d.name}</Btn>)}
        </div>
        <div className="pointer-events-auto flex flex-wrap gap-2">
          <Btn onClick={() => setNight(!night)}>{night ? 'Switch to day' : 'Switch to night'}</Btn>
          <Btn on={spin} onClick={() => setSpin(!spin)}>Auto-rotate</Btn>
          <Btn onClick={fullscreen}>Full screen</Btn>
        </div>
      </div>

      {/* side panel: everything clickable in 3D is also reachable here (keyboard and touch) */}
      <aside className="glass absolute bottom-3 left-3 right-3 z-20 max-h-[42%] overflow-y-auto !bg-black/70 p-4 text-sm sm:right-auto sm:top-16 sm:bottom-auto sm:max-h-[78%] sm:w-80">
        <nav className="mb-2 flex flex-wrap gap-1 text-xs text-white/50" aria-label="Breadcrumb">
          <button onClick={() => go({ b: null, f: null, a: null })}>{destination.name}</button>
          {building && <button onClick={() => go({ f: null, a: null })}>/ {building.name}</button>}
          {floor && <button onClick={() => go({ a: null })}>/ Floor {floor.level}</button>}
          {apartment && <span>/ Unit {apartment.unit_number}</span>}
        </nav>
        {props === null && <p>Loading…</p>}
        {error && <p className="mb-2 text-gold">{error}</p>}
        {modelNote && <p className="mb-2 text-red-400">{modelNote}</p>}

        {props && !building && (
          buildings.length === 0
            ? <p className="text-white/70">No verified buildings in {destination.name} yet. The skyline you see is scenery, not listings.</p>
            : <><p className="mb-2 text-white/70">Choose a building</p>{(props ?? []).flatMap((p) => p.buildings.map((b) => (
              <button key={b.id} className="mb-1 block w-full rounded-lg border border-white/10 px-3 py-2 text-left hover:border-gold" onClick={() => go({ b: b.id })}>{b.name}<span className="block text-xs text-white/50">{p.title} · {b.floors.length} floors{p.status !== 'approved' ? ` · preview (${p.status})` : ''}</span></button>)))}</>
        )}

        {building && !floor && (
          <><p className="font-semibold">{building.name}</p><p className="mb-2 text-white/50">{property?.title}</p>
            {building.floors.length === 0 ? <p>No floors have been added.</p> : <div className="grid grid-cols-3 gap-1">{[...building.floors].reverse().map((f) => <Btn key={f.id} onClick={() => go({ f: f.id })}>Floor {f.level}</Btn>)}</div>}</>
        )}

        {floor && !apartment && (
          <><p className="mb-2 font-semibold">Floor {floor.level} {floor.label}</p>
            {floor.apartments.length === 0 && <p>No apartments on this floor.</p>}
            {floor.apartments.map((a) => (
              <button key={a.id} className="mb-1 block w-full rounded-lg border border-white/10 px-3 py-2 text-left hover:border-gold" onClick={() => go({ a: a.id })}>
                Unit {a.unit_number} · {a.area_sqm} m² · {a.availability}
                <span className="block text-xs text-white/50">{a.rooms.map((r) => r.name).join(', ') || 'No room layout'}</span></button>))}</>
        )}

        {apartment && (
          <>
            <p className="font-semibold">Unit {apartment.unit_number}</p>
            <dl className="my-2 grid grid-cols-2 gap-1 text-xs"><dt className="text-white/50">Area</dt><dd>{apartment.area_sqm} m²</dd><dt className="text-white/50">Bedrooms / baths</dt><dd>{apartment.bedrooms} / {apartment.bathrooms}</dd>
              <dt className="text-white/50">{apartment.selling_price ? 'Selling price' : 'Price'}</dt><dd>{money(apartment.selling_price ?? apartment.price, property?.currency)}</dd><dt className="text-white/50">Availability</dt><dd>{apartment.availability}</dd></dl>
            {apartment.specifications && <p className="mb-2 whitespace-pre-line text-xs text-white/60">{apartment.specifications}</p>}
            {apartment.rooms.length === 0 ? <p className="text-gold">The lister has not provided a room layout for this unit.</p> : (
              <>
                <p className="eyebrow mt-3 mb-1">Camera</p>
                <div className="flex flex-wrap gap-1">
                  <Btn on={view === 'overview' && !photo360} onClick={() => { setView('overview'); setPhoto360(null); }}>Overview</Btn>
                  <Btn on={view === 'pano' && !photo360} onClick={() => { setView('pano'); setPhoto360(null); }}>360° look</Btn>
                </div>
                <p className="eyebrow mt-3 mb-1">Rooms</p>
                {apartment.rooms.map((r) => (
                  <div key={r.id} className="mb-1 flex gap-1">
                    <Btn on={view !== 'overview' && room?.id === r.id} onClick={() => { setRoomId(r.id); setPhoto360(null); setView(view === 'pano' ? 'pano' : 'room'); }}>{r.name}</Btn>
                    <Btn on={lights[r.id] ?? true} aria-label={`${r.name} light`} onClick={() => setLights((l) => ({ ...l, [r.id]: !(l[r.id] ?? true) }))}>Light {(lights[r.id] ?? true) ? 'ON' : 'OFF'}</Btn>
                  </div>
                ))}
                {view !== 'overview' && !photo360 && (
                  <div className="mt-2"><p className="text-xs text-white/50">Drag to look. Move with W A S D or hold:</p>
                    <div className="mt-1 flex gap-1">{([['Forward', 0, 1], ['Back', 0, -1], ['Left', -1, 0], ['Right', 1, 0]] as const).map(([l, x, z]) => (
                      <Btn key={l} onPointerDown={() => { pad.current = { x, z }; }} onPointerUp={() => { pad.current = { x: 0, z: 0 }; }} onPointerLeave={() => { pad.current = { x: 0, z: 0 }; }}>{l}</Btn>))}</div></div>
                )}
              </>
            )}
            {panoramas.length > 0 && <><p className="eyebrow mt-3 mb-1">Panoramas</p>{panoramas.map((a) => <div key={a.id}><Btn on={photo360 === assetUrl(a)} onClick={() => setPhoto360(photo360 === assetUrl(a) ? null : assetUrl(a))}>{a.title || '360° photo'}</Btn><span className="ml-2 text-[10px] text-white/40">{a.licence}</span></div>)}</>}
            {property && <Link className="btn-primary mt-3" href={`/properties/${property.id}`}>Property details & enquiry</Link>}
          </>
        )}
        {model && (building || apartment) && <div className="mt-2"><Btn on={showModel} onClick={() => { setShowModel(!showModel); setPhoto360(null); }}>Uploaded 3D model</Btn></div>}
      </aside>
    </div>
  );
}
