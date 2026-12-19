// Shapes for body gear: curved plate rings, leather straps laid over a surface, and the chest's surface.
import * as THREE from 'three';
import type { PartList } from '../forge';
import type { GearMaterialKind } from './types';

/** Thick curved plate: a lathed rectangle, part of a ring (phi from +Z toward +X). */
export function curvedPlateGeometry(
  bottomRadius: number,
  topRadius: number,
  height: number,
  thickness: number,
  phiStart = 0,
  phiLength = Math.PI * 2,
  segments = 16,
) {
  const profile = [
    new THREE.Vector2(bottomRadius, -height / 2),
    new THREE.Vector2(bottomRadius + thickness, -height / 2),
    new THREE.Vector2(topRadius + thickness, height / 2),
    new THREE.Vector2(topRadius, height / 2),
    new THREE.Vector2(bottomRadius, -height / 2),
  ];
  const geometry = new THREE.LatheGeometry(profile, segments, phiStart, phiLength).toNonIndexed();
  geometry.computeVertexNormals();
  return geometry;
}

/** A leather strap laid over a surface along a polyline: one thin box per segment, facing outward. */
export function addStrap(
  parts: PartList<GearMaterialKind>,
  kind: GearMaterialKind,
  points: THREE.Vector3[],
  width: number,
  thickness: number,
  color: number,
) {
  const basis = new THREE.Matrix4();
  for (let i = 0; i < points.length - 1; i++) {
    const a = points[i],
      b = points[i + 1];
    const direction = b.clone().sub(a);
    const length = direction.length();
    direction.normalize();
    const middle = a.clone().add(b).multiplyScalar(0.5);
    const outward = new THREE.Vector3(middle.x, 0, middle.z).normalize();
    const side = new THREE.Vector3().crossVectors(direction, outward).normalize();
    outward.crossVectors(side, direction).normalize();
    basis.makeBasis(side, direction, outward);
    const rotation = new THREE.Quaternion().setFromRotationMatrix(basis);
    parts.add(
      kind,
      new THREE.BoxGeometry(width, length + thickness * 1.5, thickness),
      color,
      middle.toArray() as [number, number, number],
      rotation,
    );
  }
}

/** Torso-local surface of the breastplate / back (z sign = front / back), plus a little clearance. */
export function chestSurfaceZ(x: number, y: number, isBack: boolean) {
  const breastplateZ = 0.18 * Math.sqrt(Math.max(0, 1 - (x / 0.2376) ** 2 - ((y - 0.33) / 0.231) ** 2));
  const bellyZ = 0.15 * Math.sqrt(Math.max(0, 1 - (x / 0.19) ** 2));
  const tabardZ = !isBack && Math.abs(x) < 0.125 && y > -0.03 && y < 0.47 ? 0.183 : 0;
  return (Math.max(breastplateZ, bellyZ, tabardZ) + 0.012) * (isBack ? -1 : 1);
}
