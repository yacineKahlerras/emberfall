// Freed Emberlings: the reward on release, then the little spirit that bobs up, circles and winks out.
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { sfx } from '../../core/audio';
import { fx, glowSprite, damageNumber } from '../fx';
import { addGold, gainXp } from '../progress';
import { ui } from '../ui';
import { SPIRIT_COLOR } from './colors';
import { MILESTONES } from './milestones';
import { countSecretsFound, SECRET_COUNT, type Secret } from './registry';

const spirits: { group: THREE.Group; age: number; from: THREE.Vector3 }[] = [];

export function releaseSpirit(secret: Secret) {
  const group = new THREE.Group();
  const core = glowSprite(SPIRIT_COLOR, 0.9);
  const heart = glowSprite(new THREE.Color(4, 3.4, 2.2), 0.3);
  group.add(core, heart);
  const from = secret.pos.clone().add(new THREE.Vector3(0, secret.kind === 'stone' ? 0.3 : 0.9, 0));
  group.position.copy(from);
  scene.add(group);
  spirits.push({ group, age: 0, from });
  fx.burst(from, SPIRIT_COLOR, 18, 3, 0.1, -1);
  sfx.chime();
  const foundCount = countSecretsFound();
  damageNumber(from.clone().add(new THREE.Vector3(0, 1.4, 0)), 'Emberling!', 'heal');
  addGold(15);
  gainXp(25);
  const milestone = MILESTONES[foundCount];
  if (milestone) {
    milestone[1]();
    ui.banner(`${foundCount} Emberlings found`, milestone[0]);
  } else ui.toast(`An Emberling! ${foundCount} of ${SECRET_COUNT} found`);
}

export function updateSpirits(dt: number) {
  // freed spirits bob up, circle once, and wink out in a puff of embers
  for (let i = spirits.length - 1; i >= 0; i--) {
    const spirit = spirits[i];
    spirit.age += dt;
    const orbitAngle = spirit.age * 5;
    const rise = Math.min(1, spirit.age / 1.6);
    spirit.group.position.set(
      spirit.from.x + Math.cos(orbitAngle) * 0.5 * rise,
      spirit.from.y + rise * 2.2 + Math.sin(spirit.age * 9) * 0.08,
      spirit.from.z + Math.sin(orbitAngle) * 0.5 * rise,
    );
    spirit.group.scale.setScalar(1 + Math.sin(spirit.age * 14) * 0.08);
    if (Math.random() < dt * 20) fx.ember(spirit.group.position.clone());
    if (spirit.age > 2.1) {
      fx.burst(spirit.group.position, SPIRIT_COLOR, 26, 4, 0.12, -1);
      scene.remove(spirit.group);
      spirits.splice(i, 1);
    }
  }
}
