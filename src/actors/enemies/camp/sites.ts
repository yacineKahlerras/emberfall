// Finding the campfire a bandit belongs to, or laying out a new camp (seats, logs, a fire).
import * as THREE from 'three';
import { scene } from '../../../core/engine';
import { range, rng } from '../../../core/math';
import { game } from '../../../game/state';
import { BANDITS, heightAt } from '../../../world/layout';
import { fireSpots, addFlame } from '../../../world/structures';
import type { Enemy } from '../enemy';
import type { Camp } from './types';

export const allCamps: Camp[] = [];

const campLogMaterial = new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.95, flatShading: true });
const campStoneMaterial = new THREE.MeshStandardMaterial({ color: 0x77706a, roughness: 0.9, flatShading: true });

/** Find (or, for a fireless band, lay) the campfire an idle bandit belongs to. */
export function findCampFor(enemy: Enemy): Camp | null {
  const home = enemy.home;
  for (const camp of allCamps) if (Math.hypot(camp.fire.x - home.x, camp.fire.z - home.z) < 20) return camp;
  let nearestFire: THREE.Vector3 | null = null,
    nearestDistance = 20;
  for (const fire of fireSpots) {
    if (fire.y - heightAt(fire.x, fire.z) > 1.0) continue; // torches and lamps, not campfires
    const distance = Math.hypot(fire.x - home.x, fire.z - home.z);
    if (distance < nearestDistance) {
      nearestDistance = distance;
      nearestFire = fire;
    }
  }
  if (nearestFire) return makeCamp(nearestFire.clone().setY(heightAt(nearestFire.x, nearestFire.z)), false);
  // a band camped by the road with no fire: they've built one in their midst
  const band = game.enemies.filter((other) => other.isCampable && other.home.distanceTo(home) < 12);
  if (band.length < 2) return null;
  const center = new THREE.Vector3();
  for (const member of band) center.add(member.home);
  center.divideScalar(band.length);
  center.y = heightAt(center.x, center.z);
  return makeCamp(center, true);
}

export function makeCamp(fire: THREE.Vector3, shouldBuildFire: boolean): Camp {
  const camp: Camp = { fire, seats: [], members: [], chatterTimer: range(4, 10), patrolPhaseSeed: rng() * 100 };
  const addSeat = (x: number, z: number, seatHeight: number) =>
    camp.seats.push({ x, z, yaw: Math.atan2(fire.x - x, fire.z - z), seatHeight, occupant: null });
  if (Math.hypot(fire.x - BANDITS.x, fire.z - BANDITS.z) < 3) {
    // Redcap Hollow: four seat logs at 3.3 m round the fire (as laid out in frontier/bandits.ts)
    const gateAngle = Math.atan2(150 - BANDITS.z, -142 - BANDITS.x);
    for (let i = 0; i < 4; i++) {
      const angle = gateAngle + Math.PI / 4 + (i * Math.PI) / 2;
      const logX = fire.x + Math.cos(angle) * 3.3,
        logZ = fire.z + Math.sin(angle) * 3.3;
      for (const alongLog of [-0.5, 0.5]) {
        const x = logX - Math.sin(angle) * alongLog,
          z = logZ + Math.cos(angle) * alongLog;
        addSeat(x, z, heightAt(x, z) + 0.44);
      }
    }
  } else {
    // our own logs (no colliders: purely somewhere to sit)
    const firstAngle = rng() * Math.PI * 2;
    for (let i = 0; i < 3; i++) {
      const angle = firstAngle + (i / 3) * Math.PI * 2;
      const logX = fire.x + Math.cos(angle) * 2.3,
        logZ = fire.z + Math.sin(angle) * 2.3;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.5, 7).rotateZ(Math.PI / 2), campLogMaterial);
      log.position.set(logX, heightAt(logX, logZ) + 0.18, logZ);
      log.rotation.y = -angle + Math.PI / 2 + Math.PI / 2;
      log.castShadow = log.receiveShadow = true;
      scene.add(log);
      for (const alongLog of [-0.38, 0.38]) {
        const x = logX - Math.sin(angle) * alongLog,
          z = logZ + Math.cos(angle) * alongLog;
        addSeat(x, z, heightAt(x, z) + 0.38);
      }
    }
    if (shouldBuildFire) buildCampfire(fire);
  }
  allCamps.push(camp);
  return camp;
}

/** A ring of stones, a few crossed logs and a flame. */
function buildCampfire(fire: THREE.Vector3) {
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const stone = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), campStoneMaterial);
    stone.position.set(fire.x + Math.cos(angle) * 0.55, fire.y + 0.08, fire.z + Math.sin(angle) * 0.55);
    scene.add(stone);
  }
  for (let i = 0; i < 3; i++) {
    const log = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 6).rotateZ(Math.PI / 2), campLogMaterial);
    log.position.set(fire.x, fire.y + 0.12, fire.z);
    log.rotation.y = (i * Math.PI) / 3;
    scene.add(log);
  }
  addFlame(fire.x, fire.y + 0.1, fire.z, false, 1.1);
}
