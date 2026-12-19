// Colour ramps for the glowing projectiles (fire, venom, arcane, frost, web); the solid ones have none.
import * as THREE from 'three';
import { FIRE, VENOM, ARCANE, FROST } from '../fx';
import type { ProjectileKind } from './types';

export const PROJECTILE_PALETTES: Partial<Record<ProjectileKind, THREE.Color[]>> = {
  fire: FIRE,
  bolt: FIRE,
  web: [new THREE.Color(2.4, 2.4, 2.2)],
  seed: VENOM,
  arcane: ARCANE,
  frost: FROST,
};
