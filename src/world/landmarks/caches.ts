/** Glinting caches: something worth picking up at a landmark (E to take it), and the coin rewards they give. */
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import { cullable } from '../../core/cull';
import { scene } from '../../core/engine';
import { dropGold, dropPickup } from '../../game/combat';
import { fx, glowSprite } from '../../game/fx';
import { interactables, type Interactable } from '../../game/interact';
import { game } from '../../game/state';
import { landmarkAnimations, random, vec3 } from './kit';

const GLINT_COLOR = new THREE.Color(2.6, 2.2, 1.4);
/**
 * Something worth picking up: a pulsing glint over a prop, E to take it. `onTop` keeps it to players
 * standing at its height (a satchel on the aqueduct shouldn't be reachable from the ground under it).
 */
export function placeCache(
  x: number,
  y: number,
  z: number,
  label: string,
  give: (spot: THREE.Vector3) => void,
  onTop = false,
) {
  const spot = vec3(x, y, z);
  const glint = glowSprite(GLINT_COLOR, 0.6);
  glint.position.set(x, y + 0.55, z);
  scene.add(glint);
  cullable(glint, 80);
  let taken = false;
  const phase = random() * 10;
  const interactable: Interactable = {
    pos: spot,
    radius: 2.1,
    label,
    get enabled() {
      return !taken && (!onTop || Math.abs(game.player.position.y - y) < 2.2);
    },
    set enabled(v: boolean) {
      if (!v) taken = true;
    },
    use() {
      if (taken) return;
      taken = true;
      glint.visible = false;
      sfx.pick();
      fx.burst(spot.clone().setY(y + 0.6), new THREE.Color(5, 3.6, 1), 26, 3, 0.07, 4);
      give(spot);
    },
  };
  interactables.push(interactable);
  landmarkAnimations.push((t) => {
    if (taken) return;
    const pulse = Math.max(0, Math.sin(t * 1.6 + phase));
    glint.material.opacity = 0.2 + pulse * pulse * 0.8;
    glint.scale.setScalar(0.35 + pulse * 0.4);
  });
}
export const giveCoins =
  (n: number, potions = 0, heals = 0) =>
  (at: THREE.Vector3) => {
    dropGold(at, n);
    for (let i = 0; i < potions; i++) dropPickup(at, 'potion');
    for (let i = 0; i < heals; i++) dropPickup(at);
  };
