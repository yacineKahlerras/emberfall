// Scatters the Emberling hiding spots over the valley and builds each one (a mossy stone or an unfinished cairn).
import * as THREE from 'three';
import { scene } from '../../core/engine';
import { staticCylinder } from '../../core/physics';
import { cullable } from '../../core/cull';
import { heightAt } from '../../world/layout';
import { reserve } from '../../world/nature';
import { interactables, type Interactable } from '../interact';
import { glowSprite } from '../fx';
import { shards } from '../shards';
import { mulberry32 } from './seeded-random';
import { isGoodSecretSpot } from './placement';
import { buildMossyRockGeometry, mossyRockMaterial, buildSlab } from './models';
import { GLINT_COLOR } from './colors';
import { secrets, SECRET_COUNT, type Secret, type SecretKind } from './registry';
import { revealSecret } from './reveal';

/** Call before buildNature(), so trees and rocks keep clear of the spots. */
export function buildSecrets() {
  const random = mulberry32(20261218);
  const taken: { x: number; z: number }[] = [];
  const isNearTaken = (x: number, z: number, distance: number) =>
    taken.some((spot) => Math.hypot(spot.x - x, spot.z - z) < distance);
  for (let tries = 0; tries < 6000 && taken.length < SECRET_COUNT; tries++) {
    const x = (random() * 2 - 1) * 320,
      z = (random() * 2 - 1) * 320;
    if (!isGoodSecretSpot(x, z) || isNearTaken(x, z, 38)) continue;
    if (shards.some((shard) => Math.hypot(shard.pos.x - x, shard.pos.z - z) < 20)) continue;
    taken.push({ x, z });
    reserve(x, z, 2.5);
    buildSecret(taken.length - 1, random() < 0.62 ? 'stone' : 'cairn', x, z, random);
  }
}

function buildSecret(i: number, kind: SecretKind, x: number, z: number, random: () => number) {
  const y = heightAt(x, z);
  const root = new THREE.Group();
  root.position.set(x, y, z);
  root.rotation.y = random() * Math.PI * 2;
  const movingPart = kind === 'stone' ? addMossyStone(root, i) : addCairn(root, i, x, y, z, random);
  const glint = glowSprite(GLINT_COLOR, 0.5);
  glint.position.set(kind === 'stone' ? 0.1 : 1.1, kind === 'stone' ? 1.0 : 0.55, 0.2);
  glint.material.opacity = 0;
  root.add(glint);
  scene.add(root);
  cullable(root, 70);
  const pos = new THREE.Vector3(x, y, z);
  const secret: Secret = {
    kind,
    pos,
    root,
    movingPart,
    glint,
    found: false,
    liftTime: -1,
    glintPhase: random() * 10,
    interactable: null as unknown as Interactable,
  };
  secret.interactable = {
    pos,
    radius: 2.3,
    label: kind === 'stone' ? 'Lift the mossy stone' : 'Finish the cairn',
    enabled: true,
    use: () => revealSecret(secret, i),
  };
  interactables.push(secret.interactable);
  secrets.push(secret);
}

/** A mossy stone on a pivot; returns the pivot, which tips the stone over when lifted. */
function addMossyStone(root: THREE.Group, i: number) {
  // big enough to stand proud of the tall grass, round and mossy so it reads as "not a normal rock"
  const rock = new THREE.Mesh(buildMossyRockGeometry(0.78, 97 + i * 13), mossyRockMaterial);
  rock.castShadow = rock.receiveShadow = true;
  rock.position.y = 0.42;
  // pivot on one edge so lifting it tips it over
  const pivot = new THREE.Group();
  pivot.position.set(0.85, 0, 0);
  rock.position.x = -0.85;
  pivot.add(rock);
  root.add(pivot);
  return pivot;
}

/** A stack of four slabs with its capstone fallen in the grass beside it; returns the capstone. */
function addCairn(root: THREE.Group, i: number, x: number, y: number, z: number, random: () => number) {
  let stackHeight = 0;
  for (let level = 0; level < 4; level++) {
    const radius = 0.68 - level * 0.11,
      thickness = 0.34 - level * 0.04;
    const slab = buildSlab(radius, thickness, 311 + i * 7 + level);
    slab.position.y = stackHeight + thickness / 2;
    slab.rotation.y = random() * 3;
    stackHeight += thickness;
    root.add(slab);
  }
  // the fallen capstone lies in the grass beside the stack
  const capstone = buildSlab(0.3, 0.22, 977 + i);
  capstone.position.set(1.1, 0.3, 0.25);
  capstone.rotation.z = 0.5;
  capstone.userData.top = stackHeight;
  root.add(capstone);
  staticCylinder(x, y + 0.6, z, 0.6, 0.6);
  return capstone;
}
