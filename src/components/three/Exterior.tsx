'use client';
import { Edges, useGLTF } from '@react-three/drei';
import { useMemo, useState } from 'react';
import * as THREE from 'three';
import { useFacade } from './common';
import { Label } from './Label';
import type { Building } from './data';

export const FLOOR_H = 3.2;
const TONE = { glass: '#5b7fb8', stone: '#c9b99c', residential: '#d6d2cb' };
const topLevel = (b: Building) => Math.max(0, ...b.floors.map((f) => f.level));
export const buildingHeight = (b: Building) => (topLevel(b) + 1) * FLOOR_H;

function Tower({ b, night, onPick }: { b: Building; night: boolean; onPick: () => void }) {
  const [hover, setHover] = useState(false);
  const h = buildingHeight(b);
  const { map, glow } = useFacade(TONE[b.style], 3, b.style === 'stone');
  const [tex, lit] = useMemo(() => [map, glow].map((t) => { const c = t.clone(); c.repeat.set(b.width / 48, h / 48); c.needsUpdate = true; return c; }), [map, glow, b.width, h]);
  return (
    <group position={[b.pos_x, 0, b.pos_z]}>
      <mesh castShadow receiveShadow name={`building:${b.id}`} position={[0, h / 2, 0]} onClick={(e) => { e.stopPropagation(); onPick(); }}
        onPointerOver={(e) => { e.stopPropagation(); setHover(true); document.body.style.cursor = 'pointer'; }} onPointerOut={() => { setHover(false); document.body.style.cursor = ''; }}>
        <boxGeometry args={[b.width, h, b.depth]} />
        <meshStandardMaterial map={tex} emissiveMap={hover ? null : lit} key={String(hover)} emissive={hover ? '#5a4820' : night ? '#ffffff' : '#000000'} emissiveIntensity={1.3} roughness={b.style === 'stone' ? 0.75 : 0.08} metalness={b.style === 'stone' ? 0.05 : 0.85} />
        {hover && <Edges color="#ffd980" />}
      </mesh>
      <mesh position={[0, h + 0.3, 0]}><boxGeometry args={[b.width * 0.7, 0.6, b.depth * 0.7]} /><meshStandardMaterial color="#c9a961" metalness={0.7} roughness={0.3} /></mesh>
      <Label position={[0, h + 3, 0]} text={b.name} onClick={onPick} />
    </group>
  );
}

export function CityBuildings({ buildings, night, onPick }: { buildings: Building[]; night: boolean; onPick: (b: Building) => void }) {
  return <>{buildings.map((b) => <Tower key={b.id} b={b} night={night} onPick={() => onPick(b)} />)}</>;
}

/** Plan view of a floor: apartments share the plate in a grid. */
export function plateSlots(b: Building, count: number) {
  const cols = Math.ceil(Math.sqrt(count || 1)), rows = Math.ceil((count || 1) / cols);
  return Array.from({ length: count }, (_, i) => ({ x: -b.width / 2 + ((i % cols) + 0.5) * (b.width / cols), z: -b.depth / 2 + (Math.floor(i / cols) + 0.5) * (b.depth / rows), w: b.width / cols - 0.25, d: b.depth / rows - 0.25 }));
}

const AVAIL: Record<string, string> = { available: '#2b50e0', reserved: '#c9a961', sold: '#7a2e3a', unavailable: '#555a66' };

/** Exploded view of one building, centred at the origin. */
export function BuildingModel({ b, night, floorId, onFloor, onApartment }: { b: Building; night: boolean; floorId: string | null; onFloor: (id: string) => void; onApartment: (id: string) => void }) {
  const [hover, setHover] = useState<string | null>(null);
  const selected = b.floors.find((f) => f.id === floorId);
  const pointer = (id: string) => ({
    onPointerOver: (e: { stopPropagation: () => void }) => { e.stopPropagation(); setHover(id); document.body.style.cursor = 'pointer'; },
    onPointerOut: () => { setHover(null); document.body.style.cursor = ''; },
  });
  return (
    <group>
      {b.floors.map((f) => {
        const active = f.id === floorId;
        // lift the floors above the selection so its plate is visible from above
        const y = f.level * FLOOR_H + (selected && f.level > selected.level ? FLOOR_H * 3 : 0);
        return (
          <group key={f.id} position={[0, y, 0]}>
            <mesh position={[0, 0.15, 0]}><boxGeometry args={[b.width + 0.4, 0.3, b.depth + 0.4]} /><meshStandardMaterial color="#d9d5cc" roughness={0.6} /></mesh>
            {!active && (
              <mesh name={`floor:${f.id}`} position={[0, FLOOR_H / 2 + 0.15, 0]} onClick={(e) => { e.stopPropagation(); onFloor(f.id); }} {...pointer(f.id)}>
                <boxGeometry args={[b.width, FLOOR_H - 0.3, b.depth]} />
                <meshStandardMaterial color={hover === f.id ? '#e3c87d' : TONE[b.style]} transparent opacity={selected ? 0.18 : 0.82} metalness={0.5} roughness={0.15}
                  emissive={night ? '#ffc973' : '#000000'} emissiveIntensity={night ? 0.25 : 0} />
                <Edges color="#c9a961" />
              </mesh>
            )}
            {active && plateSlots(b, f.apartments.length).map((s, i) => {
              const a = f.apartments[i];
              return (
                <group key={a.id} position={[s.x, 0.3, s.z]}>
                  <mesh name={`apartment:${a.id}`} position={[0, 0.4, 0]} onClick={(e) => { e.stopPropagation(); onApartment(a.id); }} {...pointer(a.id)}>
                    <boxGeometry args={[s.w, 0.8, s.d]} />
                    <meshStandardMaterial color={AVAIL[a.availability]} emissive={hover === a.id ? '#ffd980' : '#000000'} emissiveIntensity={0.5} transparent opacity={0.9} />
                    <Edges color="#ffffff" />
                  </mesh>
                  <Label position={[0, 1.6, 0]} text={a.unit_number} />
                </group>
              );
            })}
          </group>
        );
      })}
    </group>
  );
}

export function UploadedModel({ url, size }: { url: string; size: number }) {
  const { scene } = useGLTF(url);
  return <Fitted object={scene.clone()} size={size} />;
}
function Fitted({ object, size }: { object: THREE.Object3D; size: number }) {
  const box = new THREE.Box3().setFromObject(object);
  const dim = box.getSize(new THREE.Vector3()), mid = box.getCenter(new THREE.Vector3());
  const s = size / (Math.max(dim.x, dim.y, dim.z) || 1);
  return <group scale={s}><primitive object={object} position={[-mid.x, -box.min.y, -mid.z]} /></group>;
}
