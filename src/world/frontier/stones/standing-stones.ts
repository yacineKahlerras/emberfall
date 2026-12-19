// The ring of nine standing stones: leaning monoliths with lichen, moss and runes, and one fallen stone.
import * as THREE from 'three';
import { batch, hdr } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { range, rng, pick } from '../../../core/math';
import { reserve } from '../../nature';
import { groundHeight, minY, local, yawToward, propBox } from '../props';
import { GREYS, LICHEN, CYAN, VIOLET } from './palette';
import { monolithGeo } from './monolith';
import { glyph } from './runes';
import { SX, SZ, R } from './site';

const runeCol = () => hdr(rng() < 0.6 ? CYAN : VIOLET, range(1.1, 1.5));

export function raiseStoneRing() {
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + 0.17 + range(-0.04, 0.04);
    const x = SX + Math.cos(a) * R,
      z = SZ + Math.sin(a) * R;
    const yaw = yawToward(x, z, SX, SZ) + range(-0.12, 0.12);
    const color = pick(GREYS);
    const w = range(1.2, 1.6),
      d = range(0.7, 0.95);
    if (i === 5) {
      layFallenStone(i, x, z, yaw, color, w, d);
      continue;
    }
    raiseStandingStone(i, x, z, yaw, color, w, d);
  }
}

function layFallenStone(i: number, x: number, z: number, yaw: number, color: number, w: number, d: number) {
  // the fallen stone: lying on its back, half sunk, its stump still standing
  const h = 4.6;
  const g = monolithGeo(w, h, d, i * 7);
  const y = minY(x, z, 2.5) - 0.25;
  const fallYaw = yaw + 0.5;
  // toppled outward: rotated -90° about local X, the crown points along local -Z (away from the centre)
  const P = local(x, z, fallYaw);
  const [fx, fz] = P(0, -0.8);
  batch.add(g, color, { x: fx, y: y + d / 2, z: fz }, [-Math.PI / 2 + 0.06, fallYaw, 0.05]);
  const [cx, cz] = P(0, -0.8 - h / 2);
  propBox(cx, y + d / 2, cz, w / 2, d / 2, h / 2, fallYaw);
  batch.add(monolithGeo(w * 0.95, 0.9, d * 0.95, 99), color, { x, y: y - 0.1, z }, [0, yaw, 0]);
  for (let k = 0; k < 5; k++) {
    const [lx, lz] = P(range(-0.45, 0.45), -0.8 - range(0.5, h - 0.8));
    batch.add(
      new THREE.IcosahedronGeometry(range(0.15, 0.3), 0),
      pick(LICHEN),
      { x: lx, y: y + d + 0.01, z: lz },
      [0, rng() * 6, 0],
      { x: 1, y: 0.15, z: 1 },
    );
  }
  reserve(cx, cz, 2.8);
}

function raiseStandingStone(i: number, x: number, z: number, yaw: number, color: number, w: number, d: number) {
  const h = range(3.4, 5.0) * (i === 0 ? 1.25 : 1);
  const lean: [number, number] =
    i === 2 ? [-0.2, 0.04] : i === 7 ? [0.05, 0.16] : [range(-0.05, 0.05), range(-0.05, 0.05)];
  const y = minY(x, z, 0.9) - 0.6;
  const rot: [number, number, number] = [lean[0], yaw, lean[1]];
  const q = new THREE.Quaternion().setFromEuler(new THREE.Euler(rot[0], rot[1], rot[2], 'YXZ'));
  const m = new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), q, new THREE.Vector3(1, 1, 1));
  batch.add(monolithGeo(w, h, d, i * 7), color, { x, y, z }, rot);
  // collider: centre of the stone along its (leaning) axis
  const mid = new THREE.Vector3(0, h / 2, 0).applyMatrix4(m);
  staticBox(mid.x, mid.y, mid.z, w * 0.45, h / 2, d * 0.45, q);
  growLichenAndMoss(m, w, h, d, rot);
  // runes on the inner face of most stones
  if (i % 3 !== 1) carveRunes(x, y, z, h, d, rot);
  reserve(x, z, 1.6);
}

function growLichenAndMoss(m: THREE.Matrix4, w: number, h: number, d: number, rot: [number, number, number]) {
  // lichen patches and moss at the foot (local space, then the stone's transform)
  const local3 = (lx: number, ly: number, lz: number) => new THREE.Vector3(lx, ly, lz).applyMatrix4(m);
  for (let k = 0; k < 7; k++) {
    const side = pick([1, -1]);
    const ly = range(0.7, h * 0.85);
    const taper = 1 - 0.28 * (ly / h) ** 2;
    const onFront = rng() < 0.6;
    const p = onFront
      ? local3(range(-0.4, 0.4) * w * taper, ly, side * (d / 2) * taper + side * 0.02)
      : local3(side * (w / 2) * taper + side * 0.02, ly, range(-0.3, 0.3) * d);
    const sc = range(0.12, 0.26);
    const g = new THREE.IcosahedronGeometry(1, 0);
    g.scale(onFront ? sc : 0.05, sc * range(0.6, 1.1), onFront ? 0.05 : sc);
    batch.add(g, pick(LICHEN), p, rot);
  }
  for (let k = 0; k < 4; k++) {
    const p = local3(range(-0.6, 0.6) * w, 0.62, range(-0.6, 0.6) * d);
    batch.add(
      new THREE.IcosahedronGeometry(range(0.2, 0.35), 0),
      0x4a6a32,
      { x: p.x, y: groundHeight(p.x, p.z) + 0.05, z: p.z },
      [0, rng() * 6, 0],
      { x: 1.2, y: 0.4, z: 1.2 },
    );
  }
}

function carveRunes(x: number, y: number, z: number, h: number, d: number, rot: [number, number, number]) {
  const col = runeCol();
  const n = 2 + Math.floor(rng() * 3);
  const glyphs: { g: THREE.BufferGeometry; color: THREE.Color }[] = [];
  for (let k = 0; k < n; k++) glyphs.push(...glyph(0, 1.5 + k * 0.62, 0.36, col));
  for (const { g, color: c } of glyphs) {
    // push each stroke onto the tapered, chipped face
    g.computeBoundingBox();
    const ly = g.boundingBox!.getCenter(new THREE.Vector3()).y;
    const taper = 1 - 0.28 * (ly / h) ** 2;
    g.translate(0, 0, (d / 2) * taper + 0.035);
    batch.add(g, c, { x, y, z }, rot, undefined, true);
  }
}
