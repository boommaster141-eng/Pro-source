'use client';
import { ContactShadows, Environment, useGLTF, useTexture } from '@react-three/drei';
import { useFrame, useThree } from '@react-three/fiber';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';
import type { Room } from './data';
import { Label } from './Label';
import { quality, useTiled } from './common';

export const WALL = 2.8;
const M = '/assets/models/';
/** Photo-scanned CC0 furniture where Poly Haven has a suitable piece; the rest stays self-made. */
const REAL: Record<string, string> = { sofa: 'sofa', coffee_table: 'coffee_table', lounge_chair: 'lounge_chair', plant: 'plant', tv_unit: 'cabinet', dining_table: 'dining_table', dining_chair: 'dining_chair', nightstand: 'nightstand' };
const modelUrl = (m: string) => (REAL[m] ? `/assets/real/${REAL[m]}.glb` : `${M}${m}.glb`);
type Item = { model: string; label: string; x: number; z: number; r: number };

/** Furniture placement relative to the room centre, pushed against walls according to room size. */
export function furnish(r: Room): Item[] {
  const hw = r.width / 2, hd = r.depth / 2;
  const at = (model: string, label: string, x: number, z: number, rot = 0) => ({ model, label, x: Math.max(-hw + 0.5, Math.min(hw - 0.5, x)), z: Math.max(-hd + 0.4, Math.min(hd - 0.4, z)), r: rot });
  switch (r.type) {
    case 'living': return [at('sofa', 'Sofa', 0, -hd + 0.7), at('coffee_table', 'Coffee table', 0, -hd + 1.9), at('tv_unit', 'Media unit', 0, hd - 0.45, Math.PI), at('plant', 'Plant', -hw + 0.5, hd - 0.5), at('lounge_chair', 'Lounge chair', hw - 0.7, 0, -Math.PI / 2)];
    case 'bedroom': return [at('bed', 'Bed', 0, -hd + 1.3), at('nightstand', 'Nightstand', 1.3, -hd + 0.4), at('wardrobe', 'Wardrobe', -hw + 0.45, 0.6, Math.PI / 2), at('plant', 'Plant', hw - 0.45, -hd + 0.45)];
    case 'kitchen': return [at('kitchen_counter', 'Kitchen counter', 0, -hd + 0.45), at('dining_table', 'Dining table', 0, hd - 1.4), at('dining_chair', 'Chair', 0, hd - 0.7, Math.PI), at('dining_chair', 'Chair', 0, hd - 2.1)];
    case 'bathroom': return [at('bathtub', 'Bathtub', 0, -hd + 0.55), at('toilet', 'Toilet', hw - 0.45, 0.4, -Math.PI / 2), at('vanity', 'Vanity', -hw + 0.4, 0.5, Math.PI / 2)];
    case 'balcony': return [at('lounge_chair', 'Lounger', -1.2, 0, 0), at('plant', 'Planter', hw - 0.5, 0), at('plant', 'Planter', -hw + 0.5, 0)];
    default: return [at('plant', 'Plant', 0, 0)];
  }
}

function Furniture({ item, selected, onSelect }: { item: Item; selected: boolean; onSelect: () => void }) {
  const { scene } = useGLTF(modelUrl(item.model));
  const copy = useMemo(() => { const c = scene.clone(); c.traverse((o) => { o.castShadow = true; o.receiveShadow = true; }); return c; }, [scene]);
  const [turn, setTurn] = useState(0);
  return (
    <group position={[item.x, 0.02, item.z]} rotation={[0, item.r + turn, 0]} onClick={(e) => { e.stopPropagation(); if (selected) setTurn((t) => t + Math.PI / 4); else onSelect(); }}
      onPointerOver={() => { document.body.style.cursor = 'pointer'; }} onPointerOut={() => { document.body.style.cursor = ''; }}>
      <primitive object={copy} />
      {item.model === 'tv_unit' && <mesh castShadow position={[0, 1.35, -0.1]}><boxGeometry args={[1.5, 0.85, 0.04]} /><meshStandardMaterial color="#07080a" roughness={0.12} metalness={0.6} /></mesh>}
      {selected && <Label position={[0, 2, 0]} text={`${item.label} · click again to rotate`} />}
    </group>
  );
}

type Side = { axis: 'x' | 'z'; at: number; from: number; to: number };
const sides = (r: Room): Side[] => {
  const x0 = r.x - r.width / 2, x1 = r.x + r.width / 2, z0 = r.z - r.depth / 2, z1 = r.z + r.depth / 2;
  return [{ axis: 'x', at: z0, from: x0, to: x1 }, { axis: 'x', at: z1, from: x0, to: x1 }, { axis: 'z', at: x0, from: z0, to: z1 }, { axis: 'z', at: x1, from: z0, to: z1 }];
};
const touches = (s: Side, rooms: Room[], self: Room) => rooms.some((o) => o !== self && sides(o).some((t) => t.axis === s.axis && Math.abs(t.at - s.at) < 0.3 && Math.min(t.to, s.to) - Math.max(t.from, s.from) > 1.2));

