// Where you can fish: two jetties and a flat rock on Mirrormere, a rickety jetty in Gloamfen; buildFishing() builds them.
import * as THREE from 'three';
import { staticCylinder } from '../../core/physics';
import { LAKE, heightAt } from '../../world/layout';
import { interactables } from '../interact';
import type { WaterKind } from './fish-data';
import { dockBatcher, startNextDock } from './dock-kit';
import { buildSpotProps, buildFishSign } from './dock-props';
import { buildJetty } from './jetty';
import { WATER_LEVEL, spots, type Spot } from './state';
import { beginFishing } from './session';

/** Shore distance from the lake centre along angle a: where the ground first rises out of the water. */
function lakeShoreDistance(angle: number) {
  for (let distance = 12; distance <= 30; distance += 0.1)
    if (heightAt(LAKE.x + Math.cos(angle) * distance, LAKE.z + Math.sin(angle) * distance) > WATER_LEVEL + 0.25)
      return distance;
  return LAKE.r;
}

function addFishingSpot(
  water: WaterKind,
  stand: THREE.Vector3,
  castDir: THREE.Vector3,
  reach: number,
  at: THREE.Vector3,
) {
  const spot: Spot = {
    water,
    stand,
    dir: castDir,
    reach,
    interactable: { pos: at, radius: 2.3, label: 'Fish', enabled: true, use: () => beginFishing(spot) },
  };
  spots.push(spot);
  interactables.push(spot.interactable);
}

function buildLakeJetty(deg: number) {
  const angle = (deg * Math.PI) / 180;
  const shoreDist = lakeShoreDistance(angle);
  const outward = { x: Math.cos(angle), z: Math.sin(angle) };
  const x0 = LAKE.x + outward.x * (shoreDist + 0.9),
    z0 = LAKE.z + outward.z * (shoreDist + 0.9);
  const yaw = Math.atan2(-outward.x, -outward.z); // +Z local points into the lake
  const length = 7.2;
  const jetty = buildJetty(x0, z0, yaw, length, false);
  const castDir = new THREE.Vector3(-outward.x, 0, -outward.z);
  const standPos = jetty.toWorld(0, length - 0.9);
  const propsPos = jetty.toWorld(0, 1.2);
  buildSpotProps(propsPos.x, jetty.deckY + 0.03, propsPos.z, yaw, false);
  const signPos = jetty.toWorld(-1.25, -0.4);
  buildFishSign(signPos.x, heightAt(signPos.x, signPos.z), signPos.z, yaw + Math.PI / 2, false);
  addFishingSpot(
    'lake',
    new THREE.Vector3(standPos.x, jetty.deckY, standPos.z),
    castDir,
    9.5,
    new THREE.Vector3(standPos.x, jetty.deckY, standPos.z),
  );
}

