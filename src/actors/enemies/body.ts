// Building each kind of enemy's model: skeletons, bandits, bosses, beasts and slimes.
import * as THREE from 'three';
import { pick, range, rng } from '../../core/math';
import { SpiderModel, WolfModel } from '../beasts';
import { Humanoid, type Look } from '../humanoid';
import type { Enemy } from './enemy';
import type { Kind } from './types';

const BANDIT_SKIN_COLORS = [0xe0ac8a, 0xc58c6a, 0xf0c8a8, 0x9a6a4a, 0x6e4a32];
const BANDIT_CLOTH_COLORS = [0x7a2a22, 0x5a3a2a, 0x4a4a3a, 0x8a3a2a, 0x3a3a44];

const SLIME_COLORS = [0x5fd35f, 0x4fb8e8, 0xb76fe0];

/** Give the enemy its humanoid, beast or slime model, dressed for its kind. */
export function buildEnemyModel(enemy: Enemy, kind: Kind) {
  // the risen dead share one look: bone, rags, a rusty blade, and sometimes a helmet or armour
  const skeletonLook = (extra: Partial<Look>): Look => ({
    skin: 0xe6dcc4,
    shirt: 0x5a2626,
    pants: 0x4a4038,
    boots: 0x3a3028,
    eyes: 0xff3a1a,
    sword: 'rusty',
    bony: true,
    helmet: rng() < 0.5 ? 0x6a6a70 : undefined,
    armor: rng() < 0.4 ? 0x5e5a55 : undefined,
    ...extra,
  });
  switch (kind) {
    case 'slime':
      buildSlime(enemy);
      break;
    case 'skeleton':
      enemy.humanoid = new Humanoid(skeletonLook({}));
      break;
    case 'shieldSkel':
      enemy.humanoid = new Humanoid(
        skeletonLook({ helmet: 0x5a5a60, armor: 0x5e5a55, shield: 0x6a4a2e, shieldRim: 0x4a4440 }),
      );
      break;
    case 'archer':
      enemy.humanoid = new Humanoid(skeletonLook({ sword: 'bow', helmet: undefined, hood: 0x3a2a30, eyes: 0x6affb0 }));
      break;
    case 'mage':
      enemy.humanoid = new Humanoid(
        skeletonLook({
          sword: 'staff',
          helmet: undefined,
          armor: undefined,
          hood: 0x4a1a1a,
          dress: 0x5a1a1a,
          dressLength: 0.95,
          eyes: 0xff7a1a,
          belt: 0xd4af37,
        }),
      );
      break;
    case 'golem':
      enemy.humanoid = new Humanoid(
        {
          skin: 0x8a847a,
          shirt: 0x77726a,
          pants: 0x65615b,
          boots: 0x5a5650,
          eyes: 0xff8a1a,
          sword: 'none',
          bulky: true,
        },
        2.3,
      );
      break;
    case 'treant':
      enemy.humanoid = new Humanoid(
        {
          skin: 0x5a4232,
          shirt: 0x6b5038,
          pants: 0x3a2a1e,
          boots: 0x3a2a1e,
          eyes: 0xb8ff6a,
          sword: 'none',
          bulky: true,
          treant: true,
        },
        2.9,
      );
      break;
    case 'wolf':
      enemy.beast = new WolfModel(range(0.95, 1.1), rng() < 0.3 ? 0x4a4644 : 0x77706a);
      break;
    case 'spider':
      enemy.beast = new SpiderModel(range(1.0, 1.25));
      break;
    case 'spiderling':
      enemy.beast = new SpiderModel(0.5, 0x3a2a2a, new THREE.Color(1.6, 4, 0.6));
      break;
    case 'brood':
      enemy.beast = new SpiderModel(3.4, 0x2a1a2e, new THREE.Color(1.8, 4.5, 0.6), true);
      break;
    case 'bandit':
    case 'banditArcher': {
      const cloth = pick(BANDIT_CLOTH_COLORS);
      enemy.humanoid = new Humanoid({
        skin: pick(BANDIT_SKIN_COLORS),
        shirt: cloth,
        pants: 0x3a3027,
        boots: 0x2a1f18,
        hair: pick([0x2a1a10, 0x6a4a2a, 0x1a1a1a, 0x8a4a20]),
        hood: rng() < 0.6 ? 0x8a1a16 : undefined,
        beard: rng() < 0.5 ? 0x3a2a1a : undefined,
        belt: 0x4a3020,
        armor: kind === 'bandit' && rng() < 0.4 ? 0x6a5040 : undefined,
        sword: kind === 'bandit' ? 'iron' : 'bow',
        eyeColor: 0x2a1a10,
        hairStyle: pick(['short', 'spiky', 'bald'] as const),
      });
      break;
    }
    case 'chief':
      enemy.humanoid = new Humanoid(
        {
          skin: 0xd09a78,
          shirt: 0x6a1a14,
          pants: 0x3a2a20,
          boots: 0x2a1a12,
          beard: 0xb0401a,
          hair: 0xb0401a,
          hood: 0xa01a12,
          armor: 0x5a4a3a,
          belt: 0xd4af37,
          cape: 0x8a1a12,
          sword: 'iron',
          shield: 0x7a1a12,
          shieldRim: 0x5a4a3a,
          eyeColor: 0x2a1a10,
        },
        1.28,
      );
      break;
    case 'ghoul':
      enemy.humanoid = new Humanoid(
        {
          skin: 0x6f9a52,
          shirt: 0x3e3a30,
          pants: 0x34302a,
          boots: 0x2a2620,
          eyes: 0xc8ff4a,
          sword: 'none',
          bony: true,
          hairStyle: 'long',
          hair: 0x2a2a24,
        },
        1.02,
      );
      break;
    case 'wraith':
      enemy.humanoid = new Humanoid({
        skin: 0x9ad0e0,
        shirt: 0x2a4a5a,
        pants: 0x2a4a5a,
        boots: 0x2a4a5a,
        hood: 0x1a3444,
        dress: 0x2a4a5a,
        dressLength: 1.0,
        eyes: 0x8af0ff,
        sword: 'none',
        bony: true,
      });
      enemy.humanoid.ghostly(0x2a8aa0, 0.55);
      break;
    case 'lich':
      enemy.humanoid = new Humanoid(
        {
          skin: 0xd8d0bc,
          shirt: 0x2a1a3a,
          pants: 0x2a1a3a,
          boots: 0x1a1020,
          dress: 0x2a1a3a,
          dressLength: 1.0,
          hood: 0x1a1024,
          cape: 0x3a1a4a,
          eyes: 0x8af0ff,
          belt: 0xd4af37,
          sword: 'staff',
          bony: true,
          armor: 0x8a8070,
        },
        1.45,
      );
      break;
  }
}

