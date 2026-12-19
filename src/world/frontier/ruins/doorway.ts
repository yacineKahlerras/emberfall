// The tower doorway: jambs, a broken arch, the threshold, and the worn step up to it.
import { stoneBatch } from '../../../core/batch';
import { staticBox } from '../../../core/physics';
import { groundHeight, yawQuaternion } from '../props';
import { TRIM } from './palette';
import type { RuinsSite } from './site';

export function buildDoorway(site: RuinsSite) {
  const { outerRadius, wallThickness, midRadius, foundationY, floorY, doorAngle, ringPoint, tangentYaw } = site;
  for (const side of [-1, 1]) {
    const angle = doorAngle + side * 0.27;
    const [jambX, jambZ] = ringPoint(angle, outerRadius + 0.15);
    stoneBatch.box(0.6, 3.6, 1.0, TRIM, jambX, floorY + 1.6, jambZ, tangentYaw(angle));
  }
  {
    const [lintelX, lintelZ] = ringPoint(doorAngle, outerRadius + 0.2);
    stoneBatch.box(2.9, 0.55, 0.9, TRIM, lintelX, floorY + 3.55, lintelZ, tangentYaw(doorAngle));
    const [keystoneX, keystoneZ] = ringPoint(doorAngle, outerRadius + 0.35);
    stoneBatch.box(0.5, 0.75, 0.5, TRIM, keystoneX, floorY + 3.75, keystoneZ, tangentYaw(doorAngle));
    const [thresholdX, thresholdZ] = ringPoint(doorAngle, midRadius);
    stoneBatch.box(
      2.4,
      floorY - foundationY + 0.4,
      wallThickness + 0.3,
      TRIM,
      thresholdX,
      (floorY + foundationY - 0.4) / 2 + 0.01,
      thresholdZ,
      tangentYaw(doorAngle),
    );
  }
}

export function buildThresholdStep(site: RuinsSite) {
  const { outerRadius, floorY, doorAngle, ringPoint, tangentYaw } = site;
  const [stepX, stepZ] = ringPoint(doorAngle, outerRadius + 0.95);
  const stepGroundY = groundHeight(stepX, stepZ);
  const stepTop = Math.max(stepGroundY + 0.05, (floorY + stepGroundY) / 2);
  stoneBatch.box(
    2.4,
    stepTop - stepGroundY + 0.5,
    0.9,
    TRIM,
    stepX,
    (stepTop + stepGroundY - 0.5) / 2,
    stepZ,
    tangentYaw(doorAngle),
  );
  staticBox(
    stepX,
    (stepTop + stepGroundY - 0.5) / 2,
    stepZ,
    1.2,
    (stepTop - stepGroundY + 0.5) / 2,
    0.45,
    yawQuaternion(tangentYaw(doorAngle)),
  );
}
