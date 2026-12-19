import * as THREE from 'three';

/** Low-poly geometry helpers for plants and rocks: vertex colours, shading, lumps and branches. */

/** Paint every vertex one colour (drops UVs; returns a non-indexed copy if needed). */
export const colorize = (geometry: THREE.BufferGeometry, hex: number) => {
  const color = new THREE.Color(hex);
  const vertexCount = geometry.attributes.position.count;
  const colors = new Float32Array(vertexCount * 3);
  for (let i = 0; i < vertexCount; i++) colors.set([color.r, color.g, color.b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.deleteAttribute('uv');
  return geometry.index ? geometry.toNonIndexed() : geometry;
};

/** Vertical colour gradient (dark underside, sunlit top) on top of existing colours. */
export function shadeByHeight(
  geometry: THREE.BufferGeometry,
  bottomY: number,
  topY: number,
  bottomBrightness: number,
  topBrightness: number,
) {
  const positions = geometry.attributes.position,
    colors = geometry.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i++) {
    const heightFraction = Math.min(1, Math.max(0, (positions.getY(i) - bottomY) / (topY - bottomY)));
    const brightness = bottomBrightness + (topBrightness - bottomBrightness) * heightFraction;
    colors.setXYZ(i, colors.getX(i) * brightness, colors.getY(i) * brightness, colors.getZ(i) * brightness);
  }
  return geometry;
}

/** Lumpy displacement keyed on position, so shared corners move together (no cracks). */
export function displaceLumpy(geometry: THREE.BufferGeometry, amount: number, seed: number) {
  const positions = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i++) {
    const x = positions.getX(i),
      y = positions.getY(i),
      z = positions.getZ(i);
    const noise = Math.sin(x * 4.1 + y * 7.3 + z * 5.7 + seed) * Math.cos(x * 2.3 - z * 3.1 + seed * 1.7);
    const scale = 1 + noise * amount;
    positions.setXYZ(i, x * scale, y * (1 + noise * amount * 0.6), z * scale);
  }
  geometry.computeVertexNormals();
  return geometry;
}

/** A lumpy, shaded ball of leaves of radius r at (x, y, z); `squashY` flattens it. */
export function leafBlob(
  r: number,
  detail: number,
  x: number,
  y: number,
  z: number,
  hex: number,
  seed: number,
  squashY = 0.85,
) {
  const geometry = new THREE.IcosahedronGeometry(r, detail);
  displaceLumpy(geometry, 0.13, seed);
  geometry.scale(1, squashY, 1).translate(x, y, z);
  return shadeByHeight(colorize(geometry, hex), y - r, y + r, 0.62, 1.15);
}

/** Per-vertex brightness noise: dappled light on leaves, uneven bark. */
export function jitterBrightness(geometry: THREE.BufferGeometry, amount: number, seed = 0) {
  const positions = geometry.attributes.position,
    colors = geometry.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i++) {
    const noise =
      Math.sin(positions.getX(i) * 9.1 + positions.getY(i) * 7.7 + positions.getZ(i) * 8.3 + seed) *
      Math.sin(positions.getX(i) * 3.3 - positions.getZ(i) * 4.1 + seed);
    const brightness = 1 + noise * amount;
    colors.setXYZ(
      i,
      colors.getX(i) * brightness,
      colors.getY(i) * brightness * (1 + noise * amount * 0.3),
      colors.getZ(i) * brightness,
    );
  }
  return geometry;
}

/** Bent branch from `from` to `to`, tapering from radius r0 to r1. */
export function branchGeometry(from: THREE.Vector3, to: THREE.Vector3, r0: number, r1: number, hex: number) {
  const direction = to.clone().sub(from);
  const geometry = new THREE.CylinderGeometry(r1, r0, direction.length(), 6);
  geometry.translate(0, direction.length() / 2, 0);
  geometry.applyQuaternion(
    new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), direction.clone().normalize()),
  );
  geometry.translate(from.x, from.y, from.z);
  return colorize(geometry, hex);
}
