'use client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Stars } from '@react-three/drei';
import { useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';

export type Vec = [number, number, number];
export type Style = 'dubai' | 'milan' | 'rome' | 'tokyo' | 'shanghai';

export function useWebgl() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => { try { const c = document.createElement('canvas'); setOk(Boolean(c.getContext('webgl2'))); } catch { setOk(false); } }, []);
  return ok;
}

export function Stage({ children, camera, fov = 50 }: { children: React.ReactNode; camera: Vec; fov?: number }) {
  const webgl = useWebgl();
  if (webgl === false) return <div className="grid h-full place-items-center p-6 text-center text-white/60">3D needs WebGL 2, which this browser or device has disabled.</div>;
  if (webgl === null) return null;
  return (
    <Canvas dpr={[1, 1.75]} camera={{ position: camera, fov, near: 0.1, far: 1500 }} gl={{ antialias: true }}
      onCreated={({ gl, camera: cam, scene }) => { Object.assign(gl.domElement, { __three: { camera: cam, scene } }); }}>
      {children}
    </Canvas>
  );
}

/** Flies to a viewpoint when `position`/`target` change, then hands control back to the user. */
export function Rig({ position, target, look = false, autoRotate = false, min = 2, max = 300 }: { position: Vec; target: Vec; look?: boolean; autoRotate?: boolean; min?: number; max?: number }) {
  const controls = useRef<React.ComponentRef<typeof OrbitControls>>(null);
  const { camera } = useThree();
  const flying = useRef(true);
  const goal = useMemo(() => ({ p: new THREE.Vector3(...position), t: new THREE.Vector3(...target) }), [position.join(), target.join()]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { flying.current = true; }, [goal]);
  useFrame((_, dt) => {
    const c = controls.current;
    if (!c || !flying.current) return;
    const k = 1 - Math.exp(-4 * Math.min(dt, 0.25));
    camera.position.lerp(goal.p, k); c.target.lerp(goal.t, k); c.update();
    if (camera.position.distanceTo(goal.p) < 0.05) flying.current = false;
  });
  return (
    <OrbitControls ref={controls} makeDefault enableDamping autoRotate={autoRotate} autoRotateSpeed={0.5} onStart={() => { flying.current = false; }}
      enableZoom={!look} enablePan={!look} rotateSpeed={look ? -0.4 : 0.8} minDistance={look ? 0.01 : min} maxDistance={look ? 1 : max} maxPolarAngle={look ? Math.PI * 0.95 : Math.PI / 2.05} />
  );
}

export function Atmosphere({ night, style }: { night: boolean; style: Style }) {
  const day = { dubai: '#a9c8e8', milan: '#b7c9dc', rome: '#d8c9b0', tokyo: '#b9c6da', shanghai: '#aebfce' }[style];
  const sky = night ? '#050713' : day;
  return (
    <>
      <color attach="background" args={[sky]} />
      <fog attach="fog" args={[sky, 120, 520]} />
      <hemisphereLight args={[night ? '#31406e' : '#ffffff', night ? '#05060a' : '#8a7a62', night ? 0.55 : 1.3]} />
      <directionalLight position={night ? [-40, 60, -30] : [60, 90, 40]} intensity={night ? 0.25 : 1.8} color={night ? '#8fa6ff' : '#fff1d6'} />
      {night && <Stars radius={600} depth={60} count={1500} factor={8} fade />}
    </>
  );
}

const rand = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Canvas texture of a window grid; `lit` panes glow at night. */
export function useWindows(base: string, night: boolean, cols: number, rows: number, seed = 7) {
  const tex = useMemo(() => {
    const c = document.createElement('canvas'); c.width = 128; c.height = 256;
    const g = c.getContext('2d')!; const r = rand(seed);
    g.fillStyle = night ? '#0b0e18' : base; g.fillRect(0, 0, 128, 256);
    for (let y = 0; y < 16; y++) for (let x = 0; x < 8; x++) {
      const lit = r() > 0.62;
      g.fillStyle = night ? (lit ? (r() > 0.3 ? '#ffd58a' : '#9fc4ff') : '#141a2a') : (lit ? '#dbeafe' : '#7f9bc4');
      g.fillRect(x * 16 + 3, y * 16 + 3, 10, 10);
    }
    const t = new THREE.CanvasTexture(c);
    t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.repeat.set(cols / 8, rows / 16);
    return t;
  }, [base, night, cols, rows, seed]);
  useEffect(() => () => tex.dispose(), [tex]);
  return tex;
}

