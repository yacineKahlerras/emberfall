// Cached primitive shapes (spheres, capsules, lathes, lumpy rocks...) that body parts are built from, and a colour helper.
import * as THREE from 'three';

/** Built shapes by key, so a hundred villagers share one geometry per shape. */
const geometryCache = new Map<string, THREE.BufferGeometry>();
/** A shape from the cache, or make it (non-indexed, no UVs) and keep it. */
export function cachedGeometry(key: string, make: () => THREE.BufferGeometry) {
  let geometry = geometryCache.get(key);
  if (!geometry) {
    geometry = make();
    if (geometry.index) geometry = geometry.toNonIndexed();
    geometry.deleteAttribute('uv');
    geometryCache.set(key, geometry);
  }
  return geometry;
}

/** Lathe from a [y, radius] profile (bottom to top), smoothed with a spline. */
function latheFromProfile(points: [number, number][], segments: number, pointCount = 18) {
  const curve = new THREE.SplineCurve(points.map(([y, radius]) => new THREE.Vector2(radius, y)));
  const smoothed = curve.getPoints(pointCount).map((point) => new THREE.Vector2(Math.max(0, point.x), point.y));
  smoothed[0].x = 0;
  smoothed[smoothed.length - 1].x = 0;
  const geometry = new THREE.LatheGeometry(smoothed, segments);
  geometry.computeVertexNormals();
  return geometry;
}

/** The shape library: every call with the same arguments returns the same cached geometry. */
export const shapes = {
  sphere: (radius: number, widthSegments = 16, heightSegments = 12) =>
    cachedGeometry(
      `s${radius}_${widthSegments}_${heightSegments}`,
      () => new THREE.SphereGeometry(radius, widthSegments, heightSegments),
    ),
  capsule: (radius: number, length: number, segments = 12) =>
    cachedGeometry(`c${radius}_${length}_${segments}`, () => new THREE.CapsuleGeometry(radius, length, 4, segments)),
  cylinder: (radiusTop: number, radiusBottom: number, height: number, segments = 16, isOpenEnded = false) =>
    cachedGeometry(
      `y${radiusTop}_${radiusBottom}_${height}_${segments}${isOpenEnded}`,
      () => new THREE.CylinderGeometry(radiusTop, radiusBottom, height, segments, 1, isOpenEnded),
    ),
  dome: (radius: number, coverage: number, widthSegments = 18) =>
    cachedGeometry(
      `d${radius}_${coverage}_${widthSegments}`,
      () => new THREE.SphereGeometry(radius, widthSegments, 10, 0, Math.PI * 2, 0, Math.PI * coverage),
    ),
  partSphere: (radius: number, phiStart: number, phiLength: number, thetaStart: number, thetaLength: number) =>
    cachedGeometry(
      `ps${radius}_${phiStart}_${phiLength}_${thetaStart}_${thetaLength}`,
      () => new THREE.SphereGeometry(radius, 16, 10, phiStart, phiLength, thetaStart, thetaLength),
    ),
  torus: (radius: number, tube: number, arc = Math.PI * 2) =>
    cachedGeometry(`t${radius}_${tube}_${arc}`, () => new THREE.TorusGeometry(radius, tube, 6, 22, arc)),
  cone: (radius: number, height: number, segments = 12) =>
    cachedGeometry(`k${radius}_${height}_${segments}`, () => new THREE.ConeGeometry(radius, height, segments)),
  box: (x: number, y: number, z: number) => cachedGeometry(`b${x}_${y}_${z}`, () => new THREE.BoxGeometry(x, y, z)),
  lathe: (key: string, profile: [number, number][], segments = 14) =>
    cachedGeometry(`l${key}`, () => latheFromProfile(profile, segments)),
  rock: (radius: number, seed: number) =>
    cachedGeometry(`r${radius}_${seed}`, () => {
      const geometry = new THREE.DodecahedronGeometry(radius, 1);
      const positions = geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < positions.count; i++) {
        const x = positions.getX(i),
          y = positions.getY(i),
          z = positions.getZ(i);
        const noise = Math.sin(x * 12.9 + y * 78.2 + z * 37.7 + seed) * 0.5 + 0.5;
        const fineNoise = Math.sin(x * 31.1 - y * 17.3 + z * 9.1 + seed * 3) * 0.5 + 0.5;
        const factor = 0.82 + noise * 0.22 + fineNoise * 0.1;
        positions.setXYZ(i, x * factor, y * factor, z * factor);
      }
      geometry.computeVertexNormals();
      return geometry;
    }),
};

/** A colour made lighter (factor > 1) or darker (factor < 1). */
export const shadeColor = (color: number, factor: number) => new THREE.Color(color).multiplyScalar(factor).getHex();
