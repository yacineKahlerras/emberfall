// Inside the tower: the flagstone floor, the stair along the wall, the lookout ledge, old joists and a hearth.
import * as THREE from 'three';
import { batch, stoneBatch } from '../../../core/batch';
import { staticBox, staticCylinder } from '../../../core/physics';
import { addFlame } from '../../structures';
import { frontierSpots } from '../spots';
import { vec3, cylinderBetween, yawQuaternion, brazier } from '../props';
import { TRIM, DARK } from './palette';
import type { RuinsSite } from './site';

export function buildFloorAndStair(site: RuinsSite) {
  const {
    towerX,
    towerZ,
    innerRadius,
    foundationY,
    floorY,
    ringPoint,
    tangentYaw,
    stairSteps,
    stepRise,
    stepAngle,
    stairStartAngle,
  } = site;
  // interior floor of flagstones
  stoneBatch.cyl(
    innerRadius + 0.05,
    innerRadius + 0.05,
    floorY - foundationY + 0.4,
    20,
    0x857f76,
    towerX,
    (floorY + foundationY - 0.4) / 2,
    towerZ,
  );
  staticCylinder(
    towerX,
    (floorY + foundationY - 0.4) / 2,
    towerZ,
    (floorY - foundationY + 0.4) / 2,
    innerRadius + 0.05,
  );
  // the stair, hugging the inner wall
  for (let step = 0; step < stairSteps; step++) {
    const angle = stairStartAngle + (step + 0.5) * stepAngle;
    const [px, pz] = ringPoint(angle, innerRadius - 0.72);
    const stepHeight = (step + 1) * stepRise;
    const stepWidth = (innerRadius - 0.72) * stepAngle + 0.12;
    stoneBatch.box(
      stepWidth,
      stepHeight,
      1.45,
      step % 2 ? TRIM : 0x908a80,
      px,
      floorY + stepHeight / 2,
      pz,
      tangentYaw(angle),
    );
    staticBox(px, floorY + stepHeight / 2, pz, stepWidth / 2, stepHeight / 2, 0.72, yawQuaternion(tangentYaw(angle)));
  }
}

export function buildLedge(site: RuinsSite) {
  const { innerRadius, ringPoint, tangentYaw, ledgeY, ledgeStartAngle, ledgeEndAngle, breachAngle } = site;
  // the ledge: a broad stone walk on corbels, looking out through the breach
  const ledgeSegments = 6;
  for (let segment = 0; segment < ledgeSegments; segment++) {
    const angle = ledgeStartAngle + ((segment + 0.5) / ledgeSegments) * (ledgeEndAngle - ledgeStartAngle);
    const [px, pz] = ringPoint(angle, innerRadius - 0.8);
    const segmentWidth = (innerRadius - 0.8) * ((ledgeEndAngle - ledgeStartAngle) / ledgeSegments) + 0.14;
    stoneBatch.box(segmentWidth, 0.45, 1.6, 0x908a80, px, ledgeY - 0.225, pz, tangentYaw(angle));
    staticBox(px, ledgeY - 0.225, pz, segmentWidth / 2, 0.225, 0.8, yawQuaternion(tangentYaw(angle)));
    // low lip along the inner edge so nothing tumbles off
    const [lipX, lipZ] = ringPoint(angle, innerRadius - 1.5);
    const lipWidth = (innerRadius - 1.5) * ((ledgeEndAngle - ledgeStartAngle) / ledgeSegments) + 0.06;
    stoneBatch.box(lipWidth, 0.5, 0.25, TRIM, lipX, ledgeY + 0.25, lipZ, tangentYaw(angle));
    staticBox(lipX, ledgeY + 0.25, lipZ, lipWidth / 2, 0.25, 0.13, yawQuaternion(tangentYaw(angle)));
    const [corbelX, corbelZ] = ringPoint(angle, innerRadius - 0.35);
    stoneBatch.box(0.4, 0.7, 0.7, TRIM, corbelX, ledgeY - 0.75, corbelZ, tangentYaw(angle));
  }
  {
    const [lookoutX, lookoutZ] = ringPoint(breachAngle, innerRadius - 0.8);
    frontierSpots.ruinsLedge = new THREE.Vector3(lookoutX, ledgeY, lookoutZ);
  }
}

export function buildJoistsAndBeam(site: RuinsSite) {
  const { innerRadius, floorY, angleBetween, ringPoint, tangentYaw, breachAngle } = site;
  // old joist sockets and a broken beam high inside
  for (let i = 0; i < 10; i++) {
    const angle = (i / 10) * Math.PI * 2 + 0.2;
    if (angleBetween(angle, breachAngle) < 0.7) continue;
    const [socketX, socketZ] = ringPoint(angle, innerRadius - 0.01);
    batch.box(0.3, 0.3, 0.08, DARK, socketX, floorY + 9.0, socketZ, tangentYaw(angle));
  }
  {
    const angle = breachAngle + Math.PI;
    const [ax, az] = ringPoint(angle, innerRadius - 0.1),
      [bx, bz] = ringPoint(angle + 0.25, innerRadius - 2.6);
    cylinderBetween(vec3(ax, floorY + 9.0, az), vec3(bx, floorY + 8.3, bz), 0.14, 0x4a3a2a, 4);
  }
}

export function lightHearth(site: RuinsSite) {
  const { innerRadius, floorY, ringPoint, stairStartAngle } = site;
  // a cold hearth brazier inside, normal fire
  const angle = stairStartAngle - 1.35;
  const [brazierX, brazierZ] = ringPoint(angle, innerRadius - 1.0);
  const coalsY = brazier(brazierX, brazierZ, 0.95, floorY);
  addFlame(brazierX, coalsY, brazierZ, true, 1.1);
}
