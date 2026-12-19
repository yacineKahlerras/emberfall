// Sword blade shapes per hone tier: proportions, the diamond-section blade solid and its glowing ember edges.
import * as THREE from 'three';

/** Blade proportions per hone tier: length, base width, belly. */
export const BLADE_TIERS = [
  { lengthScale: 1.0, baseWidth: 0.045, bellyWidth: 0, hasRicasso: false },
  { lengthScale: 1.04, baseWidth: 0.046, bellyWidth: 0, hasRicasso: false },
  { lengthScale: 1.1, baseWidth: 0.05, bellyWidth: 0.002, hasRicasso: true },
  { lengthScale: 1.15, baseWidth: 0.052, bellyWidth: 0.007, hasRicasso: true },
  { lengthScale: 1.22, baseWidth: 0.054, bellyWidth: 0.01, hasRicasso: true },
];
const TIP_START = 0.86;
export const BLADE_START_Z = 0.16,
  BLADE_BASE_LENGTH = 1.18;
const BLADE_ROWS = [0, 0.055, 0.07, 0.2, 0.35, 0.5, 0.62, 0.74, 0.86, 0.93, 1];

function bladeWidth(tier: number, progress: number) {
  const blade = BLADE_TIERS[tier];
  if (blade.hasRicasso && progress < 0.06) return blade.baseWidth * 0.8; // the unsharpened shoulder above the guard
  if (progress >= TIP_START) {
    const tipProgress = (progress - TIP_START) / (1 - TIP_START);
    return taperedWidth(tier, TIP_START) * Math.pow(1 - tipProgress, 0.85);
  }
  return taperedWidth(tier, progress);
}
function taperedWidth(tier: number, progress: number) {
  const blade = BLADE_TIERS[tier];
  const taper = Math.min(1, progress / TIP_START);
  // straight taper, plus a leaf-shaped belly two thirds of the way up on the finer blades
  return (
    blade.baseWidth +
    (blade.baseWidth * 0.68 - blade.baseWidth) * taper +
    blade.bellyWidth * Math.sin(Math.PI * Math.min(1, taper * 1.15))
  );
}

/** Diamond-section blade (and its tip) as one faceted solid along +Z. */
export function bladeSolidGeometry(tier: number) {
  const length = BLADE_BASE_LENGTH * BLADE_TIERS[tier].lengthScale;
  const positions: number[] = [];
  const ringAt = (t: number) => {
    const width = bladeWidth(tier, t),
      thickness = Math.max(0.002, width * 0.28),
      z = BLADE_START_Z + t * length;
    return [
      [width, 0, z],
      [0, thickness, z],
      [-width, 0, z],
      [0, -thickness, z],
    ];
  };
  for (let row = 0; row < BLADE_ROWS.length - 1; row++) {
    const a = ringAt(BLADE_ROWS[row]),
      b = ringAt(BLADE_ROWS[row + 1]);
    for (let corner = 0; corner < 4; corner++) {
      const nextCorner = (corner + 1) % 4;
      positions.push(...a[corner], ...a[nextCorner], ...b[nextCorner], ...a[corner], ...b[nextCorner], ...b[corner]);
    }
  }
  // the flat base under the guard
  const a = ringAt(0);
  positions.push(...a[0], ...a[2], ...a[1], ...a[0], ...a[3], ...a[2]);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}

/** Thin bright ribbons along both bevels of both edges: the smouldering edge of a well-honed blade. */
export function emberEdgeGeometry(tier: number) {
  const length = BLADE_BASE_LENGTH * BLADE_TIERS[tier].lengthScale;
  const positions: number[] = [];
  const edgeRows = BLADE_ROWS.filter((t) => t >= 0.07);
  for (const side of [-1, 1])
    for (const face of [-1, 1]) {
      for (let row = 0; row < edgeRows.length - 1; row++) {
        const edgePointsAt = (t: number) => {
          const width = bladeWidth(tier, t),
            thickness = Math.max(0.002, width * 0.28),
            z = BLADE_START_Z + t * length;
          const inner = Math.max(0, width - 0.014);
          // just proud of the bevel face, from the edge inward
          return [
            [side * (width + 0.0015), 0, z],
            [side * inner, face * (thickness * (1 - inner / Math.max(width, 1e-4)) + 0.0012), z],
          ];
        };
        const [outerA, innerA] = edgePointsAt(edgeRows[row]),
          [outerB, innerB] = edgePointsAt(edgeRows[row + 1]);
        positions.push(...outerA, ...outerB, ...innerB, ...outerA, ...innerB, ...innerA);
      }
    }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.computeVertexNormals();
  return geometry;
}
