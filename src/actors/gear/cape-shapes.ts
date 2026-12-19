// Shapes laid onto the knight's cape cloth: its curved surface, bands along it, flat shapes bent onto it, and a sunburst.
import * as THREE from 'three';

/** The cape cloth's shape (same formula the body builder bends it with), pushed `off` outward (-Z). */
export function capePoint(x: number, y: number, offset: number) {
  const down = -y;
  return new THREE.Vector3(
    x * (1 + down * 0.4),
    y,
    -x * x * 0.8 - down * 0.05 - Math.cos(x * 26) * 0.012 * down - offset,
  );
}
/** A patch of the cape surface between plane coords (x0..x1, y0..y1). */
export function capeBandGeometry(
  xStart: number,
  xEnd: number,
  yStart: number,
  yEnd: number,
  columns: number,
  rows: number,
  offset: number,
) {
  const positions: number[] = [];
  const pointAt = (i: number, j: number) =>
    capePoint(xStart + (xEnd - xStart) * (i / columns), yStart + (yEnd - yStart) * (j / rows), offset).toArray();
  for (let j = 0; j < rows; j++)
    for (let i = 0; i < columns; i++)
      positions.push(
        ...pointAt(i, j),
        ...pointAt(i + 1, j),
        ...pointAt(i + 1, j + 1),
        ...pointAt(i, j),
        ...pointAt(i + 1, j + 1),
        ...pointAt(i, j + 1),
      );
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}
/** Flat shape laid onto the cape at plane coords (cx, cy). */
export function capeShapeGeometry(shape: THREE.Shape, centerX: number, centerY: number, offset: number) {
  const geometry = new THREE.ShapeGeometry(shape, 6).toNonIndexed();
  geometry.deleteAttribute('uv');
  const positions = geometry.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < positions.count; i++) {
    const point = capePoint(centerX + positions.getX(i), centerY + positions.getY(i), offset);
    positions.setXYZ(i, point.x, point.y, point.z);
  }
  geometry.computeVertexNormals();
  return geometry;
}
export function sunburstShape(outerRadius: number, innerRadius: number, rayCount: number) {
  const shape = new THREE.Shape();
  for (let i = 0; i < rayCount * 2; i++) {
    const angle = (i / (rayCount * 2)) * Math.PI * 2 + Math.PI / 2,
      radius = i % 2 ? innerRadius : outerRadius;
    if (i === 0) shape.moveTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
    else shape.lineTo(Math.cos(angle) * radius, Math.sin(angle) * radius);
  }
  shape.closePath();
  return shape;
}
