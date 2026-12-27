// Generates the project's own furniture GLB files (original geometry, released as CC0).
// Run: npm run models
import fs from 'node:fs';
import * as THREE from 'three';
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

globalThis.FileReader ??= class {
  readAsArrayBuffer(blob) { blob.arrayBuffer().then((b) => { this.result = b; this.onloadend?.(); }); }
  readAsDataURL(blob) { blob.arrayBuffer().then((b) => { this.result = `data:${blob.type};base64,${Buffer.from(b).toString('base64')}`; this.onloadend?.(); }); }
};

const mat = (color, roughness = 0.7, metalness = 0) => new THREE.MeshStandardMaterial({ color, roughness, metalness });
const fabric = mat('#8d93a6', 0.95), navy = mat('#27346b', 0.9), wood = mat('#8a6a48', 0.6), dark = mat('#20232b', 0.5),
  white = mat('#e9e7e2', 0.35), steel = mat('#b9bec7', 0.25, 0.8), gold = mat('#c9a961', 0.3, 0.8), leaf = mat('#3f7a4a', 0.8), water = mat('#7fb4d8', 0.1);
const box = (w, h, d, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), m); o.position.set(x, y + h / 2, z); return o; };
const cyl = (rt, rb, h, m, x = 0, y = 0, z = 0) => { const o = new THREE.Mesh(new THREE.CylinderGeometry(rt, rb, h, 24), m); o.position.set(x, y + h / 2, z); return o; };
const legs = (w, d, h, m) => [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => cyl(0.03, 0.03, h, m, (a * w) / 2, 0, (b * d) / 2));

// Origin at floor centre, facing +Z, units in metres.
const models = {
  sofa: [box(2.2, 0.35, 0.9, fabric, 0, 0.1), box(2.2, 0.5, 0.22, fabric, 0, 0.45, -0.34), box(0.22, 0.3, 0.9, fabric, -1.0, 0.45), box(0.22, 0.3, 0.9, fabric, 1.0, 0.45),
    box(0.85, 0.12, 0.65, navy, -0.45, 0.45, 0.08), box(0.85, 0.12, 0.65, navy, 0.45, 0.45, 0.08), ...legs(2, 0.7, 0.1, dark)],
  coffee_table: [box(1.1, 0.05, 0.6, wood, 0, 0.38), ...legs(1, 0.5, 0.38, gold)],
  tv_unit: [box(1.8, 0.4, 0.4, wood, 0, 0.05), box(1.4, 0.8, 0.05, dark, 0, 0.62), box(0.1, 0.17, 0.1, steel, 0, 0.45)],
  plant: [cyl(0.2, 0.15, 0.35, white), ...[[0, 0.75, 0, 0.28], [0.15, 0.6, 0.1, 0.2], [-0.15, 0.62, -0.05, 0.22]].map(([x, y, z, r]) => { const o = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leaf); o.position.set(x, y, z); return o; })],
  bed: [box(1.8, 0.28, 2.1, wood), box(1.7, 0.22, 2.0, white, 0, 0.28), box(1.72, 0.08, 1.3, navy, 0, 0.48, 0.36), box(0.65, 0.14, 0.4, white, -0.42, 0.5, -0.72), box(0.65, 0.14, 0.4, white, 0.42, 0.5, -0.72), box(1.9, 1.0, 0.1, fabric, 0, 0, -1.08)],
  wardrobe: [box(1.6, 2.1, 0.6, wood), box(0.02, 1.9, 0.02, dark, 0, 0.1, 0.31), box(0.03, 0.3, 0.03, gold, -0.1, 0.9, 0.32), box(0.03, 0.3, 0.03, gold, 0.1, 0.9, 0.32)],
  kitchen_counter: [box(2.6, 0.85, 0.65, dark), box(2.66, 0.05, 0.7, white, 0, 0.85), box(0.6, 0.02, 0.4, steel, -0.6, 0.9), cyl(0.02, 0.02, 0.3, steel, -0.6, 0.9, -0.22),
    cyl(0.12, 0.12, 0.015, dark, 0.45, 0.9, -0.12), cyl(0.12, 0.12, 0.015, dark, 0.85, 0.9, 0.1), box(2.6, 0.6, 0.35, wood, 0, 1.55, -0.15)],
  dining_table: [box(1.4, 0.06, 0.85, wood, 0, 0.72), ...legs(1.25, 0.7, 0.72, dark), ...[-0.4, 0.4].flatMap((x) => [-0.7, 0.7].flatMap((z) => [box(0.42, 0.06, 0.42, fabric, x, 0.44, z), box(0.42, 0.45, 0.05, fabric, x, 0.5, z + Math.sign(z) * 0.19), cyl(0.04, 0.04, 0.44, dark, x, 0, z)]))],
  bathtub: [box(1.7, 0.5, 0.8, white), box(1.5, 0.02, 0.62, water, 0, 0.5), cyl(0.025, 0.025, 0.35, steel, -0.75, 0.5)],
  toilet: [cyl(0.2, 0.15, 0.4, white, 0, 0, 0.05), cyl(0.22, 0.22, 0.04, white, 0, 0.4, 0.05), box(0.45, 0.5, 0.18, white, 0, 0.35, -0.24)],
  vanity: [box(0.9, 0.8, 0.5, wood), box(0.95, 0.06, 0.55, white, 0, 0.8), cyl(0.2, 0.15, 0.1, white, 0, 0.86), box(0.75, 0.9, 0.03, steel, 0, 1.15, -0.25)],
  lounge_chair: [box(0.65, 0.08, 1.2, wood, 0, 0.3), box(0.6, 0.08, 0.8, white, 0, 0.38, 0.18), box(0.6, 0.65, 0.08, white, 0, 0.38, -0.45), ...legs(0.55, 1.0, 0.3, wood)],
};

const out = new URL('../public/assets/models/', import.meta.url);
fs.mkdirSync(out, { recursive: true });
for (const [name, parts] of Object.entries(models)) {
  const group = new THREE.Group(); group.name = name; group.add(...parts.map((p) => p.clone()));
  const glb = await new Promise((ok, fail) => new GLTFExporter().parse(group, ok, fail, { binary: true }));
  fs.writeFileSync(new URL(`${name}.glb`, out), Buffer.from(glb));
  console.log(`${name}.glb ${glb.byteLength} bytes`);
}
