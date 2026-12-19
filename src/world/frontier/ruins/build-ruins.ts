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
  const { TX, TZ, Ro } = site;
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
  reserve(TX, TZ, Ro + 1.5);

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
  const { TX, TZ, Ro, floorY, D, ring } = site;
  const spot = (a: number, r: number) => {
    const [x, z] = ring(a, r);
    return new THREE.Vector3(x, groundHeight(x, z), z);
  };
  frontierSpots.ruinsPosts.push(
    spot(D, Ro + 5.5),
    spot(D + 1.1, Ro + 6),
    spot(D - 1.0, Ro + 5),
    spot(D + 2.6, Ro + 5),
    new THREE.Vector3(TX, floorY, TZ),
  );
}
