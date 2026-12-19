// Builds the Old Watch piece by piece, in a fixed order (the seeded random numbers depend on it).
import * as THREE from 'three';
import { reserve } from '../../nature';
import { frontierSpots } from '../spots';
import { groundHeight } from '../props';
import { measureRuinsSite, type RuinsSite } from './site';
import { buildTowerWall, raiseStandard } from './tower-wall';
import { buildDoorway, buildThresholdStep } from './doorway';
import { buildFloorAndStair, buildLedge, buildJoistsAndBeam, lightHearth } from './interior';
import { spillBreachRubble } from './breach-rubble';
import { buildCurtainWalls } from './curtain-walls';
import { buildOldGate } from './old-gate';
import { placeGhostBraziers, scatterBones, dropShieldAndSword, placeGhostLight } from './garrison-remains';

export function buildRuins() {
  const site = measureRuinsSite();
  const { towerX, towerZ, outerRadius } = site;
  // --- the tower wall: segments with a jagged, broken top ---
  const crown = buildTowerWall(site);
  // doorway: jambs, a broken arch, threshold
  buildDoorway(site);
  buildFloorAndStair(site);
  buildLedge(site);
  buildJoistsAndBeam(site);
  lightHearth(site);
  // tattered standard still flying from the highest stretch
  raiseStandard(site, crown);
  reserve(towerX, towerZ, outerRadius + 1.5);

  // --- rubble spilling out of the breach ---
  spillBreachRubble(site);

  // --- curtain-wall fragments running out from the tower ---
  buildCurtainWalls(site);
  // an old gate on the road in: two pillars, the lintel fallen beside them
  buildOldGate(site);
  // a worn step up to the threshold
  buildThresholdStep(site);

  // --- braziers with ghostly green fire flanking the doorway ---
  placeGhostBraziers(site);
  scatterBones(site);
  dropShieldAndSword(site);
  // a dim ghost-light hovering in the doorway
  placeGhostLight(site);

  // --- spots for the undead garrison ---
  recordGarrisonSpots(site);
}

function recordGarrisonSpots(site: RuinsSite) {
  const { towerX, towerZ, outerRadius, floorY, doorAngle, ringPoint } = site;
  const spot = (angle: number, radius: number) => {
    const [x, z] = ringPoint(angle, radius);
    return new THREE.Vector3(x, groundHeight(x, z), z);
  };
  frontierSpots.ruinsPosts.push(
    spot(doorAngle, outerRadius + 5.5),
    spot(doorAngle + 1.1, outerRadius + 6),
    spot(doorAngle - 1.0, outerRadius + 5),
    spot(doorAngle + 2.6, outerRadius + 5),
    new THREE.Vector3(towerX, floorY, towerZ),
  );
}
