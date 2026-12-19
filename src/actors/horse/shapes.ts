// Geometry helpers the horse is modelled with: spheres, hair locks, curved pads, lofted tubes, and placing a part.
import * as THREE from 'three';
import { lerp } from '../../core/math';

export const sphere = (radius: number, widthSegments = 14, heightSegments = 10) =>
  new THREE.SphereGeometry(radius, widthSegments, heightSegments);

/**
 * A lock of hair: a tapering, ridged strip from `a` along `dir` (width across `side`), its tip
 * curling by `curl`. Sway runs s0 -> s1 from root to tip, so the shader moves only the free end.
 */
export function hairLock(
  root: THREE.Vector3,
  direction: THREE.Vector3,
  side: THREE.Vector3,
  length: number,
  width: number,
  curl: THREE.Vector3,
  rootSway: number,
  tipSway: number,
  phase: number,
  rootColor: THREE.Color,
  tipColor: THREE.Color,
  segments = 4,
) {
  const normal = new THREE.Vector3().crossVectors(direction, side).normalize();
  const positions: number[] = [],
    colors: number[] = [],
    sways: number[] = [],
    phases: number[] = [],
    indices: number[] = [];
  const centre = new THREE.Vector3(),
    color = new THREE.Color();
  for (let i = 0; i <= segments; i++) {
    const progress = i / segments,
      halfWidth = (width / 2) * (1 - 0.82 * progress);
    centre
      .copy(root)
      .addScaledVector(direction, length * progress)
      .addScaledVector(curl, progress * progress);
    for (const [acrossSide, bulge] of [
      [-1, 0],
      [0, 1],
      [1, 0],
    ]) {
      positions.push(
        centre.x + side.x * halfWidth * acrossSide + normal.x * bulge * width * 0.2 * (1 - progress),
        centre.y + side.y * halfWidth * acrossSide + normal.y * bulge * width * 0.2 * (1 - progress),
        centre.z + side.z * halfWidth * acrossSide + normal.z * bulge * width * 0.2 * (1 - progress),
      );
      color.copy(rootColor).lerp(tipColor, Math.pow(progress, 1.5));
      colors.push(color.r, color.g, color.b);
      sways.push(rootSway + (tipSway - rootSway) * progress);
      phases.push(phase);
    }
    if (i < segments) {
      const rowStart = i * 3,
        nextRowStart = rowStart + 3;
      indices.push(
        rowStart,
        nextRowStart,
        rowStart + 1,
        rowStart + 1,
        nextRowStart,
        nextRowStart + 1,
        rowStart + 1,
        nextRowStart + 1,
        rowStart + 2,
        rowStart + 2,
        nextRowStart + 1,
        nextRowStart + 2,
      );
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geometry.setAttribute('aSway', new THREE.Float32BufferAttribute(sways, 1));
  geometry.setAttribute('aPhase', new THREE.Float32BufferAttribute(phases, 1));
  geometry.setIndex(indices);
  geometry.computeVertexNormals();
  return geometry;
}

/** A thick curved pad over the back (blanket, flaps, seat): an annular arc about +Y, `len` long in Z. */
export function arcSlab(innerRadius: number, outerRadius: number, length: number, halfAngle: number) {
  const startAngle = Math.PI / 2 - halfAngle,
    endAngle = Math.PI / 2 + halfAngle;
  const shape = new THREE.Shape();
  shape.absarc(0, 0, outerRadius, startAngle, endAngle, false);
  shape.absarc(0, 0, innerRadius, endAngle, startAngle, true);
  const bevel = Math.min(0.006, (outerRadius - innerRadius) * 0.3);
  return new THREE.ExtrudeGeometry(shape, {
    depth: Math.max(0.002, length - bevel * 2),
    bevelEnabled: true,
    bevelThickness: bevel,
    bevelSize: bevel,
    bevelSegments: 1,
    curveSegments: 22,
  }).translate(0, 0, -(length - bevel * 2) / 2);
}

export function addPart(
  parent: THREE.Object3D,
  geometry: THREE.BufferGeometry,
  material: THREE.Material,
  x = 0,
  y = 0,
  z = 0,
  scaleX = 1,
  scaleY = 1,
  scaleZ = 1,
  rotationX = 0,
  rotationY = 0,
  rotationZ = 0,
) {
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.set(x, y, z);
  mesh.scale.set(scaleX, scaleY, scaleZ);
  mesh.rotation.set(rotationX, rotationY, rotationZ);
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}

/** Point along a lofted tube: centre x, y, z, half-width (along X), half-depth (in the YZ plane). */
export type LoftPoint = [number, number, number, number, number];
/** Smooth tube swept through elliptical sections: necks, legs, the barrel, tail hair. */
export function loft(points: LoftPoint[], segments = 12, subdivisions = 1) {
  if (subdivisions > 1) {
    // resample through a smooth curve: more rings, so baked paint (dapples, socks) has room to show
    const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
    const lastIndex = points.length - 1,
      resampled: LoftPoint[] = [];
    for (let i = 0; i <= lastIndex * subdivisions; i++) {
      const along = i / (lastIndex * subdivisions),
        exactIndex = along * lastIndex,
        segmentIndex = Math.min(lastIndex - 1, Math.floor(exactIndex)),
        segmentT = exactIndex - segmentIndex,
        point = curve.getPoint(along);
      resampled.push([
        point.x,
        point.y,
        point.z,
        lerp(points[segmentIndex][3], points[segmentIndex + 1][3], segmentT),
        lerp(points[segmentIndex][4], points[segmentIndex + 1][4], segmentT),
      ]);
    }
    points = resampled;
  }
  const ringCount = points.length,
    positions: number[] = [],
    indices: number[] = [];
  const centres = points.map(([x, y, z]) => new THREE.Vector3(x, y, z));
  const xAxis = new THREE.Vector3(1, 0, 0),
    tangent = new THREE.Vector3(),
    sideAxis = new THREE.Vector3();
  for (let i = 0; i < ringCount; i++) {
    tangent.subVectors(centres[Math.min(ringCount - 1, i + 1)], centres[Math.max(0, i - 1)]).normalize();
    sideAxis.crossVectors(tangent, xAxis).normalize();
    for (let j = 0; j < segments; j++) {
      const angle = (j / segments) * Math.PI * 2,
        acrossOffset = Math.cos(angle) * points[i][3],
        depthOffset = Math.sin(angle) * points[i][4];
      positions.push(
        centres[i].x + acrossOffset + sideAxis.x * depthOffset,
        centres[i].y + sideAxis.y * depthOffset,
        centres[i].z + sideAxis.z * depthOffset,
      );
    }
  }
  for (let i = 0; i < ringCount - 1; i++)
    for (let j = 0; j < segments; j++) {
      const here = i * segments + j,
        hereNext = i * segments + ((j + 1) % segments),
        below = here + segments,
        belowNext = hereNext + segments;
      indices.push(here, hereNext, below, hereNext, belowNext, below);
    }
  const capCentre = ringCount * segments;
  positions.push(
    centres[0].x,
    centres[0].y,
    centres[0].z,
    centres[ringCount - 1].x,
    centres[ringCount - 1].y,
    centres[ringCount - 1].z,
  );
  for (let j = 0; j < segments; j++) {
    indices.push(capCentre, (j + 1) % segments, j);
    indices.push(capCentre + 1, (ringCount - 1) * segments + j, (ringCount - 1) * segments + ((j + 1) % segments));
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  g.setIndex(indices);
  g.computeVertexNormals();
  return g;
}
