// The old gate on the road in: two stone pillars, the lintel fallen beside them.
import * as THREE from 'three';
import { stoneBatch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { reserve } from '../../nature';
import { groundHeight, lowestGroundUnder, yawQuaternion, rubble, propBox } from '../props';
import { STONE_COLORS, pickStoneColor, TRIM } from './palette';
import { ivy } from './ivy';
import type { RuinsSite } from './site';

export function buildOldGate(site: RuinsSite) {
  const { doorAngle, ringPoint, tangentYaw } = site;
  const [gateX, gateZ] = ringPoint(doorAngle, 14);
  const gateYaw = tangentYaw(doorAngle);
  const acrossX = Math.cos(gateYaw),
    acrossZ = -Math.sin(gateYaw),
    outX = Math.sin(gateYaw),
    outZ = Math.cos(gateYaw);
  const pillarHeights = [4.6, 3.1];
  [-1, 1].forEach((side, i) => {
    const px = gateX + acrossX * side * 2.3,
      pz = gateZ + acrossZ * side * 2.3;
    const baseY = lowestGroundUnder(px, pz, 0.8) - 0.4;
    stoneBatch.box(
      1.3,
      pillarHeights[i] + 0.4,
      1.3,
      pickStoneColor(),
      px,
      baseY + (pillarHeights[i] + 0.4) / 2,
      pz,
      gateYaw,
    );
    stoneBatch.box(1.6, 0.6, 1.6, TRIM, px, baseY + 0.6, pz, gateYaw);
    staticBox(
      px,
      baseY + (pillarHeights[i] + 0.4) / 2,
      pz,
      0.65,
      (pillarHeights[i] + 0.4) / 2,
      0.65,
      yawQuaternion(gateYaw),
    );
    if (i === 0) stoneBatch.box(1.5, 0.4, 1.5, TRIM, px, baseY + pillarHeights[i] + 0.55, pz, gateYaw);
    if (i === 0) ivy(px + outX * 0.7, baseY + 0.4, pz + outZ * 0.7, gateYaw, 3.2, 1.2);
  });
  const lintelX = gateX + acrossX * 3.6 + outX * 1.2,
    lintelZ = gateZ + acrossZ * 3.6 + outZ * 1.2;
  stoneBatch.add(
    new THREE.BoxGeometry(4.6, 0.6, 0.9),
    TRIM,
    { x: lintelX, y: groundHeight(lintelX, lintelZ) + 0.18, z: lintelZ },
    [0.08, gateYaw + 1.2, 0.1],
  );
  propBox(lintelX, groundHeight(lintelX, lintelZ) + 0.3, lintelZ, 2.3, 0.3, 0.45, gateYaw + 1.2);
  rubble(stoneBatch, gateX + acrossX * 2.3, gateZ + acrossZ * 2.3, 1.6, 8, STONE_COLORS);
  reserve(gateX, gateZ, 4);
}