const PALETTE: Record<Style, { tone: string; min: number; max: number }> = {
  dubai: { tone: '#8ea3bd', min: 12, max: 55 }, milan: { tone: '#b9b1a4', min: 6, max: 26 }, rome: { tone: '#c49a74', min: 4, max: 12 },
  tokyo: { tone: '#8b93a3', min: 8, max: 38 }, shanghai: { tone: '#7f97ad', min: 12, max: 50 },
};

/** Unclickable background skyline. It is scenery and never represents a listing. */
function Backdrop({ style, night }: { style: Style; night: boolean }) {
  const p = PALETTE[style];
  const items = useMemo(() => {
    const r = rand(style.length * 991 + style.charCodeAt(0));
    return Array.from({ length: 170 }, () => {
      const a = r() * Math.PI * 2, d = 85 + r() * 150;
      return { x: Math.cos(a) * d, z: Math.sin(a) * d, w: 5 + r() * 8, h: p.min + r() * r() * (p.max - p.min) };
    }).filter((b) => !(style === 'dubai' || style === 'shanghai') || b.z < 90);
  }, [style, p.min, p.max]);
  const tex = useWindows(p.tone, night, 8, 20, 11);
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = new THREE.Object3D();
    items.forEach((b, i) => { m.position.set(b.x, b.h / 2, b.z); m.scale.set(b.w, b.h, b.w); m.updateMatrix(); ref.current!.setMatrixAt(i, m.matrix); });
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [items]);
  return (
    <instancedMesh key={items.length} ref={ref} args={[undefined, undefined, items.length]} raycast={() => null} frustumCulled={false}>
      <boxGeometry />
      <meshStandardMaterial map={tex} emissiveMap={tex} emissive={night ? '#ffffff' : '#000000'} emissiveIntensity={0.7} roughness={0.5} metalness={0.2} />
    </instancedMesh>
  );
}

const M = ({ c, night, glow = 0.15 }: { c: string; night: boolean; glow?: number }) => <meshStandardMaterial color={c} emissive={c} emissiveIntensity={night ? glow : 0} roughness={0.45} metalness={0.35} />;

