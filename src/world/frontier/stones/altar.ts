// The altar at the centre of the ring: a slab on two supports over a flagstone dais, rune carvings and offerings.
import * as THREE from 'three';
import { batch, hdrColor } from '../../../core/batch';
import { range, rng, pick } from '../../../core/math';
import { reserve } from '../../nature';
import { groundHeight, lowestGroundUnder, localToWorld, propBox } from '../props';
import { GREYS, CYAN, VIOLET } from './palette';
import { CIRCLE_X, CIRCLE_Z } from './site';

type LocalFrame = ReturnType<typeof localToWorld>;

/** Builds the altar and returns the height of its top surface. */
export function buildAltar(): number {
  const altarBaseY = lowestGroundUnder(CIRCLE_X, CIRCLE_Z, 1.6) - 0.15;
  const altarYaw = 0.35;
  const altarToWorld = localToWorld(CIRCLE_X, CIRCLE_Z, altarYaw);
  layDais();
  const { slabY, top } = buildAltarSlab(altarBaseY, altarYaw, altarToWorld);
  const ringColor = carveAltarTop(altarYaw, altarToWorld, top);
  carveSlabSides(altarYaw, altarToWorld, slabY, ringColor);
  placeOfferings(altarToWorld, top);
  reserve(CIRCLE_X, CIRCLE_Z, 3.2);
  return top;
}

function layDais() {
  // a low dais of fitted flagstones
  for (let i = 0; i < 26; i++) {
    const angle = (i / 26) * Math.PI * 2,
      radius = i % 2 ? 2.6 : 2.15;
    const flagX = CIRCLE_X + Math.cos(angle) * radius,
      flagZ = CIRCLE_Z + Math.sin(angle) * radius;
    batch.add(
      new THREE.CylinderGeometry(0.5, 0.52, 0.2, 6),
      pick(GREYS),
      { x: flagX, y: groundHeight(flagX, flagZ) + 0.03, z: flagZ },
      [0, rng() * 6, 0],
      { x: 1, y: 1, z: 0.75 },
    );
  }
}

function buildAltarSlab(altarBaseY: number, altarYaw: number, altarToWorld: LocalFrame) {
  batch.cyl(1.9, 2.0, 0.3, 9, 0x858278, CIRCLE_X, altarBaseY + 0.15, CIRCLE_Z);
  for (const side of [-1, 1]) {
    const [px, pz] = altarToWorld(side * 0.85, 0);
    batch.box(0.62, 0.92, 1.0, 0x7e7c74, px, altarBaseY + 0.66, pz, altarYaw);
    batch.box(0.74, 0.12, 1.1, 0x86857a, px, altarBaseY + 0.26, pz, altarYaw);
  }
  const slabY = altarBaseY + 1.05;
  batch.add(new THREE.BoxGeometry(2.7, 0.36, 1.4, 4, 1, 2), 0x8f8a80, { x: CIRCLE_X, y: slabY + 0.18, z: CIRCLE_Z }, [
    0.02,
    altarYaw,
    -0.015,
  ]);
  propBox(CIRCLE_X, altarBaseY + 0.7, CIRCLE_Z, 1.35, 0.72, 0.7, altarYaw);
  const top = slabY + 0.37;
  return { slabY, top };
}

function carveAltarTop(altarYaw: number, altarToWorld: LocalFrame, top: number) {
  // carved ring and strokes on the top, faintly lit
  const ringColor = hdrColor(CYAN, 1.25);
  batch.add(
    new THREE.TorusGeometry(0.42, 0.022, 3, 28).rotateX(Math.PI / 2),
    ringColor,
    { x: CIRCLE_X, y: top + 0.005, z: CIRCLE_Z },
    undefined,
    undefined,
    true,
  );
  batch.add(
    new THREE.TorusGeometry(0.22, 0.018, 3, 20).rotateX(Math.PI / 2),
    hdrColor(VIOLET, 1.3),
    { x: CIRCLE_X, y: top + 0.005, z: CIRCLE_Z },
    undefined,
    undefined,
    true,
  );
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const [px, pz] = [CIRCLE_X + Math.cos(angle) * 0.62, CIRCLE_Z + Math.sin(angle) * 0.62];
    batch.add(
      new THREE.BoxGeometry(0.03, 0.012, 0.16),
      ringColor,
      { x: px, y: top + 0.004, z: pz },
      [0, -angle, 0],
      undefined,
      true,
    );
  }
  for (const side of [-1, 1]) {
    const [px, pz] = altarToWorld(side * 1.0, 0);
    batch.add(
      new THREE.BoxGeometry(0.03, 0.012, 0.6),
      hdrColor(VIOLET, 1.2),
      { x: px, y: top + 0.004, z: pz },
      [0, altarYaw, 0],
      undefined,
      true,
    );
    for (let i = 0; i < 3; i++) {
      const [strokeX, strokeZ] = altarToWorld(side * (0.78 + i * 0.12), range(-0.25, 0.25));
      batch.add(
        new THREE.BoxGeometry(0.025, 0.012, 0.14),
        hdrColor(VIOLET, 1.2),
        { x: strokeX, y: top + 0.004, z: strokeZ },
        [0, altarYaw + range(-0.8, 0.8), 0],
        undefined,
        true,
      );
    }
  }
  return ringColor;
}

function carveSlabSides(altarYaw: number, altarToWorld: LocalFrame, slabY: number, ringColor: THREE.Color) {
  // runes down the long faces of the slab
  for (const side of [-1, 1]) {
    for (let i = 0; i < 5; i++) {
      const [px, pz] = altarToWorld(-0.9 + i * 0.45, side * 0.71);
      batch.add(
        new THREE.BoxGeometry(0.03, 0.2, 0.02),
        ringColor,
        { x: px, y: slabY + 0.18, z: pz },
        [0, altarYaw, range(-0.6, 0.6)],
        undefined,
        true,
      );
    }
  }
}

function placeOfferings(altarToWorld: LocalFrame, top: number) {
  // offerings: guttered candles, a bowl, wilted flowers
  for (const [lx, lz] of [
    [-1.15, 0.45],
    [-1.05, -0.5],
    [1.12, 0.4],
    [1.2, -0.42],
  ]) {
    const [px, pz] = altarToWorld(lx, lz);
    const candleHeight = range(0.12, 0.24);
    batch.cyl(0.05, 0.055, candleHeight, 6, 0xefe6cf, px, top + candleHeight / 2, pz);
    batch.add(
      new THREE.ConeGeometry(0.025, 0.07, 4),
      hdrColor(0xffc46b, 2.4),
      { x: px, y: top + candleHeight + 0.04, z: pz },
      undefined,
      undefined,
      true,
    );
  }
  {
    const [bowlX, bowlZ] = altarToWorld(0.6, 0.3);
    batch.cyl(0.18, 0.12, 0.1, 8, 0x6a5a4a, bowlX, top + 0.05, bowlZ);
    const [flowersX, flowersZ] = altarToWorld(-0.5, -0.35);
    for (let i = 0; i < 4; i++)
      batch.add(new THREE.IcosahedronGeometry(0.05, 0), pick([0xb388ff, 0xf8f8ff, 0xd8c060]), {
        x: flowersX + range(-0.1, 0.1),
        y: top + 0.03,
        z: flowersZ + range(-0.1, 0.1),
      });
  }
}
