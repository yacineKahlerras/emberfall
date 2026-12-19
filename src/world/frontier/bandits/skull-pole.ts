// A pole topped with a horned skull, bones and a red rag hanging from a crossbar.
import * as THREE from 'three';
import { localToWorld } from '../../../core/math';
import { batch } from '../../../core/batch';
import { reserve } from '../../nature';
import { WOOD_DARK, ROPE, BONE, groundHeight, vec3, cylinderBetween, propBox } from '../props';
import { skull } from './skull';
import { campPoint, GATE_ANGLE, PALISADE_RADIUS } from './camp-frame';

export function skullPole(x: number, z: number, rot: number) {
  const y = groundHeight(x, z);
  cylinderBetween(vec3(x, y - 0.3, z), vec3(x, y + 2.9, z), 0.07, WOOD_DARK, 6, 0.05);
  skull(x, y + 3.0, z, rot, 1.1, true);
  const toWorld = localToWorld(x, z, rot);
  const [ax, az] = toWorld(-0.5, 0),
    [bx, bz] = toWorld(0.5, 0);
  cylinderBetween(vec3(ax, y + 2.4, az), vec3(bx, y + 2.4, bz), 0.04, WOOD_DARK, 4);
  for (const boneOffset of [-0.42, 0.42]) {
    const [px, pz] = toWorld(boneOffset, 0);
    cylinderBetween(vec3(px, y + 2.38, pz), vec3(px, y + 1.95, pz), 0.01, ROPE, 3);
    batch.box(0.05, 0.3, 0.05, BONE, px, y + 1.8, pz, rot + boneOffset);
  }
  const [ragX, ragZ] = toWorld(0.1, 0.08);
  batch.add(new THREE.BoxGeometry(0.3, 0.6, 0.02), 0x8e1f2b, { x: ragX, y: y + 2.05, z: ragZ }, [0, rot, 0.1]);
  propBox(x, y + 1.3, z, 0.12, 1.3, 0.12, rot);
}

export function placeGateSkullPoles() {
  for (const side of [-1, 1]) {
    const [poleX, poleZ] = campPoint(GATE_ANGLE + side * 0.2, PALISADE_RADIUS - 3);
    skullPole(poleX, poleZ, Math.atan2(Math.cos(GATE_ANGLE), Math.sin(GATE_ANGLE)));
    reserve(poleX, poleZ, 0.8);
  }
}
