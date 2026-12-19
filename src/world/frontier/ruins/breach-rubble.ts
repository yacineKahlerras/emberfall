// Rubble and fallen blocks spilling out of the breach in the tower wall.
import * as THREE from 'three';
import { stoneBatch } from '../../../core/batch';
import { range, rng } from '../../../core/math';
import { reserve } from '../../nature';
import { groundHeight, rubble } from '../props';
import { STONE_COLORS, pickStoneColor } from './palette';
import type { RuinsSite } from './site';

export function spillBreachRubble(site: RuinsSite) {
  const { outerRadius, ringPoint, breachAngle } = site;
  const [pileX, pileZ] = ringPoint(breachAngle, outerRadius + 3.2);
  rubble(stoneBatch, pileX, pileZ, 3.6, 34, STONE_COLORS);
  for (let i = 0; i < 7; i++) {
    const [px, pz] = ringPoint(breachAngle + range(-0.5, 0.5), outerRadius + range(1.2, 6.5));
    const scale = range(0.6, 1.1);
    stoneBatch.add(
      new THREE.BoxGeometry(1.15 * scale, 0.58 * scale, 0.9 * scale),
      pickStoneColor(),
      { x: px, y: groundHeight(px, pz) + 0.2 * scale, z: pz },
      [range(-0.4, 0.4), rng() * 6, range(-0.4, 0.4)],
    );
  }
  reserve(pileX, pileZ, 4);
  const [secondPileX, secondPileZ] = ringPoint(breachAngle - 2.0, outerRadius + 2.2);
  rubble(stoneBatch, secondPileX, secondPileZ, 2.2, 16, STONE_COLORS);
}
