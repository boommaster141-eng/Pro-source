'use client';
import { Atmosphere, Rig, Scenery, Stage } from './common';

/** Cinematic landing skyline. Purely scenery: it contains no listings. */
export function HeroCity() {
  return (
    <div className="absolute inset-0" aria-label="Rotating 3D city skyline">
      <Stage camera={[190, 90, 190]} fov={45}>
        <Atmosphere night style="dubai" />
        <Scenery style="dubai" night />
        <Rig position={[120, 52, 150]} target={[-10, 36, -40]} autoRotate min={60} max={300} />
      </Stage>
    </div>
  );
}
