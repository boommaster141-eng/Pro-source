'use client';
import { Canvas, useFrame } from '@react-three/fiber';
import { useEffect, useRef, useState } from 'react';
import * as THREE from 'three';
import { Skyline } from '@/components/ui/art';
import { Atmosphere, Scenery, useWebgl } from './common';

/** Slow drifting camera with slight pointer parallax. It takes no input of its own, so the page scrolls normally. */
function Cinematic() {
  const mouse = useRef({ x: 0, y: 0 });
  const look = useRef(new THREE.Vector3());
  useEffect(() => {
    const move = (e: PointerEvent) => { mouse.current = { x: e.clientX / window.innerWidth - 0.5, y: e.clientY / window.innerHeight - 0.5 }; };
    window.addEventListener('pointermove', move);
    return () => window.removeEventListener('pointermove', move);
  }, []);
  useFrame(({ camera, clock, size }) => {
    const still = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const t = still ? 0 : clock.elapsedTime;
    const narrow = size.width / size.height < 1;
    camera.position.set((narrow ? -5 : 25) + Math.sin(t * 0.07) * 16 + mouse.current.x * 8, 24 + Math.sin(t * 0.05) * 3 - mouse.current.y * 5, narrow ? 250 : 205);
    look.current.set(narrow ? -24 : -105, narrow ? 62 : 48, -75);
    camera.lookAt(look.current);
  });
  return null;
}

/** Cinematic landing skyline. Purely scenery: it contains no listings. */
export function HeroCity() {
  const webgl = useWebgl();
  const box = useRef<HTMLDivElement>(null);
  const [visible, setVisible] = useState(true);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const watch = new IntersectionObserver(([e]) => setVisible(e.isIntersecting));
    watch.observe(box.current!);
    return () => watch.disconnect();
  }, []);
  return (
    <div ref={box} className="pointer-events-none absolute inset-0" aria-label="3D city skyline" role="img">
      <Skyline city="dubai" className="absolute inset-0 h-full w-full" />
      {webgl && (
        <Canvas className={`transition-opacity duration-1000 ${ready ? 'opacity-100' : 'opacity-0'}`} style={{ position: 'absolute', inset: 0, pointerEvents: 'none' }} frameloop={visible ? 'always' : 'never'}
          dpr={[1, 1.75]} camera={{ fov: 46, near: 0.5, far: 2500 }} onCreated={() => setReady(true)}>
          <Atmosphere night style="dubai" />
          <Scenery style="dubai" night />
          <Cinematic />
        </Canvas>
      )}
    </div>
  );
}
