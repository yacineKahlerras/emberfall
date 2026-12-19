// Forging a longsword by hone tier: grip, pommel, guard, blade, fuller and ember edge, merged per material.
import * as THREE from 'three';
import { PartList, orientYAlong, type Vec3Tuple } from './parts';
import { BLADE_TIERS, BLADE_START_Z, BLADE_BASE_LENGTH, bladeSolidGeometry, emberEdgeGeometry } from './blade';

// ======================================================================
// Swords
// ======================================================================
export type SwordMaterialKind = 'grip' | 'trim' | 'blade' | 'gem' | 'edge';
export const SWORD_TIER_COUNT = 5;

export interface SwordPalette {
  metal: number;
  dark: number;
  gold: number;
  grip: number;
}
export const IRON_PALETTE: SwordPalette = { metal: 0xdfe6ee, dark: 0x9aa4b0, gold: 0xd4af37, grip: 0x4a2f1f };
export const RUSTY_PALETTE: SwordPalette = { metal: 0x8a7a6a, dark: 0x5a4a3a, gold: 0x6a5a40, grip: 0x4a2f1f };

/**
 * A longsword by hone tier (0 plain .. 4 masterwork): the blade lengthens and grows a leaf belly,
 * the guard widens and sweeps toward the blade, the pommel takes a gem, the fuller is inlaid with gold,
 * and the top tier's edges carry a faint ember line.
 */
export function forgeSword(tier: number, palette: SwordPalette) {
  tier = Math.max(0, Math.min(SWORD_TIER_COUNT - 1, tier));
  const parts = new PartList<SwordMaterialKind>();
  const length = BLADE_BASE_LENGTH * BLADE_TIERS[tier].lengthScale;
  const gold = palette.gold;
  const leather = [palette.grip, palette.grip, 0x5a2318, 0x4a1c14, 0x3a1610][tier];

  addGrip(parts, tier, leather, gold);
  addPommel(parts, tier, gold);
  addGuard(parts, tier, gold);

  // blade, fuller (gold-inlaid from tier 2) and the ember edge
  parts.raw('blade', bladeSolidGeometry(tier), 0xffffff);
  const fullerLength = length * 0.62;
  parts.add('trim', new THREE.BoxGeometry(0.012, 0.012, fullerLength), tier >= 2 ? gold : palette.dark, [
    0,
    0,
    BLADE_START_Z + 0.07 + fullerLength / 2,
  ]);
  if (tier >= 3) parts.raw('edge', emberEdgeGeometry(tier), 0xffffff);

  return {
    grip: parts.take('grip'),
    trim: parts.take('trim'),
    blade: parts.take('blade'),
    gem: parts.take('gem'),
    edge: parts.take('edge'),
    tip: BLADE_START_Z + length,
    length: length,
  };
}

/** The grip with its leather wraps (gold wire between them from tier 3). */
function addGrip(parts: PartList<SwordMaterialKind>, tier: number, leather: number, gold: number) {
  // grip with leather wraps (gold wire between them on the finer swords)
  parts.add('grip', new THREE.CylinderGeometry(0.026, 0.028, 0.22, 10), leather, [0, 0, 0.01], [Math.PI / 2, 0, 0]);
  for (let i = 0; i < 4; i++)
    parts.add('grip', new THREE.TorusGeometry(0.028, 0.006, 4, 10), leather, [0, 0, -0.07 + i * 0.05]);
  if (tier >= 3)
    for (let i = 0; i < 3; i++)
      parts.add('trim', new THREE.TorusGeometry(0.0285, 0.0025, 3, 12), gold, [0, 0, -0.045 + i * 0.05]);
}

