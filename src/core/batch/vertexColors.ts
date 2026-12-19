import * as THREE from 'three';

/**
 * Paints every vertex one colour, ready to merge with other coloured parts: drops UVs and returns a
 * non-indexed copy if the geometry was indexed (a non-indexed geometry is painted in place).
 */
export function colorize(source: THREE.BufferGeometry, color: THREE.ColorRepresentation) {
  const geometry = source.index ? source.toNonIndexed() : source;
  geometry.deleteAttribute('uv');
  const rgb = new THREE.Color(color),
    vertexCount = geometry.attributes.position.count,
    colors = new Float32Array(vertexCount * 3);
  for (let i = 0; i < vertexCount; i++) colors.set([rgb.r, rgb.g, rgb.b], i * 3);
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}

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