/** Original, simplified silhouettes that give each destination its character. */
function Landmarks({ style, night }: { style: Style; night: boolean }) {
  if (style === 'dubai') return (
    <group position={[-25, 0, -110]}>
      {[[9, 40], [7, 62], [5, 82], [3.2, 98], [1.8, 112]].map(([r, h], i) => <mesh key={i} position={[Math.sin(i * 2.1) * 1.6, h / 2, Math.cos(i * 2.1) * 1.6]}><cylinderGeometry args={[r * 0.6, r, h, 3 + i]} /><M c="#b7c6dc" night={night} /></mesh>)}
      <mesh position={[0, 126, 0]}><cylinderGeometry args={[0.1, 0.8, 30, 6]} /><M c="#dfe8f5" night={night} glow={0.6} /></mesh>
    </group>
  );
  if (style === 'milan') return (
    <group position={[0, 0, -95]}>
      <mesh position={[0, 8, 0]}><boxGeometry args={[34, 16, 14]} /><M c="#e6ded0" night={night} glow={0.25} /></mesh>
      {Array.from({ length: 11 }, (_, i) => <mesh key={i} position={[(i - 5) * 3.2, 16 + (7 - Math.abs(i - 5)), 0]}><coneGeometry args={[0.8, 2 * (7 - Math.abs(i - 5)), 6]} /><M c="#efe8da" night={night} glow={0.25} /></mesh>)}
      <mesh position={[45, 30, -10]}><cylinderGeometry args={[5, 5, 60, 24]} /><M c="#8fb0c4" night={night} /></mesh>
    </group>
  );
  if (style === 'rome') return (
    <group position={[0, 0, -95]}>
      <group position={[-28, 0, 10]}>
        {[0, 1, 2].map((level) => Array.from({ length: 28 }, (_, i) => { const a = (i / 28) * Math.PI * 2; return <mesh key={`${level}-${i}`} position={[Math.cos(a) * 17, 2.5 + level * 5, Math.sin(a) * 12]}><boxGeometry args={[1.4, 4, 1.4]} /><M c="#d2ab82" night={night} glow={0.3} /></mesh>; }))}
        {[5, 10, 15].map((y) => <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]} scale={[1, 12 / 17, 1]}><torusGeometry args={[17, 0.7, 6, 56]} /><M c="#c99d73" night={night} /></mesh>)}
      </group>
      <group position={[32, 0, -8]}>
        <mesh position={[0, 7, 0]}><cylinderGeometry args={[13, 13, 14, 32]} /><M c="#e0cdb0" night={night} glow={0.2} /></mesh>
        <mesh position={[0, 14, 0]}><sphereGeometry args={[11, 32, 16, 0, Math.PI * 2, 0, Math.PI / 2]} /><M c="#8fa29b" night={night} glow={0.25} /></mesh>
        <mesh position={[0, 27, 0]}><cylinderGeometry args={[1.5, 1.5, 5, 10]} /><M c="#e0cdb0" night={night} /></mesh>
      </group>
    </group>
  );
  if (style === 'tokyo') return (
    <group position={[30, 0, -95]}>
      {[[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([x, z], i) => <mesh key={i} position={[x * 6, 30, z * 6]} rotation={[z * 0.19, 0, -x * 0.19]}><cylinderGeometry args={[0.45, 0.9, 62, 6]} /><M c="#e2542f" night={night} glow={0.7} /></mesh>)}
      {[18, 38, 58].map((y, i) => <mesh key={y} position={[0, y, 0]}><boxGeometry args={[11 - i * 3.5, 2.5, 11 - i * 3.5]} /><M c="#f4efe6" night={night} glow={0.5} /></mesh>)}
      <mesh position={[0, 74, 0]}><cylinderGeometry args={[0.15, 0.6, 28, 8]} /><M c="#e2542f" night={night} glow={0.7} /></mesh>
    </group>
  );
  return (
    <group position={[0, 0, -105]}>
      <mesh position={[-30, 40, 0]}><cylinderGeometry args={[1.2, 1.6, 80, 12]} /><M c="#c7c9d6" night={night} /></mesh>
      {[[22, 7], [52, 5], [80, 2.4]].map(([y, r]) => <mesh key={y} position={[-30, y, 0]}><sphereGeometry args={[r, 24, 16]} /><M c="#c4546f" night={night} glow={0.7} /></mesh>)}
      {Array.from({ length: 14 }, (_, i) => <mesh key={i} position={[18, i * 6.5 + 3.25, 0]} rotation={[0, i * 0.12, 0]} scale={[1 - i * 0.035, 1, 1 - i * 0.035]}><cylinderGeometry args={[8, 8.2, 6.4, 3]} /><M c="#8fc0d6" night={night} glow={0.3} /></mesh>)}
      <mesh position={[42, 37, 8]}><boxGeometry args={[10, 74, 7]} /><M c="#9db4c8" night={night} /></mesh>
    </group>
  );
}

export function Scenery({ style, night }: { style: Style; night: boolean }) {
  const waterfront = style === 'dubai' || style === 'shanghai';
  return (
    <group>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}><circleGeometry args={[600, 64]} /><meshStandardMaterial color={night ? '#0a0d15' : style === 'dubai' ? '#cdb892' : style === 'rome' ? '#a9916f' : '#767c86'} roughness={1} /></mesh>
      {waterfront && <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 180]}><planeGeometry args={[800, 190]} /><meshStandardMaterial color={night ? '#081a35' : '#2f7fa8'} roughness={0.15} metalness={0.6} /></mesh>}
      {[-70, -23, 23, 70].map((v) => (
        <group key={v}>
          <mesh position={[v, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[4, 150]} /><meshStandardMaterial color={night ? '#1b1d2b' : '#3d414b'} emissive="#c9a961" emissiveIntensity={night ? 0.12 : 0} /></mesh>
          <mesh position={[0, 0.03, v]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[150, 4]} /><meshStandardMaterial color={night ? '#1b1d2b' : '#3d414b'} emissive="#c9a961" emissiveIntensity={night ? 0.12 : 0} /></mesh>
        </group>
      ))}
      <Backdrop style={style} night={night} />
      <Landmarks style={style} night={night} />
    </group>
  );
}
