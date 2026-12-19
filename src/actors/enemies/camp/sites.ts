// Finding the campfire a bandit belongs to, or laying out a new camp (seats, logs, a fire).
import { scene } from '../../../core/engine';
import { range, rng } from '../../../core/math';
import { game } from '../../../game/state';
import { BANDITS, heightAt } from '../../../world/layout';
import { fireSpots, flame } from '../../../world/structures';
import type { Enemy } from '../enemy';
import type { Camp } from './types';
import * as THREE from 'three';

export const allCamps: Camp[] = [];

const campLogMaterial = new THREE.MeshStandardMaterial({ color: 0x6b4a32, roughness: 0.95, flatShading: true });
const campStoneMaterial = new THREE.MeshStandardMaterial({ color: 0x77706a, roughness: 0.9, flatShading: true });

/** Find (or, for a fireless band, lay) the campfire an idle bandit belongs to. */
export function findCampFor(e: Enemy): Camp | null {
  const h = e.home;
  for (const c of allCamps) if (Math.hypot(c.fire.x - h.x, c.fire.z - h.z) < 20) return c;
  let best: THREE.Vector3 | null = null,
    bd = 20;
  for (const f of fireSpots) {
    if (f.y - heightAt(f.x, f.z) > 1.0) continue; // torches and lamps, not campfires
    const d = Math.hypot(f.x - h.x, f.z - h.z);
    if (d < bd) {
      bd = d;
      best = f;
    }
  }
  if (best) return makeCamp(best.clone().setY(heightAt(best.x, best.z)), false);
  // a band camped by the road with no fire: they've built one in their midst
  const band = game.enemies.filter((o) => o.isCampable && o.home.distanceTo(h) < 12);
  if (band.length < 2) return null;
  const c = new THREE.Vector3();
  for (const o of band) c.add(o.home);
  c.divideScalar(band.length);
  c.y = heightAt(c.x, c.z);
  return makeCamp(c, true);
}

export function makeCamp(fire: THREE.Vector3, build: boolean): Camp {
  const camp: Camp = { fire, seats: [], members: [], chatterTimer: range(4, 10), patrolPhaseSeed: rng() * 100 };
  const seat = (x: number, z: number, top: number) =>
    camp.seats.push({ x, z, yaw: Math.atan2(fire.x - x, fire.z - z), y: top, taken: null });
  if (Math.hypot(fire.x - BANDITS.x, fire.z - BANDITS.z) < 3) {
    // Redcap Hollow: four seat logs at 3.3 m round the fire (as laid out in frontier/bandits.ts)
    const G = Math.atan2(150 - BANDITS.z, -142 - BANDITS.x);
    for (let i = 0; i < 4; i++) {
      const a = G + Math.PI / 4 + (i * Math.PI) / 2;
      const cx = fire.x + Math.cos(a) * 3.3,
        cz = fire.z + Math.sin(a) * 3.3;
      for (const s of [-0.5, 0.5]) {
        const x = cx - Math.sin(a) * s,
          z = cz + Math.cos(a) * s;
        seat(x, z, heightAt(x, z) + 0.44);
      }
    }
  } else {
    // our own logs (no colliders: purely somewhere to sit)
    const a0 = rng() * Math.PI * 2;
    for (let i = 0; i < 3; i++) {
      const a = a0 + (i / 3) * Math.PI * 2;
      const cx = fire.x + Math.cos(a) * 2.3,
        cz = fire.z + Math.sin(a) * 2.3;
      const log = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.22, 1.5, 7).rotateZ(Math.PI / 2), campLogMaterial);
      log.position.set(cx, heightAt(cx, cz) + 0.18, cz);
      log.rotation.y = -a + Math.PI / 2 + Math.PI / 2;
      log.castShadow = log.receiveShadow = true;
      scene.add(log);
      for (const s of [-0.38, 0.38]) {
        const x = cx - Math.sin(a) * s,
          z = cz + Math.cos(a) * s;
        seat(x, z, heightAt(x, z) + 0.38);
      }
    }
    if (build) {
      for (let i = 0; i < 8; i++) {
        const a = (i / 8) * Math.PI * 2;
        const st = new THREE.Mesh(new THREE.DodecahedronGeometry(0.16, 0), campStoneMaterial);
        st.position.set(fire.x + Math.cos(a) * 0.55, fire.y + 0.08, fire.z + Math.sin(a) * 0.55);
        scene.add(st);
      }
      for (let i = 0; i < 3; i++) {
        const l = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.9, 6).rotateZ(Math.PI / 2), campLogMaterial);
        l.position.set(fire.x, fire.y + 0.12, fire.z);
        l.rotation.y = (i * Math.PI) / 3;
        scene.add(l);
      }
      flame(fire.x, fire.y + 0.1, fire.z, false, 1.1);
    }
  }
  allCamps.push(camp);
  return camp;
}