/** A flat slab of rock run out into the shallows, two boulders behind it. */
function buildLakeRock(deg: number) {
  const angle = (deg * Math.PI) / 180;
  const shoreDist = lakeShoreDistance(angle);
  const outward = { x: Math.cos(angle), z: Math.sin(angle) };
  const side = { x: -outward.z, z: outward.x };
  const rockX = LAKE.x + outward.x * (shoreDist - 1.0),
    rockZ = LAKE.z + outward.z * (shoreDist - 1.0);
  const top = WATER_LEVEL + 0.42;
  const ROCK_COLORS = [0x8c877e, 0x7d786f, 0x958f84, 0x6f6a62];
  dockBatcher.add(
    new THREE.CylinderGeometry(1.75, 2.05, 1.6, 9).scale(1, 1, 0.82),
    ROCK_COLORS[0],
    { x: rockX, y: top - 0.8, z: rockZ },
    [0.04, angle, 0.03],
  );
  dockBatcher.add(
    new THREE.CylinderGeometry(1.5, 1.7, 0.12, 9).scale(1, 1, 0.8),
    0x9a958a,
    { x: rockX + outward.x * 0.1, y: top + 0.0, z: rockZ + outward.z * 0.1 },
    [0.02, angle + 0.4, -0.02],
  );
  dockBatcher.add(
    new THREE.DodecahedronGeometry(1, 0).scale(1.1, 0.5, 0.9),
    ROCK_COLORS[1],
    { x: rockX - outward.x * 1.3 + side.x * 1.3, y: top - 0.25, z: rockZ - outward.z * 1.3 + side.z * 1.3 },
    [0.3, angle, 0.1],
  );
  dockBatcher.add(
    new THREE.DodecahedronGeometry(1, 0).scale(0.9, 0.75, 0.8),
    ROCK_COLORS[3],
    {
      x: rockX + outward.x * 0.9 - side.x * 1.9,
      y: heightAt(rockX + outward.x * 0.9 - side.x * 1.9, rockZ + outward.z * 0.9 - side.z * 1.9) + 0.3,
      z: rockZ + outward.z * 0.9 - side.z * 1.9,
    },
    [0.2, angle + 1, 0.3],
  );
  dockBatcher.add(
    new THREE.DodecahedronGeometry(0.5, 0).scale(1, 0.6, 1),
    ROCK_COLORS[2],
    { x: rockX - outward.x * 1.9 - side.x * 0.6, y: WATER_LEVEL - 0.05, z: rockZ - outward.z * 1.9 - side.z * 0.6 },
    [0.5, angle, 0.2],
  );
  staticCylinder(rockX, top - 0.5, rockZ, 0.5, 1.55);
  const yaw = Math.atan2(-outward.x, -outward.z);
  const propsPos = { x: rockX + outward.x * 0.55 + side.x * 0.2, z: rockZ + outward.z * 0.55 + side.z * 0.2 };
  buildSpotProps(propsPos.x, top + 0.06, propsPos.z, yaw, false);
  const signX = rockX + outward.x * 2.6 + side.x * 1.6,
    signZ = rockZ + outward.z * 2.6 + side.z * 1.6;
  buildFishSign(signX, heightAt(signX, signZ), signZ, yaw + Math.PI / 2, false);
  const standPos = new THREE.Vector3(rockX - outward.x * 0.7, top + 0.06, rockZ - outward.z * 0.7);
  addFishingSpot('lake', standPos, new THREE.Vector3(-outward.x, 0, -outward.z), 9.5, standPos.clone());
}

function buildFenJetty(x: number, z: number, deg: number) {
  const angle = (deg * Math.PI) / 180;
  const outward = { x: Math.cos(angle), z: Math.sin(angle) };
  const yaw = Math.atan2(outward.x, outward.z);
  const length = 4.6;
  const x0 = x - outward.x * 0.8,
    z0 = z - outward.z * 0.8;
  const jetty = buildJetty(x0, z0, yaw, length, true);
  const propsPos = jetty.toWorld(0, 0.9);
  buildSpotProps(propsPos.x, jetty.deckY + 0.03, propsPos.z, yaw, true);
  const signPos = jetty.toWorld(1.3, -0.5);
  buildFishSign(signPos.x, heightAt(signPos.x, signPos.z), signPos.z, yaw - Math.PI / 2, true);
  const standPos = jetty.toWorld(0, length - 0.9);
  const castDir = new THREE.Vector3(outward.x, 0, outward.z);
  addFishingSpot(
    'marsh',
    new THREE.Vector3(standPos.x, jetty.deckY - 0.12, standPos.z),
    castDir,
    7,
    new THREE.Vector3(standPos.x, jetty.deckY, standPos.z),
  );
}

export function buildFishing() {
  buildLakeJetty(250);
  buildLakeRock(284);
  buildLakeJetty(0);
  dockBatcher.build();
  startNextDock();
  buildFenJetty(198, 117, 45);
  dockBatcher.build();
}