/** A slime's parts that animate: the jelly body, its glowing core, and its colour. */
export interface SlimeParts {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  core: THREE.Mesh;
  color: THREE.Color;
}

/** A glossy jelly ball with a glowing core and two beady eyes. */
export function buildSlime(enemy: Enemy) {
  const color = new THREE.Color(SLIME_COLORS[Math.floor(rng() * SLIME_COLORS.length)]);
  const material = new THREE.MeshStandardMaterial({
    color,
    roughness: 0.15,
    metalness: 0.0,
    transparent: true,
    opacity: 0.85,
    emissive: color,
    emissiveIntensity: 0.25,
  });
  const mesh = new THREE.Mesh(new THREE.SphereGeometry(0.62, 20, 14), material);
  mesh.scale.set(1, 0.8, 1);
  mesh.castShadow = true;
  const core = new THREE.Mesh(
    new THREE.IcosahedronGeometry(0.2, 0),
    new THREE.MeshBasicMaterial({ color: color.clone().multiplyScalar(3), toneMapped: false }),
  );
  mesh.add(core);
  const eyeMaterial = new THREE.MeshBasicMaterial({ color: 0x111111 });
  const shineMaterial = new THREE.MeshBasicMaterial({ color: 0xffffff });
  for (const side of [-1, 1]) {
    const eye = new THREE.Mesh(new THREE.SphereGeometry(0.075, 10, 8), eyeMaterial);
    eye.scale.set(0.8, 1.2, 0.5);
    eye.position.set(side * 0.18, 0.12, 0.55);
    const glint = new THREE.Mesh(new THREE.SphereGeometry(0.022, 6, 4), shineMaterial);
    glint.position.set(0.02, 0.03, 0.06);
    eye.add(glint);
    mesh.add(eye);
  }
  const holder = new THREE.Group();
  holder.add(mesh);
  mesh.position.y = 0.5;
  enemy.root.add(holder);
  enemy.slimeParts = { mesh, material, core, color };
}
