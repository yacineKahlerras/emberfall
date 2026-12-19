// The geometry of one weathered standing stone: tapered, chipped, with a broken rounded crown.
import * as THREE from 'three';

/** Smooth-ish hash so neighbouring box faces share their jitter and the stone stays closed. */
function h3(x: number, y: number, z: number, k: number) {
  const s = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + k * 4.17) * 43758.5453;
  return (s - Math.floor(s)) * 2 - 1;
}

/** A weathered monolith: tapered, rounded crown, chipped faces. Base at y = 0, local +Z = inner face. */
export function monolithGeo(w: number, h: number, d: number, seed: number) {
  const g = new THREE.BoxGeometry(w, h, d, 2, 5, 2);
  g.translate(0, h / 2, 0);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    let x = p.getX(i),
      y = p.getY(i),
      z = p.getZ(i);
    const t = y / h;
    const taper = 1 - 0.28 * t * t;
    const jx = h3(x, y, z, seed) * 0.07 * w,
      jz = h3(x, y, z, seed + 1) * 0.025 * d,
      jy = h3(x, y, z, seed + 2) * 0.05 * h;
    x = x * taper + jx;
    z = z * taper + jz;
    if (t > 0.99)
      y -= Math.pow(Math.abs(x) / (w / 2), 2) * 0.45 * w + Math.abs(h3(x, 0, z, seed + 3)) * 0.12; // rounded, broken crown
    else if (t > 0.01) y += jy;
    p.setXYZ(i, x, y, z);
  }
  return g;
}
