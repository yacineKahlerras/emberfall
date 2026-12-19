// Small placement helpers used to populate the valley: scatter things in a circle, spawn an enemy camp or a
// patrol, and register a boss lair on the map.
import * as THREE from 'three';
import { rng } from '../../core/math';
import { isFree } from '../../world/nature/index';
import { heightAt } from '../../world/layout';
import { spawnEnemy } from '../../actors/enemies/index';
import { lairs } from '../menus/index';

export type EnemyKind = Parameters<typeof spawnEnemy>[0];

/** Place up to `count` things at random free, low-lying spots within `radius` of (centerX, centerZ). */
export function scatter(
  centerX: number,
  centerZ: number,
  radius: number,
  count: number,
  place: (x: number, z: number) => void,
) {
  let placed = 0;
  for (let i = 0; i < count * 30 && placed < count; i++) {
    const angle = rng() * Math.PI * 2,
      distance = Math.sqrt(rng()) * radius;
    const x = centerX + Math.cos(angle) * distance,
      z = centerZ + Math.sin(angle) * distance;
    if (!isFree(x, z, 1.5) || heightAt(x, z) > 8) continue;
    place(x, z);
    placed++;
  }
}

/** Mark a boss's home on the map as a lair (shown until the boss dies). */
export const registerLair = (boss: ReturnType<typeof spawnEnemy>) =>
  lairs.push({ name: boss.def.boss![0], pos: boss.home, alive: () => boss.alive });

// Encounters are small camps (2-4) with quiet stretches between them; the fields near town stay peaceful.
export const spawnCamp = (kind: EnemyKind, centerX: number, centerZ: number, radius: number, count: number) =>
  scatter(centerX, centerZ, radius, count, (x, z) => spawnEnemy(kind, x, z));

/** A squad of `count` enemies walking back and forth along the road through `waypoints`, in a loose column. */
export function spawnPatrol(kind: EnemyKind, waypoints: [number, number][], count: number) {
  const route = [...waypoints, ...waypoints.slice(1, -1).reverse()].map(([x, z]) => new THREE.Vector3(x, 0, z));
  for (let i = 0; i < count; i++) {
    const formationOffset = new THREE.Vector3((i - (count - 1) / 2) * 1.8, 0, -i * 1.2);
    spawnEnemy(kind, route[0].x + formationOffset.x, route[0].z + formationOffset.z, {
      patrol: route.map((point) => point.clone().add(formationOffset)),
    });
  }
}
