// Rubble and fallen blocks spilling out of the breach in the tower wall.
import * as THREE from 'three';
import { stoneBatch } from '../../../core/batch';
import { range, rng } from '../../../core/math';
import { reserve } from '../../nature';
import { groundHeight, rubble } from '../props';
import { ST, st } from './palette';
import type { RuinsSite } from './site';

export function spillBreachRubble(site: RuinsSite) {
  const { Ro, ring, breach } = site;
  const [cx, cz] = ring(breach, Ro + 3.2);
  rubble(stoneBatch, cx, cz, 3.6, 34, ST);
  for (let i = 0; i < 7; i++) {
    const [px, pz] = ring(breach + range(-0.5, 0.5), Ro + range(1.2, 6.5));
    const s = range(0.6, 1.1);
    stoneBatch.add(
      new THREE.BoxGeometry(1.15 * s, 0.58 * s, 0.9 * s),
      st(),
      { x: px, y: groundHeight(px, pz) + 0.2 * s, z: pz },
      [range(-0.4, 0.4), rng() * 6, range(-0.4, 0.4)],
    );
  }
  reserve(cx, cz, 4);
  const [p2x, p2z] = ring(breach - 2.0, Ro + 2.2);
  rubble(stoneBatch, p2x, p2z, 2.2, 16, ST);
}
