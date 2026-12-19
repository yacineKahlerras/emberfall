// The Old Watch's measurements: tower centre and radii, floor height, door direction, and the stair and ledge layout.
import { RUINS } from '../../layout';
import { groundHeight, lowestGroundUnder, yawAlong } from '../props';

/** Everything the build steps need to know about the tower's shape and placement. */
export interface RuinsSite {
  towerX: number;
  towerZ: number;
  outerRadius: number;
  wallThickness: number;
  innerRadius: number;
  midRadius: number;
  foundationY: number;
  floorY: number;
  doorAngle: number;
  angleBetween: (angle: number, otherAngle: number) => number;
  ringPoint: (angle: number, radius: number) => [number, number];
  tangentYaw: (angle: number) => number;
  stairSteps: number;
  stepRise: number;
  stepAngle: number;
  stairStartAngle: number;
  ledgeY: number;
  ledgeStartAngle: number;
  ledgeEndAngle: number;
  breachAngle: number;
}

export function measureRuinsSite(): RuinsSite {
  const { x: ruinsX, z: ruinsZ } = RUINS;
  const towerX = ruinsX - 3,
    towerZ = ruinsZ - 2; // the tower
  const outerRadius = 5.4,
    wallThickness = 1.1,
    innerRadius = outerRadius - wallThickness,
    midRadius = outerRadius - wallThickness / 2;
  const foundationY = lowestGroundUnder(towerX, towerZ, outerRadius) - 0.35;
  let floorY = -Infinity;
  for (let i = 0; i < 12; i++) {
    const angle = (i / 12) * Math.PI * 2;
    floorY = Math.max(
      floorY,
      groundHeight(towerX + Math.cos(angle) * innerRadius * 0.8, towerZ + Math.sin(angle) * innerRadius * 0.8),
    );
  }
  floorY = Math.max(floorY, groundHeight(towerX, towerZ)) + 0.12;
  const doorAngle = Math.atan2(-42 - towerZ, -214 - towerX); // doorway faces the road in from the east
  const angleBetween = (angle: number, otherAngle: number) =>
    Math.abs(Math.atan2(Math.sin(angle - otherAngle), Math.cos(angle - otherAngle)));
  const ringPoint = (angle: number, radius: number): [number, number] => [
    towerX + Math.cos(angle) * radius,
    towerZ + Math.sin(angle) * radius,
  ];
  const tangentYaw = (angle: number) => yawAlong(0, 0, -Math.sin(angle), Math.cos(angle));

  // stair + ledge layout (inside, along the wall, turning away from the door)
  const stairSteps = 14,
    stepRise = 0.34,
    stepAngle = 0.2,
    stairStartAngle = doorAngle + 0.72;
  const ledgeY = floorY + stairSteps * stepRise;
  const ledgeStartAngle = stairStartAngle + stairSteps * stepAngle,
    ledgeEndAngle = ledgeStartAngle + 1.25;
  const breachAngle = (ledgeStartAngle + ledgeEndAngle) / 2; // the wall broke away above the ledge: a lookout
  return {
    towerX,
    towerZ,
    outerRadius,
    wallThickness,
    innerRadius,
    midRadius,
    foundationY,
    floorY,
    doorAngle,
    angleBetween,
    ringPoint,
    tangentYaw,
    stairSteps,
    stepRise,
    stepAngle,
    stairStartAngle,
    ledgeY,
    ledgeStartAngle,
    ledgeEndAngle,
    breachAngle,
  };
}