/** The pommel: a gold nut at tier 0, then a ring cradling an ember gem. */
function addPommel(parts: PartList<SwordMaterialKind>, tier: number, gold: number) {
  // pommel: a plain gold nut, then a ring cradling an ember gem
  if (tier === 0) parts.add('trim', new THREE.OctahedronGeometry(0.05, 1), gold, [0, 0, -0.12], [0, 0, 0], [1, 1, 0.8]);
  else {
    parts.add('trim', new THREE.CylinderGeometry(0.03, 0.024, 0.03, 10), gold, [0, 0, -0.105], [Math.PI / 2, 0, 0]);
    parts.add(
      'trim',
      new THREE.TorusGeometry(0.04, 0.011, 6, 16),
      gold,
      [0, 0, -0.158],
      [Math.PI / 2, 0, 0],
      [1, 1, 1.0],
    );
    parts.add('trim', new THREE.SphereGeometry(0.016, 8, 6), gold, [0, 0, -0.205]);
    parts.add(
      'gem',
      new THREE.OctahedronGeometry(0.032, 0),
      0xffffff,
      [0, 0, -0.158],
      [0, 0, Math.PI / 4],
      [1, 0.6, 1.05],
    );
  }
}

/** The cross-guard: a plain bar at tiers 0-1, then swept quillons (gem-tipped from tier 3, winged at tier 4). */
function addGuard(parts: PartList<SwordMaterialKind>, tier: number, gold: number) {
  // guard
  const guardZ = 0.14;
  if (tier <= 1) {
    parts.add('trim', new THREE.BoxGeometry(0.26, 0.04, 0.05), gold, [0, 0, guardZ]);
    for (const side of [-1, 1]) parts.add('trim', new THREE.SphereGeometry(0.028, 8, 6), gold, [side * 0.14, 0, 0.17]);
    parts.add('trim', new THREE.SphereGeometry(0.035, 8, 6), gold, [0, 0, 0.15], [0, 0, 0], [1, 1, 0.8]);
  } else {
    // a broader cross with quillons swept toward the blade, and a langet down onto the ricasso
    const span = tier >= 4 ? 0.16 : 0.13,
      sweep = tier >= 4 ? 0.55 : 0.32;
    parts.add('trim', new THREE.BoxGeometry(0.17, 0.045, 0.05), gold, [0, 0, guardZ]);
    for (const side of [-1, 1]) {
      const wingDirection = new THREE.Vector3(side * Math.cos(sweep), 0, Math.sin(sweep));
      const root = new THREE.Vector3(side * 0.075, 0, guardZ);
      parts.add(
        'trim',
        new THREE.CylinderGeometry(0.013, 0.02, span, 7),
        gold,
        root
          .clone()
          .addScaledVector(wingDirection, span / 2)
          .toArray() as Vec3Tuple,
        orientYAlong(wingDirection.x, wingDirection.y, wingDirection.z),
      );
      const end = root.clone().addScaledVector(wingDirection, span + 0.012);
      if (tier >= 3)
        parts.add(
          'gem',
          new THREE.OctahedronGeometry(0.021, 0),
          0xffffff,
          end.toArray() as Vec3Tuple,
          [0, 0, 0],
          [1, 0.75, 1],
        );
      else parts.add('trim', new THREE.SphereGeometry(0.024, 8, 6), gold, end.toArray() as Vec3Tuple);
      if (tier >= 4) {
        // a second, shorter wing curling back toward the hand
        const backWingDirection = new THREE.Vector3(side * Math.cos(0.5), 0, -Math.sin(0.5));
        parts.add(
          'trim',
          new THREE.ConeGeometry(0.014, 0.08, 6),
          gold,
          root.clone().addScaledVector(backWingDirection, 0.05).toArray() as Vec3Tuple,
          orientYAlong(backWingDirection.x, backWingDirection.y, backWingDirection.z),
        );
      }
    }
    parts.add(
      'trim',
      new THREE.OctahedronGeometry(0.05, 0),
      gold,
      [0, 0, 0.175],
      [0, 0, Math.PI / 4],
      [0.75, 0.55, 1.5],
    );
    if (tier >= 3)
      for (const sideY of [-1, 1])
        parts.add(
          'gem',
          new THREE.OctahedronGeometry(0.022, 0),
          0xffffff,
          [0, sideY * 0.022, 0.15],
          [0, 0, Math.PI / 4],
          [1, 0.5, 1.3],
        );
  }
}