function Segment({ s, from, to, y, h, color, glass }: { s: Side; from: number; to: number; y: number; h: number; color: string; glass?: boolean }) {
  const len = to - from, mid = (from + to) / 2;
  if (len <= 0.05 || h <= 0.02) return null;
  return (
    <mesh position={s.axis === 'x' ? [mid, y + h / 2, s.at] : [s.at, y + h / 2, mid]} raycast={glass ? () => null : undefined}>
      <boxGeometry args={s.axis === 'x' ? [len, h, glass ? 0.03 : 0.12] : [glass ? 0.03 : 0.12, h, len]} />
      {glass ? <meshStandardMaterial color="#bfe0ff" transparent opacity={0.16} roughness={0.05} metalness={0.6} depthWrite={false} /> : <Plaster color={color} />}
    </mesh>
  );
}

function Plaster({ color }: { color: string }) {
  const normal = useTiled('plaster-normal', 2);
  return <meshStandardMaterial color={color} normalMap={normal} normalScale={[0.35, 0.35]} roughness={0.92} />;
}

const SURFACE: Record<Room['type'], [string, string, number]> = { living: ['wood', '#ffffff', 0.55], bedroom: ['wood', '#e8ddd0', 0.6], kitchen: ['marble', '#d8d8da', 0.2], bathroom: ['marble', '#ffffff', 0.12], balcony: ['paving', '#b5ada2', 0.85], other: ['wood', '#d0c6ba', 0.6] };
function Floor({ r }: { r: Room }) {
  const [name, tint, roughness] = SURFACE[r.type];
  const map = useTiled(`${name}-color`, r.width / 2, r.depth / 2, true), normal = useTiled(`${name}-normal`, r.width / 2, r.depth / 2);
  return <mesh receiveShadow position={[r.x, -0.08, r.z]}><boxGeometry args={[r.width, 0.16, r.depth]} /><meshStandardMaterial map={map} normalMap={normal} color={tint} roughness={roughness} /></mesh>;
}

/** Exterior edges become windows (or a railing on balconies); shared edges get a doorway. `cut` lowers walls for the overview. */
function Walls({ room, rooms, cut }: { room: Room; rooms: Room[]; cut: boolean }) {
  return (
    <>{sides(room).map((s, i) => {
      const shared = touches(s, rooms, room);
      const h = cut ? 1.1 : WALL;
      if (room.type === 'balcony') return shared ? null : <group key={i}><Segment s={s} from={s.from} to={s.to} y={1.0} h={0.07} color="#c9a961" /><Segment s={s} from={s.from} to={s.to} y={0} h={1.0} color="" glass /></group>;
      if (shared) {
        const mid = (s.from + s.to) / 2, door = 0.65;
        return <group key={i}><Segment s={s} from={s.from} to={mid - door} y={0} h={h} color="#e7e2da" /><Segment s={s} from={mid + door} to={s.to} y={0} h={h} color="#e7e2da" /></group>;
      }
      const pier = 0.45;
      return (
        <group key={i}>
          <Segment s={s} from={s.from} to={s.to} y={0} h={0.6} color="#efebe4" />
          <Segment s={s} from={s.from} to={s.from + pier} y={0.6} h={h - 0.6} color="#efebe4" />
          <Segment s={s} from={s.to - pier} to={s.to} y={0.6} h={h - 0.6} color="#efebe4" />
          {!cut && <><Segment s={s} from={s.from + pier} to={s.to - pier} y={0.6} h={1.7} color="" glass /><Segment s={s} from={s.from} to={s.to} y={2.3} h={WALL - 2.3} color="#efebe4" /></>}
          {!cut && <Segment s={s} from={(s.from + s.to) / 2 - 0.03} to={(s.from + s.to) / 2 + 0.03} y={0.6} h={1.7} color="#22252d" />}
        </group>
      );
    })}</>
  );
}

