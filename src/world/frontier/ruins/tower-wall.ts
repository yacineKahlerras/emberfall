// The tower's round wall: segments with a jagged, broken top, corbels, arrow slits and ivy; and the standard on top.
import { batch, stoneBatch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { range, rng, fbm } from '../../../core/math';
import { yawQuaternion, banner } from '../props';
import { pickStoneColor, TRIM, DARK } from './palette';
import { ivy } from './ivy';
import type { RuinsSite } from './site';

/** The highest surviving stretch of wall (where the standard flies). */
export type WallCrown = { angle: number; top: number };

export function buildTowerWall(site: RuinsSite): WallCrown {
  const {
    outerRadius,
    wallThickness,
    midRadius,
    foundationY,
    floorY,
    doorAngle,
    angleBetween,
    ringPoint,
    tangentYaw,
    ledgeY,
    breachAngle,
  } = site;
  const segmentCount = 26;
  let crown = { angle: 0, top: -Infinity };
  for (let i = 0; i < segmentCount; i++) {
    const angle = doorAngle + ((i + 0.5) / segmentCount) * Math.PI * 2;
    const breachFalloff = Math.exp(-((angleBetween(angle, breachAngle) / 0.55) ** 2));
    const secondCollapseFalloff = Math.exp(-((angleBetween(angle, breachAngle - 2.0) / 0.4) ** 2)); // a second, smaller collapse
    let height =
      14.2 - (14.2 - (ledgeY - floorY) - 1.25) * breachFalloff - 3.2 * secondCollapseFalloff + fbm(i * 0.9, 3.3) * 2.2;
    height = Math.max(height, ledgeY - floorY + 1.1);
    const wallTop = floorY + height;
    const [px, pz] = ringPoint(angle, midRadius);
    const segmentWidth = (2 * Math.PI * outerRadius) / segmentCount + 0.12;
    const segmentYaw = tangentYaw(angle);
    const isDoor = i === 0 || i === segmentCount - 1;
    if (!isDoor && wallTop > crown.top && angleBetween(angle, breachAngle) > 1.2) crown = { angle, top: wallTop };
    const bottom = foundationY - 0.4;
    if (isDoor) {
      const lintel = floorY + 3.3;
      stoneBatch.box(
        segmentWidth,
        wallTop - lintel,
        wallThickness,
        pickStoneColor(),
        px,
        (lintel + wallTop) / 2,
        pz,
        segmentYaw,
      );
      staticBox(
        px,
        (lintel + wallTop) / 2,
        pz,
        segmentWidth / 2,
        (wallTop - lintel) / 2,
        wallThickness / 2,
        yawQuaternion(segmentYaw),
      );
    } else {
      stoneBatch.box(
        segmentWidth,
        wallTop - bottom,
        wallThickness,
        pickStoneColor(),
        px,
        (bottom + wallTop) / 2,
        pz,
        segmentYaw,
      );
      staticBox(
        px,
        (bottom + wallTop) / 2,
        pz,
        segmentWidth / 2,
        (wallTop - bottom) / 2,
        wallThickness / 2,
        yawQuaternion(segmentYaw),
      );
    }
    // jagged crown: a smaller stone or two left standing on top
    if (rng() < 0.7) {
      const [crownStoneX, crownStoneZ] = ringPoint(angle + range(-0.05, 0.05), midRadius + range(-0.15, 0.15));
      const crownStoneHeight = range(0.3, 0.9);
      stoneBatch.box(
        segmentWidth * range(0.4, 0.8),
        crownStoneHeight,
        wallThickness * range(0.6, 0.9),
        pickStoneColor(),
        crownStoneX,
        wallTop + crownStoneHeight / 2 - 0.05,
        crownStoneZ,
        segmentYaw + range(-0.1, 0.1),
      );
    }
    // corbels and merlons survive only where the wall is near full height
    if (height > 13.2) {
      const [corbelX, corbelZ] = ringPoint(angle, outerRadius + 0.25);
      stoneBatch.box(segmentWidth, 0.6, 0.6, TRIM, corbelX, floorY + 12.7, corbelZ, segmentYaw);
      if (i % 2 === 0) {
        const [merlonX, merlonZ] = ringPoint(angle, outerRadius + 0.05);
        stoneBatch.box(segmentWidth * 0.8, 1.1, 0.7, pickStoneColor(), merlonX, wallTop + 0.5, merlonZ, segmentYaw);
      }
    }
    // battered plinth and a string course
    const [plinthX, plinthZ] = ringPoint(angle, outerRadius + 0.3);
    if (!isDoor) stoneBatch.box(segmentWidth + 0.2, 1.4, 0.9, TRIM, plinthX, foundationY + 0.55, plinthZ, segmentYaw);
    if (height > 7.4) {
      const [courseX, courseZ] = ringPoint(angle, outerRadius + 0.08);
      stoneBatch.box(segmentWidth + 0.05, 0.3, 0.35, TRIM, courseX, floorY + 7.0, courseZ, segmentYaw);
    }
    // arrow slits
    if (!isDoor && i % 4 === 1) {
      for (const slitY of [2.6, 8.8]) {
        if (slitY + 1 > height) continue;
        const [slitX, slitZ] = ringPoint(angle, outerRadius + 0.02);
        batch.box(0.2, 1.3, 0.08, DARK, slitX, floorY + slitY, slitZ, segmentYaw);
      }
    }
    // ivy creeping up the outside
    if (rng() < 0.4) {
      const [ivyX, ivyZ] = ringPoint(angle, outerRadius + 0.12);
      ivy(ivyX, foundationY + 0.5, ivyZ, segmentYaw, Math.min(height - 0.5, range(3, 8)), segmentWidth * 1.1);
    }
  }
  return crown;
}

export function raiseStandard(site: RuinsSite, crown: WallCrown) {
  const { midRadius, ringPoint, tangentYaw } = site;
  const [standardX, standardZ] = ringPoint(crown.angle, midRadius);
  banner(standardX, standardZ, tangentYaw(crown.angle), 0x3e4a3a, 3.4, 1.0, 2.2, 'none', crown.top - 0.3);
}
