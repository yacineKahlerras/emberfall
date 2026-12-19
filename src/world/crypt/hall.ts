/** The entry hall at the foot of the stair: the way out, the door left ajar, torches, coffins and Sir Aldric's memorial tablet. */
import * as THREE from 'three';
import { hdr } from '../../core/batch';
import { staticBox } from '../../core/physics';
import { interactables, readText } from '../../game/interact';
import {
  rr,
  pickR,
  TRIM,
  IRON,
  WOOD,
  WOOD_D,
  skull,
  bonePile,
  candles,
  urn,
  coffin,
  sconce,
  shaftTexture,
} from './kit';
import { HALL, STAIR, W } from './plan';
import { S, B, root, UP, qY } from './shared';
import { block, room, pilastersZ, cornerWebs } from './masonry';
import { lightAt, fire } from './light-pool';

export function buildHall() {
  const R = HALL;
  room(R, { n: 0 });
  pilastersZ(R.x0, 1, [-403, -396], R.h - 0.5);
  pilastersZ(R.x1, -1, [-403, -396], R.h - 0.5);
  for (const z of [-403, -396]) S.box(W(R), 0.45, 0.6, TRIM, 0, R.h - 0.22, z);
  buildEntryStair();
  buildDoorAjar();
  buildHallDressing();
  buildMemorialTablet();
  // ribs and webs
  for (const z of [-399.5]) S.box(W(R), 0.4, 0.5, TRIM, 0, R.h - 0.2, z);
  cornerWebs(R, R.h - 0.5);
}

function buildEntryStair() {
  const R = HALL;
  // the stair climbing south to the way out, between stepped parapets
  for (let i = 0; i < STAIR.n; i++) {
    const top = (i + 1) * STAIR.rise,
      front = STAIR.bottom + i * STAIR.run;
    const d = R.z1 - front;
    block(STAIR.x * 2, top, d, 0, top / 2, front + d / 2, 0x8a8478);
    S.box(STAIR.x * 2 + 0.04, 0.07, 0.12, 0x9a9284, 0, top - 0.02, front + 0.06);
    for (const s of [-1, 1])
      block(0.36, top + 0.95, STAIR.run + 0.01, s * (STAIR.x + 0.18), (top + 0.95) / 2, front + STAIR.run / 2, TRIM);
  }
  // landing parapets run to the wall
  const top = STAIR.n * STAIR.rise,
    lf = STAIR.bottom + STAIR.n * STAIR.run;
  for (const s of [-1, 1])
    block(0.36, top + 0.95, R.z1 - lf, s * (STAIR.x + 0.18), (top + 0.95) / 2, (lf + R.z1) / 2, TRIM);
  for (const s of [-1, 1]) {
    S.box(0.5, 0.28, 0.5, 0x9a9284, s * (STAIR.x + 0.18), STAIR.rise + 1.05, STAIR.bottom + STAIR.run / 2);
    S.add(new THREE.SphereGeometry(0.2, 10, 8), 0x8a8478, {
      x: s * (STAIR.x + 0.18),
      y: STAIR.rise + 1.36,
      z: STAIR.bottom + STAIR.run / 2,
    });
  }
}

function buildDoorAjar() {
  const R = HALL;
  const top = STAIR.n * STAIR.rise;
  // the door at the top, left ajar: a blade of cold daylight
  const dz = R.z1 - 0.02,
    dy = top;
  for (const s of [-1, 1]) S.box(0.34, 2.7, 0.3, TRIM, s * 0.98, dy + 1.35, dz - 0.1);
  S.add(new THREE.TorusGeometry(0.98, 0.17, 6, 18, Math.PI), TRIM, { x: 0, y: dy + 2.7, z: dz - 0.1 }, undefined, {
    x: 1,
    y: 1,
    z: 0.9,
  });
  B.box(1.64, 2.7, 0.04, hdr(0xdfe8ff, 2.6), 0, dy + 1.35, dz + 0.01, 0, true);
  B.add(
    new THREE.CylinderGeometry(0.82, 0.82, 0.04, 16, 1, false, -Math.PI / 2, Math.PI).rotateX(-Math.PI / 2),
    hdr(0xdfe8ff, 2.6),
    { x: 0, y: dy + 2.7, z: dz + 0.01 },
    undefined,
    undefined,
    true,
  );
  // door leaf hinged on the left, swung in a little
  const hx = -0.82,
    sw = 0.42,
    leafW = 1.64;
  const lx = hx + (Math.cos(sw) * leafW) / 2,
    lz = dz - 0.08 - (Math.sin(sw) * leafW) / 2;
  for (let k = 0; k < 5; k++) {
    const t = ((k + 0.5) / 5) * leafW - leafW / 2;
    B.box(
      leafW / 5 - 0.02,
      2.66,
      0.1,
      pickR([WOOD, WOOD_D, 0x3e2c1e]),
      lx + Math.cos(sw) * t,
      dy + 1.33,
      lz - Math.sin(sw) * t,
      sw,
    );
  }
  for (const y of [0.5, 2.2]) B.box(leafW, 0.1, 0.13, IRON, lx, dy + y, lz, sw);
  staticBox(lx, dy + 1.33, lz, leafW / 2, 1.33, 0.07, qY(sw));
  B.add(
    new THREE.TorusGeometry(0.1, 0.018, 4, 10),
    IRON,
    { x: lx + Math.cos(sw) * 0.55, y: dy + 1.3, z: lz - Math.sin(sw) * 0.55 - 0.08 },
    [0, sw, 0],
  );
  lightAt(new THREE.Vector3(0.3, dy + 2.0, R.z1 - 1.4), 0x9ab8ff, 4, 9, true);
  shafts(new THREE.Vector3(0.4, dy + 2.2, dz - 0.1), new THREE.Vector3(0.7, 0.9, STAIR.bottom + 1.2));
}

