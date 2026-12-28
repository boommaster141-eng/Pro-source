'use client';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, useTexture } from '@react-three/drei';
import { Suspense, useEffect, useMemo, useRef, useState } from 'react';
import * as THREE from 'three';

export type Vec = [number, number, number];
export type Style = 'dubai' | 'milan' | 'rome' | 'tokyo' | 'shanghai';

export function useWebgl() {
  const [ok, setOk] = useState<boolean | null>(null);
  useEffect(() => { try { const c = document.createElement('canvas'); setOk(Boolean(c.getContext('webgl2'))); } catch { setOk(false); } }, []);
  return ok;
}

export type Quality = 'high' | 'phone' | 'software';
/** Picks a render budget for the device. `?quality=high` (or phone, software) overrides it. */
export function quality(): Quality {
  if (typeof window === 'undefined') return 'high';
  const forced = new URLSearchParams(window.location.search).get('quality');
  if (forced === 'high' || forced === 'phone' || forced === 'software') return forced;
  if (cached === null) {
    const gl = document.createElement('canvas').getContext('webgl2');
    const info = gl?.getExtension('WEBGL_debug_renderer_info');
    cached = /swiftshader|llvmpipe|software/i.test(info ? String(gl!.getParameter(info.UNMASKED_RENDERER_WEBGL)) : '');
    gl?.getExtension('WEBGL_lose_context')?.loseContext();
  }
  return cached ? 'software' : window.innerWidth < 800 ? 'phone' : 'high';
}
let cached: boolean | null = null;

