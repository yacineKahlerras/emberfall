// The geometry of one weathered standing stone: tapered, chipped, with a broken rounded crown.
import * as THREE from 'three';

/** Smooth-ish hash so neighbouring box faces share their jitter and the stone stays closed. */
function hash3(x: number, y: number, z: number, salt: number) {
  const wave = Math.sin(x * 12.9898 + y * 78.233 + z * 37.719 + salt * 4.17) * 43758.5453;
  return (wave - Math.floor(wave)) * 2 - 1;
}

/** A weathered monolith: tapered, rounded crown, chipped faces. Base at y = 0, local +Z = inner face. */
export function monolithGeometry(width: number, height: number, depth: number, seed: number) {
  const geometry = new THREE.BoxGeometry(width, height, depth, 2, 5, 2);
  geometry.translate(0, height / 2, 0);
  const positions = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i++) {
    let x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i);
    const heightFraction = y / height;
    const taper = 1 - 0.28 * heightFraction * heightFraction;
    const jitterX = hash3(x, y, z, seed) * 0.07 * width,
      jitterZ = hash3(x, y, z, seed + 1) * 0.025 * depth,
      jitterY = hash3(x, y, z, seed + 2) * 0.05 * height;
    x = x * taper + jitterX;
    z = z * taper + jitterZ;
    if (heightFraction > 0.99)
      y -= Math.pow(Math.abs(x) / (width / 2), 2) * 0.45 * width + Math.abs(hash3(x, 0, z, seed + 3)) * 0.12; // rounded, broken crown
    else if (heightFraction > 0.01) y += jitterY;
    positions.setXYZ(i, x, y, z);
  }
  return geometry;
}