export function Apartment3D({ rooms, lights, onToggle, cut, night }: { rooms: Room[]; lights: Record<string, boolean>; onToggle: (id: string) => void; cut: boolean; night: boolean }) {
  const [picked, setPicked] = useState<string | null>(null);
  return (
    <group onPointerMissed={() => setPicked(null)}>
      {quality() === 'software' ? <hemisphereLight args={['#fff4e0', '#4a3f33', night ? 0.4 : 0.9]} /> : <Environment files="/assets/env/interior.hdr" environmentIntensity={night ? 0.35 : 0.8} />}
      {quality() === 'high' && <ContactShadows position={[0, 0.012, 0]} scale={30} resolution={window.innerWidth >= 800 ? 1024 : 512} blur={1.8} opacity={0.55} far={1.2} frames={60} />}
      {rooms.map((r) => {
        const on = lights[r.id] ?? true;
        return (
          <group key={r.id}>
            <Floor r={r} />
            <Walls room={r} rooms={rooms} cut={cut} />
            <group position={[r.x, 0, r.z]}>
              {furnish(r).map((it, i) => <Furniture key={i} item={it} selected={picked === `${r.id}:${i}`} onSelect={() => setPicked(`${r.id}:${i}`)} />)}
              {r.type !== 'balcony' && !cut && <mesh position={[0, WALL, 0]} rotation={[Math.PI / 2, 0, 0]}><planeGeometry args={[r.width, r.depth]} /><meshStandardMaterial color="#f3f1ec" /></mesh>}
              <pointLight name={`light:${r.id}`} position={[0, 2.45, 0]} color="#ffd9a0" intensity={on ? (night ? 14 : 5) : 0} distance={Math.max(r.width, r.depth) + 2} />
              <mesh position={[0, 2.62, 0]}><cylinderGeometry args={[0.22, 0.26, 0.07, 24]} /><meshStandardMaterial color="#c9a961" emissive="#ffd9a0" emissiveIntensity={on ? 2 : 0} /></mesh>
              {/* wall switch: click it in the scene, or use the panel */}
              <group position={[r.width / 2 - 0.25, 0.95, r.depth / 2 - 0.25]} onClick={(e) => { e.stopPropagation(); onToggle(r.id); }}>
                <mesh name={`switch:${r.id}`}><boxGeometry args={[0.18, 0.24, 0.08]} /><meshStandardMaterial color="#ffffff" emissive={on ? '#3ddc84' : '#aa3344'} emissiveIntensity={0.6} /></mesh>
              </group>
            </group>
          </group>
        );
      })}
    </group>
  );
}

export function Panorama({ url }: { url: string }) {
  const tex = useTexture(url, (t) => { const x = t as THREE.Texture; x.colorSpace = THREE.SRGBColorSpace; });
  return <mesh scale={[-1, 1, 1]}><sphereGeometry args={[30, 64, 40]} /><meshBasicMaterial map={tex} side={THREE.DoubleSide} toneMapped={false} fog={false} /></mesh>;
}

/** Keyboard / on-screen walking. Moves camera and orbit target together, clamped to the apartment footprint. */
export function Walk({ rooms, pad }: { rooms: Room[]; pad: React.RefObject<{ x: number; z: number }> }) {
  const keys = useRef(new Set<string>());
  const { camera, controls } = useThree();
  const bounds = useMemo(() => new THREE.Box2().setFromPoints(rooms.flatMap((r) => [new THREE.Vector2(r.x - r.width / 2, r.z - r.depth / 2), new THREE.Vector2(r.x + r.width / 2, r.z + r.depth / 2)])), [rooms]);
  useEffect(() => {
    const down = (e: KeyboardEvent) => { if (/^(Key[WASD]|Arrow)/.test(e.code) && !(e.target instanceof HTMLInputElement)) { keys.current.add(e.code); e.preventDefault(); } };
    const up = (e: KeyboardEvent) => keys.current.delete(e.code);
    window.addEventListener('keydown', down); window.addEventListener('keyup', up);
    return () => { window.removeEventListener('keydown', down); window.removeEventListener('keyup', up); };
  }, []);
  useFrame((_, dt) => {
    const k = keys.current, c = controls as unknown as { target: THREE.Vector3; update: () => void; dispatchEvent: (e: { type: 'start' }) => void } | null;
    const fwd = (k.has('KeyW') || k.has('ArrowUp') ? 1 : 0) - (k.has('KeyS') || k.has('ArrowDown') ? 1 : 0) + pad.current!.z;
    const side = (k.has('KeyD') || k.has('ArrowRight') ? 1 : 0) - (k.has('KeyA') || k.has('ArrowLeft') ? 1 : 0) + pad.current!.x;
    if ((!fwd && !side) || !c) return;
    c.dispatchEvent({ type: 'start' }); // walking takes over from any camera fly-to
    const f = new THREE.Vector3().subVectors(c.target, camera.position).setY(0).normalize();
    const move = f.clone().multiplyScalar(fwd).add(new THREE.Vector3(-f.z, 0, f.x).multiplyScalar(side)).multiplyScalar(3 * Math.min(dt, 0.1));
    const next = camera.position.clone().add(move);
    const p = bounds.clampPoint(new THREE.Vector2(next.x, next.z), new THREE.Vector2());
    move.set(p.x - camera.position.x, 0, p.y - camera.position.z);
    camera.position.add(move); c.target.add(move); c.update();
  });
  return null;
}

