// The ring of nine standing stones: leaning monoliths with lichen, moss and runes, and one fallen stone.
import * as THREE from 'three';
import { batch, hdrColor } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { range, rng, pick, localToWorld } from '../../../core/math';
import { reserve } from '../../nature';
import { groundHeight, lowestGroundUnder, yawToward, propBox } from '../props';
import { GREYS, LICHEN, CYAN, VIOLET } from './palette';
import { monolithGeometry } from './monolith';
import { runeGlyph } from './runes';
import { CIRCLE_X, CIRCLE_Z, CIRCLE_RADIUS } from './site';

const pickRuneColor = () => hdrColor(rng() < 0.6 ? CYAN : VIOLET, range(1.1, 1.5));

export function raiseStoneRing() {
  for (let i = 0; i < 9; i++) {
    const angle = (i / 9) * Math.PI * 2 + 0.17 + range(-0.04, 0.04);
    const x = CIRCLE_X + Math.cos(angle) * CIRCLE_RADIUS,
      z = CIRCLE_Z + Math.sin(angle) * CIRCLE_RADIUS;
    const yaw = yawToward(x, z, CIRCLE_X, CIRCLE_Z) + range(-0.12, 0.12);
    const color = pick(GREYS);
    const width = range(1.2, 1.6),
      depth = range(0.7, 0.95);
    if (i === 5) {
      layFallenStone(i, x, z, yaw, color, width, depth);
      continue;
    }
    raiseStandingStone(i, x, z, yaw, color, width, depth);
  }
}

function layFallenStone(i: number, x: number, z: number, yaw: number, color: number, width: number, depth: number) {
  // the fallen stone: lying on its back, half sunk, its stump still standing
  const height = 4.6;
  const geometry = monolithGeometry(width, height, depth, i * 7);
  const y = lowestGroundUnder(x, z, 2.5) - 0.25;
  const fallYaw = yaw + 0.5;
  // toppled outward: rotated -90° about local X, the crown points along local -Z (away from the centre)
  const toWorld = localToWorld(x, z, fallYaw);
  const [slabX, slabZ] = toWorld(0, -0.8);
  batch.add(geometry, color, { x: slabX, y: y + depth / 2, z: slabZ }, [-Math.PI / 2 + 0.06, fallYaw, 0.05]);
  const [colliderX, colliderZ] = toWorld(0, -0.8 - height / 2);
  propBox(colliderX, y + depth / 2, colliderZ, width / 2, depth / 2, height / 2, fallYaw);
  batch.add(monolithGeometry(width * 0.95, 0.9, depth * 0.95, 99), color, { x, y: y - 0.1, z }, [0, yaw, 0]);
  for (let patch = 0; patch < 5; patch++) {
    const [lx, lz] = toWorld(range(-0.45, 0.45), -0.8 - range(0.5, height - 0.8));
    batch.add(
      new THREE.IcosahedronGeometry(range(0.15, 0.3), 0),
      pick(LICHEN),
      { x: lx, y: y + depth + 0.01, z: lz },
      [0, rng() * 6, 0],
      { x: 1, y: 0.15, z: 1 },
    );
  }
  reserve(colliderX, colliderZ, 2.8);
}

function raiseStandingStone(i: number, x: number, z: number, yaw: number, color: number, width: number, depth: number) {
  const height = range(3.4, 5.0) * (i === 0 ? 1.25 : 1);
  const lean: [number, number] =
    i === 2 ? [-0.2, 0.04] : i === 7 ? [0.05, 0.16] : [range(-0.05, 0.05), range(-0.05, 0.05)];
  const y = lowestGroundUnder(x, z, 0.9) - 0.6;
  const rot: [number, number, number] = [lean[0], yaw, lean[1]];
  const rotation = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ'));
  const transform = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), rotation, new THREE.Vector3(1, 1, 1));
  batch.add(monolithGeometry(width, height, depth, i * 7), color, { x, y, z }, rot);
  // collider: centre of the stone along its (leaning) axis
  const mid = new THREE.Vector3(0, height / 2, 0).applyMatrix4(transform);
  staticBox(mid.x, mid.y, mid.z, width * 0.45, height / 2, depth * 0.45, rotation);
  growLichenAndMoss(transform, width, height, depth, rot);
  // runes on the inner face of most stones
  if (i % 3 !== 1) carveRunes(x, y, z, height, depth, rot);
  reserve(x, z, 1.6);
}

function growLichenAndMoss(
  transform: THREE.Matrix4,
  width: number,
  height: number,
  depth: number,
  rot: [number, number, number],
) {
  // lichen patches and moss at the foot (local space, then the stone's transform)
  const toStoneSpace = (lx: number, ly: number, lz: number) => new THREE.Vector3(lx, ly, lz).applyMatrix4(transform);
  for (let patch = 0; patch < 7; patch++) {
    const side = pick([1, -1]);
    const ly = range(0.7, height * 0.85);
    const taper = 1 - 0.28 * (ly / height) ** 2;
    const onFront = rng() < 0.6;
    const position = onFront
      ? toStoneSpace(range(-0.4, 0.4) * width * taper, ly, side * (depth / 2) * taper + side * 0.02)
      : toStoneSpace(side * (width / 2) * taper + side * 0.02, ly, range(-0.3, 0.3) * depth);
    const size = range(0.12, 0.26);
    const geometry = new THREE.IcosahedronGeometry(1, 0);
    geometry.scale(onFront ? size : 0.05, size * range(0.6, 1.1), onFront ? 0.05 : size);
    batch.add(geometry, pick(LICHEN), position, rot);
  }
  for (let patch = 0; patch < 4; patch++) {
    const position = toStoneSpace(range(-0.6, 0.6) * width, 0.62, range(-0.6, 0.6) * depth);
    batch.add(
      new THREE.IcosahedronGeometry(range(0.2, 0.35), 0),
      0x4a6a32,
      { x: position.x, y: groundHeight(position.x, position.z) + 0.05, z: position.z },
      [0, rng() * 6, 0],
      { x: 1.2, y: 0.4, z: 1.2 },
    );
  }
}

function carveRunes(x: number, y: number, z: number, height: number, depth: number, rot: [number, number, number]) {
  const runeColor = pickRuneColor();
  const glyphCount = 2 + Math.floor(rng() * 3);
  const glyphs: { geometry: THREE.BufferGeometry; color: THREE.Color }[] = [];
  for (let i = 0; i < glyphCount; i++) glyphs.push(...runeGlyph(0, 1.5 + i * 0.62, 0.36, runeColor));
  for (const { geometry: stroke, color } of glyphs) {
    // push each stroke onto the tapered, chipped face
    stroke.computeBoundingBox();
    const strokeY = stroke.boundingBox!.getCenter(new THREE.Vector3()).y;
    const taper = 1 - 0.28 * (strokeY / height) ** 2;
    stroke.translate(0, 0, (depth / 2) * taper + 0.035);
    batch.add(stroke, color, { x, y, z }, rot, undefined, true);
  }
}