export function Stage({ children, camera, fov = 50 }: { children: React.ReactNode; camera: Vec; fov?: number }) {
  const webgl = useWebgl();
  if (webgl === false) return <div className="grid h-full place-items-center p-6 text-center text-white/60">3D needs WebGL 2, which this browser or device has disabled.</div>;
  if (webgl === null) return null;
  return (
    <Canvas shadows={quality() === 'high'} dpr={quality() === 'high' ? [1, 1.75] : quality() === 'phone' ? [1, 1.25] : 0.6} camera={{ position: camera, fov, near: 0.1, far: 2500 }} gl={{ antialias: true }}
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

const HORIZON = { night: '#3a3550', day: '#c3d0dc' };

/** Photographed sky (Poly Haven) used both as backdrop and as the light that glass and metal reflect. */
function PhotoSky({ night }: { night: boolean }) {
  const map = useTexture(`/assets/env/sky-${night ? 'dusk' : 'day'}.jpg`, (t) => { const x = t as THREE.Texture; x.mapping = THREE.EquirectangularReflectionMapping; x.colorSpace = THREE.SRGBColorSpace; });
  const scene = useThree((s) => s.scene);
  useEffect(() => {
    scene.background = map; scene.environment = quality() === 'software' ? null : map;
    scene.backgroundIntensity = night ? 0.6 : 1; scene.environmentIntensity = night ? 0.7 : 1;
    return () => { scene.background = null; scene.environment = null; };
  }, [scene, map, night]);
  return null;
}

export function Atmosphere({ night }: { night: boolean; style: Style }) {
  return (
    <>
      <Suspense fallback={<color attach="background" args={[HORIZON[night ? 'night' : 'day']]} />}><PhotoSky night={night} /></Suspense>
      <fog attach="fog" args={[HORIZON[night ? 'night' : 'day'], 220, 760]} />
      <hemisphereLight args={[night ? '#5566a0' : '#dfeaff', night ? '#0a0806' : '#6a5c48', night ? 0.35 : 0.4]} />
      <directionalLight position={night ? [-60, 40, -30] : [60, 90, 40]} intensity={night ? 0.7 : 2.4} color={night ? '#ffb48a' : '#fff0d0'} castShadow shadow-mapSize={[2048, 2048]} shadow-bias={-0.0004}
        shadow-camera-left={-120} shadow-camera-right={120} shadow-camera-top={120} shadow-camera-bottom={-120} shadow-camera-far={350} />
    </>
  );
}

const rand = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;

/** Facade maps: `map` is the glass and frame grid, `glow` the rooms lit after dark. One tile is 8 bays x 8 floors. */
export function useFacade(base: string, seed = 7, stone = false) {
  const maps = useMemo(() => {
    const draw = (paint: (g: CanvasRenderingContext2D, r: () => number) => void) => {
      const c = document.createElement('canvas'); c.width = c.height = 512;
      paint(c.getContext('2d')!, rand(seed));
      const t = new THREE.CanvasTexture(c);
      t.wrapS = t.wrapT = THREE.RepeatWrapping; t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
      return t;
    };
    const pane = stone ? { x: 9, y: 7, w: 14, h: 20 } : { x: 1, y: 3, w: 30, h: 27 };
    const map = draw((g, r) => {
      g.fillStyle = stone ? base : '#2a2f38'; g.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 16; y++) for (let x = 0; x < 16; x++) {
        g.fillStyle = stone ? '#28303c' : base; g.fillRect(x * 32 + pane.x, y * 32 + pane.y, pane.w, pane.h);
        g.fillStyle = `rgba(${r() > 0.5 ? '255,255,255' : '0,10,30'},${r() * 0.16})`; g.fillRect(x * 32 + pane.x, y * 32 + pane.y, pane.w, pane.h);
      }
      if (stone) for (let y = 0; y < 16; y++) { g.fillStyle = 'rgba(0,0,0,0.18)'; g.fillRect(0, y * 32 + 29, 512, 2); }
    });
    const glow = draw((g, r) => {
      g.fillStyle = '#000'; g.fillRect(0, 0, 512, 512);
      for (let y = 0; y < 16; y++) { const floor = r(); for (let x = 0; x < 16; x++) {
        if (r() > (floor > 0.85 ? 0.75 : 0.2)) continue;
        const v = 0.35 + r() * 0.65; g.fillStyle = r() > 0.2 ? `rgba(255,196,120,${v})` : `rgba(190,214,255,${v})`;
        g.fillRect(x * 32 + pane.x + 1, y * 32 + pane.y + 2, pane.w - 2, pane.h * (0.5 + r() * 0.4));
      } }
    });
    return { map, glow };
  }, [base, seed, stone]);
  useEffect(() => () => { maps.map.dispose(); maps.glow.dispose(); }, [maps]);
  return maps;
}

/** Keeps windows about 3 m wide on every instanced building, whatever its size; roofs stay plain. */
const metricUv = (shader: { vertexShader: string }) => {
  shader.vertexShader = shader.vertexShader.replace('#include <uv_vertex>', `#include <uv_vertex>
  #if defined(USE_INSTANCING) && defined(USE_MAP)
    float wide = abs(normal.x) > 0.5 ? length(instanceMatrix[2].xyz) : length(instanceMatrix[0].xyz);
    vec2 metric = abs(normal.y) > 0.5 ? vec2(0.001) : uv * vec2(wide, length(instanceMatrix[1].xyz)) / 48.0;
    vMapUv = metric;
    #ifdef USE_EMISSIVEMAP
      vEmissiveMapUv = metric;
    #endif
  #endif`);
};

/** Tiled CC0 texture at a given repeat. */
export function useTiled(name: string, x: number, y = x, color = false) {
  const source = useTexture(`/assets/tex/${name}.jpg`);
  return useMemo(() => {
    const t = source.clone(); t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(x, y); t.anisotropy = 8;
    if (color) t.colorSpace = THREE.SRGBColorSpace; t.needsUpdate = true; return t;
  }, [source, x, y, color]);
}

const PALETTE: Record<Style, { tone: string; min: number; max: number }> = {
  dubai: { tone: '#7f9bb8', min: 12, max: 55 }, milan: { tone: '#b9b1a4', min: 6, max: 26 }, rome: { tone: '#c49a74', min: 4, max: 12 },
  tokyo: { tone: '#8b93a3', min: 8, max: 38 }, shanghai: { tone: '#7f97ad', min: 12, max: 50 },
};

type Box = { x: number; y: number; z: number; w: number; h: number; d: number; turn: number };

function Instances({ items, children }: { items: Box[]; children: React.ReactNode }) {
  const ref = useRef<THREE.InstancedMesh>(null);
  useEffect(() => {
    const m = new THREE.Object3D();
    items.forEach((b, i) => { m.position.set(b.x, b.y, b.z); m.rotation.y = b.turn; m.scale.set(b.w, b.h, b.d); m.updateMatrix(); ref.current!.setMatrixAt(i, m.matrix); });
    ref.current!.instanceMatrix.needsUpdate = true;
  }, [items]);
  return (
    <instancedMesh castShadow receiveShadow key={items.length} ref={ref} args={[undefined, undefined, items.length]} raycast={() => null} frustumCulled={false}>
      <boxGeometry />
      {children}
    </instancedMesh>
  );
}

/** Unclickable background skyline. It is scenery and never represents a listing. */
function Backdrop({ style, night }: { style: Style; night: boolean }) {
  const p = PALETTE[style];
  const waterfront = style === 'dubai' || style === 'shanghai';
  const city = useMemo(() => {
    const r = rand(style.length * 991 + style.charCodeAt(0));
    const bodies: Box[] = [], trims: Box[] = [], masts: Box[] = [];
    for (let i = 0; i < 300; i++) {
      const a = r() * Math.PI * 2, dist = 82 + r() * 180;
      const x = Math.cos(a) * dist, z = Math.sin(a) * dist, w = 5 + r() * 7, d = 5 + r() * 7, turn = r() > 0.7 ? r() * Math.PI : 0;
      const downtown = z < -40 && Math.abs(x) < 120 ? 1.35 : 1;
      const h = (p.min + r() * r() * (p.max - p.min)) * downtown;
      if (waterfront && z > 74) continue;
      bodies.push({ x, y: h / 2, z, w, d, h, turn });
      let top = h, tw = w, td = d;
      if (h > p.max * 0.45) {
        for (let tier = 0; tier < 1 + Math.floor(r() * 2); tier++) {
          tw *= 0.72; td *= 0.72; const th = h * (0.12 + r() * 0.1);
          trims.push({ x, y: top + 0.15, z, w: tw / 0.72 + 0.3, d: td / 0.72 + 0.3, h: 0.3, turn });
          bodies.push({ x, y: top + th / 2, z, w: tw, d: td, h: th, turn }); top += th;
        }
        masts.push({ x, y: top + h * 0.07, z, w: 0.3, d: 0.3, h: h * 0.14, turn });
      }
      trims.push({ x, y: top + 0.15, z, w: tw + 0.2, d: td + 0.2, h: 0.3, turn });
    }
    return { bodies, trims, masts };
  }, [style, p.min, p.max, waterfront]);
  const stone = style === 'rome' || style === 'milan';
  const facade = useFacade(p.tone, 11, stone);
  return (
    <>
      <Instances items={city.bodies}><meshStandardMaterial map={facade.map} emissiveMap={facade.glow} emissive={night ? '#ffffff' : '#000000'} emissiveIntensity={1.3} roughness={stone ? 0.75 : 0.08} metalness={stone ? 0.05 : 0.85} onBeforeCompile={metricUv} /></Instances>
      <Instances items={city.trims}><meshStandardMaterial color={stone ? '#b8aa92' : '#8d939c'} metalness={0.7} roughness={0.35} /></Instances>
      <Instances items={city.masts}><meshStandardMaterial color="#aeb4be" metalness={0.9} roughness={0.25} /></Instances>
    </>
  );
}

const M = ({ c, night, glow = 0.15 }: { c: string; night: boolean; glow?: number }) => <meshStandardMaterial color={c} emissive={c} emissiveIntensity={night ? glow : 0} roughness={0.22} metalness={0.75} />;

/** Original, simplified silhouettes that give each destination its character. */
function Landmarks({ style, night }: { style: Style; night: boolean }) {
  if (style === 'dubai') return (
    <group position={[-25, 0, -110]}>
      {[[9, 40], [7, 62], [5, 82], [3.2, 98], [1.8, 112]].map(([r, h], i) => <mesh key={i} position={[Math.sin(i * 2.1) * 1.6, h / 2, Math.cos(i * 2.1) * 1.6]}><cylinderGeometry args={[r * 0.6, r, h, 3 + i]} /><M c="#b7c6dc" night={night} /></mesh>)}
      <mesh position={[0, 126, 0]}><cylinderGeometry args={[0.1, 0.8, 30, 6]} /><M c="#dfe8f5" night={night} glow={0.6} /></mesh>
      {night && Array.from({ length: 26 }, (_, i) => { const y = 6 + i * 4.1, r = y < 40 ? 7 : y < 62 ? 5.3 : y < 82 ? 3.8 : y < 98 ? 2.4 : 1.3; return <mesh key={y} position={[0, y, 0]} rotation={[Math.PI / 2, 0, 0]}><torusGeometry args={[r, 0.12, 4, 28]} /><meshBasicMaterial color={i % 5 === 4 ? '#ffe3a6' : '#7f9cff'} /></mesh>; })}
      {night && <mesh position={[0, 142, 0]}><sphereGeometry args={[0.9, 12, 12]} /><meshBasicMaterial color="#fff1c9" /></mesh>}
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

/** Street lamps along the road grid. */
function Lamps() {
  const positions = useMemo(() => new Float32Array([-70, -23, 23, 70].flatMap((v) => Array.from({ length: 30 }, (_, i) => -72 + i * 5).flatMap((t) => [v + 2.4, 0.9, t, t, 0.9, v + 2.4]))), []);
  return <points raycast={() => null}><bufferGeometry><bufferAttribute attach="attributes-position" args={[positions, 3]} /></bufferGeometry><pointsMaterial color="#ffd48a" size={0.6} sizeAttenuation transparent opacity={0.9} /></points>;
}

function Water({ night }: { night: boolean }) {
  const normal = useTiled('water-normal', 40, 12);
  useFrame((_, dt) => { normal.offset.x += dt * 0.012; normal.offset.y += dt * 0.008; });
  return <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 180]}><planeGeometry args={[800, 190]} /><meshStandardMaterial color={night ? '#1a2a44' : '#3f7288'} normalMap={normal} normalScale={[0.6, 0.6]} roughness={0.08} metalness={0.95} /></mesh>;
}

function Ground({ style, night }: { style: Style; night: boolean }) {
  const map = useTiled('paving-color', 200, 200, true), normal = useTiled('paving-normal', 200);
  const tint = night ? '#2a2c36' : style === 'dubai' ? '#f0dcb8' : style === 'rome' ? '#d9bd98' : '#b9bcc2';
  return <mesh receiveShadow rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.05, 0]}><circleGeometry args={[800, 64]} /><meshStandardMaterial map={map} normalMap={normal} color={tint} roughness={0.95} envMapIntensity={0.4} /></mesh>;
}

export function Scenery({ style, night }: { style: Style; night: boolean }) {
  const waterfront = style === 'dubai' || style === 'shanghai';
  return (
    <group>
      <Suspense fallback={null}>
        <Ground style={style} night={night} />
        {waterfront && <Water night={night} />}
      </Suspense>
      {[-70, -23, 23, 70].flatMap((v) => [[v, 0, 6, 150], [0, v, 150, 6]].map(([x, z, w, d], i) => (
        <mesh receiveShadow key={`${v}-${i}`} position={[x, 0.02 + i * 0.01, z]} rotation={[-Math.PI / 2, 0, 0]}><planeGeometry args={[w, d]} /><meshStandardMaterial color={night ? '#14151c' : '#3a3d44'} roughness={0.7} emissive="#c9883f" emissiveIntensity={night ? 0.06 : 0} /></mesh>
      )))}
      {night && <Lamps />}
      <Backdrop style={style} night={night} />
      <Landmarks style={style} night={night} />
    </group>
  );
}
