'use client';
import { useEffect, useMemo } from 'react';
import * as THREE from 'three';

/** In-scene text label drawn to a canvas, so it needs no font download and no DOM overlay. Constant on-screen size. */
export function Label({ position, text, onClick }: { position: [number, number, number]; text: string; onClick?: () => void }) {
  const { texture, ratio } = useMemo(() => {
    const c = document.createElement('canvas'), g = c.getContext('2d')!, font = '500 34px system-ui, sans-serif';
    g.font = font;
    c.width = Math.ceil(g.measureText(text).width) + 40; c.height = 56;
    g.font = font; g.fillStyle = 'rgba(0,0,0,0.75)'; g.strokeStyle = 'rgba(201,169,97,0.8)'; g.lineWidth = 2;
    g.beginPath(); g.roundRect(1, 1, c.width - 2, c.height - 2, 27); g.fill(); g.stroke();
    g.fillStyle = '#fff'; g.textBaseline = 'middle'; g.fillText(text, 20, c.height / 2 + 2);
    const texture = new THREE.CanvasTexture(c); texture.colorSpace = THREE.SRGBColorSpace;
    return { texture, ratio: c.width / c.height };
  }, [text]);
  useEffect(() => () => texture.dispose(), [texture]);
  return (
    <sprite position={position} scale={[0.038 * ratio, 0.038, 1]} renderOrder={10} raycast={onClick ? THREE.Sprite.prototype.raycast : () => null}
      onClick={onClick ? (e) => { e.stopPropagation(); onClick(); } : undefined}>
      <spriteMaterial map={texture} sizeAttenuation={false} depthTest={false} toneMapped={false} />
    </sprite>
  );
}