function buildHallDressing() {
  const R = HALL;
  // torches either side of the arch into the barrow
  for (const s of [-1, 1]) fire(sconce(B, s * 3.1, 2.75, R.z0 + 0.02, 0, 1), 0.55, 8, 11);
  // beside the stair: stone coffins and urns, offerings and bones
  for (const s of [-1, 1]) {
    const x = s * 3.7;
    block(1.1, 0.75, 2.3, x, 0.375, -396.6, 0x7e786e);
    S.box(1.25, 0.16, 2.45, 0x8e887c, x, 0.82, -396.6);
    S.box(0.5, 0.2, 1.6, 0x8e887c, x, 0.98, -396.7);
    urn(B, x - s * 0.1, 0, -394.3, 1.3);
    urn(B, x + s * 0.55, 0, -393.6, 1.0);
    candles(B, x, 0.9, -398.1, 3);
  }
  bonePile(B, -3.8, 0, -404.8, 0.5, 6);
  skull(B, 4.1, 0, -404.5, -2.2, 1, 0.2);
  coffin(B, 3.8, 0, -401.3, 1.4, 'broken', 0);
}

function buildMemorialTablet() {
  const R = HALL;
  // a memorial tablet on the east wall that you can read
  S.box(0.12, 1.3, 2.0, 0x9a9488, R.x1 - 0.06, 1.75, -400.5);
  S.box(0.16, 0.18, 2.2, TRIM, R.x1 - 0.08, 2.48, -400.5);
  for (let i = 0; i < 6; i++)
    B.box(0.02, 0.06, rr(1.1, 1.6), 0x2a2620, R.x1 - 0.13, 2.2 - i * 0.16, -400.5 + rr(-0.1, 0.1));
  candles(B, R.x1 - 0.35, 0, -399.3, 2);
  candles(B, R.x1 - 0.35, 0, -401.7, 3);
  interactables.push({
    pos: new THREE.Vector3(R.x1 - 1, 0, -400.5),
    radius: 1.7,
    label: 'Read the tablet',
    enabled: true,
    use: () =>
      readText(
        'HERE LIES SIR ALDRIC OF HOLLOW REST\nKnight of the Ember Watch, who held the fen road nine winters against the dead.\n\nHe swore he would not rest while one of them still walked.\nHe kept his oath.\n\nScratched beneath, in a newer hand:\n"He does not sleep. The gate is the only thing holding him."',
        'A memorial tablet',
      ),
  });
}

/** Crossed additive planes: a shaft of light from `from` down to `to`. */
function shafts(from: THREE.Vector3, to: THREE.Vector3) {
  const tex = shaftTexture();
  const mat = new THREE.MeshBasicMaterial({
    map: tex,
    color: new THREE.Color(0.55, 0.64, 0.85).multiplyScalar(0.13),
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    side: THREE.DoubleSide,
    toneMapped: false,
  });
  const len = from.distanceTo(to);
  const dir = from.clone().sub(to).normalize();
  for (let i = 0; i < 3; i++) {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.9 + i * 0.25, len), mat);
    m.position.copy(from).addScaledVector(dir, -len / 2);
    m.quaternion.setFromUnitVectors(UP, dir);
    m.rotateY((i / 3) * Math.PI);
    m.renderOrder = 3;
    root.add(m);
  }
}
