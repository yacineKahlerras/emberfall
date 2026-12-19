import * as THREE from 'three';
import { staticCylinder, cameraIgnoredColliders } from '../../core/physics';
import { fbm, range, rng } from '../../core/math';
import { CASTLE, FOREST_E, FOREST_W, FOREST_S, PINES_W, POIS, distanceToCastle, heightAt } from '../layout';
import { reserve, isFree, canopySpots, treeSpots } from './spots';
import { isOpenGround } from './open-ground';
import { colorize } from '../../core/batch';
import { addInstancedChunks } from './instancing';
import type { NatureMaterials } from './materials';
import {
  pineGeometry,
  oakGeometry,
  birchGeometry,
  fruitTreeGeometry,
  deadTreeGeometry,
  ancientOakGeometry,
} from './tree-geometry';

/** Plants every tree: forest groves with glades and ancient giants, orchards, and lone trees across the fields. */

const TREE_KINDS = ['pine', 'oak0', 'oak1', 'oak2', 'birch', 'apple', 'pear', 'dead', 'ancient'] as const;
type TreeKind = (typeof TREE_KINDS)[number];

export function plantTrees(materials: NatureMaterials) {
  const treesByKind = Object.fromEntries(
    TREE_KINDS.map((kind) => [kind, { matrices: [] as THREE.Matrix4[], tints: [] as THREE.Color[] }]),
  ) as Record<TreeKind, { matrices: THREE.Matrix4[]; tints: THREE.Color[] }>;
  const matrix = new THREE.Matrix4(),
    rotation = new THREE.Quaternion(),
    up = new THREE.Vector3(0, 1, 0);
  const fallenFruit: THREE.Matrix4[] = [];

  // keep boss arenas, camps and shrines open
  for (const poi of POIS) reserve(poi.x, poi.z, poi.r);

  const placeTree = (x: number, z: number, kind: TreeKind, scale: number) => {
    const y = heightAt(x, z);
    rotation.setFromAxisAngle(up, rng() * Math.PI * 2);
    matrix.compose(
      new THREE.Vector3(x, y - 0.1, z),
      rotation,
      new THREE.Vector3(scale, scale * range(0.85, 1.25), scale),
    );
    const brightness = range(0.85, 1.1);
    treesByKind[kind].matrices.push(matrix.clone());
    if (kind !== 'pine' && kind !== 'dead')
      canopySpots.push({ x, z, r: (kind === 'ancient' ? 4.6 : kind === 'birch' ? 1.7 : 2.5) * scale });
    treesByKind[kind].tints.push(
      new THREE.Color(brightness * range(0.92, 1.08), brightness, brightness * range(0.85, 1.0)),
    );
    const trunkRadius =
      (kind === 'birch' ? 0.22 : kind === 'ancient' ? 0.85 : kind === 'apple' || kind === 'pear' ? 0.26 : 0.34) * scale;
    cameraIgnoredColliders.add(staticCylinder(x, y + 1.5, z, 1.5, trunkRadius).handle);
    reserve(x, z, (kind === 'ancient' ? 3 : 1.4) * scale);
    // windfall under fruit trees
    if (kind === 'apple' || kind === 'pear')
      for (let i = 0; i < 4; i++) {
        const angle = rng() * 6.28,
          distance = range(0.6, 2.2) * scale;
        const fruitX = x + Math.cos(angle) * distance,
          fruitZ = z + Math.sin(angle) * distance;
        matrix.compose(
          new THREE.Vector3(fruitX, heightAt(fruitX, fruitZ) + 0.08, fruitZ),
          rotation,
          new THREE.Vector3(1, 1, 1),
        );
        fallenFruit.push(matrix.clone());
      }
  };
  const pickBroadleaf = (): TreeKind =>
    (['oak0', 'oak1', 'oak2', 'birch', 'oak0', 'oak1'] as const)[Math.floor(rng() * 6)];

  plantForests(placeTree, pickBroadleaf);
  plantOrchards(placeTree);
  plantScatteredTrees(placeTree, pickBroadleaf);

  const { leaf, leafDepth, solid } = materials;
  addInstancedChunks(pineGeometry(), leaf, treesByKind.pine.matrices, treesByKind.pine.tints, true, leafDepth);
  addInstancedChunks(oakGeometry(0), leaf, treesByKind.oak0.matrices, treesByKind.oak0.tints, true, leafDepth);
  addInstancedChunks(oakGeometry(1), leaf, treesByKind.oak1.matrices, treesByKind.oak1.tints, true, leafDepth);
  addInstancedChunks(oakGeometry(2), leaf, treesByKind.oak2.matrices, treesByKind.oak2.tints, true, leafDepth);
  addInstancedChunks(birchGeometry(), leaf, treesByKind.birch.matrices, treesByKind.birch.tints, true, leafDepth);
  addInstancedChunks(
    fruitTreeGeometry(1, 0xd2392b),
    leaf,
    treesByKind.apple.matrices,
    treesByKind.apple.tints,
    true,
    leafDepth,
  );
  addInstancedChunks(
    fruitTreeGeometry(2, 0xe8b830),
    leaf,
    treesByKind.pear.matrices,
    treesByKind.pear.tints,
    true,
    leafDepth,
  );
  addInstancedChunks(deadTreeGeometry(3), solid, treesByKind.dead.matrices, treesByKind.dead.tints);
  addInstancedChunks(
    ancientOakGeometry(),
    leaf,
    treesByKind.ancient.matrices,
    treesByKind.ancient.tints,
    true,
    leafDepth,
  );
  addInstancedChunks(colorize(new THREE.SphereGeometry(0.1, 6, 5), 0xc8302a), solid, fallenFruit, undefined, false);
  for (const kind of TREE_KINDS)
    for (const treeMatrix of treesByKind[kind].matrices)
      treeSpots.push(new THREE.Vector3().setFromMatrixPosition(treeMatrix));
}

type PlaceTree = (x: number, z: number, kind: TreeKind, scale: number) => void;

/** Forests grow in groves with open glades between them, not as an even carpet. */
function plantForests(placeTree: PlaceTree, pickBroadleaf: () => TreeKind) {
  for (const [forest, count, pineChance] of [
    [FOREST_W, 330, 0.55],
    [FOREST_E, 230, 0.8],
    [FOREST_S, 150, 0.25],
    [PINES_W, 210, 0.92],
  ] as const) {
    let placed = 0;
    for (let i = 0; i < count * 6 && placed < count; i++) {
      const angle = rng() * Math.PI * 2,
        distance = Math.sqrt(rng()) * forest.r;
      const x = forest.x + Math.cos(angle) * distance,
        z = forest.z + Math.sin(angle) * distance;
      const grove = fbm(x * 0.035 + 7, z * 0.035 - 3, 3);
      if (grove < -0.05) continue; // glade
      if (!isOpenGround(x, z) || !isFree(x, z, grove > 0.25 ? 1.7 : 2.6)) continue;
      const roll = rng();
      const kind: TreeKind = roll < 0.04 ? 'dead' : roll < pineChance ? 'pine' : pickBroadleaf();
      placeTree(x, z, kind, range(0.85, 1.55));
      placed++;
    }
    // a few ancient giants anchor the groves
    for (let i = 0, giants = 0; i < 200 && giants < (forest === FOREST_W ? 6 : forest === PINES_W ? 1 : 3); i++) {
      const angle = rng() * Math.PI * 2,
        distance = Math.sqrt(rng()) * forest.r * 0.85;
      const x = forest.x + Math.cos(angle) * distance,
        z = forest.z + Math.sin(angle) * distance;
      if (!isOpenGround(x, z) || !isFree(x, z, 4.5)) continue;
      placeTree(x, z, 'ancient', range(1.1, 1.4));
      giants++;
    }
  }
}

/** Orchards near the farms, fruit trees along the forest edges. */
function plantOrchards(placeTree: PlaceTree) {
  for (const [orchardX, orchardZ, halfSize, treeCount] of [
    [18, 118, 12, 9],
    [-62, 60, 10, 7],
    [60, 60, 9, 6],
    [-64, 18, 14, 8],
    [70, -40, 12, 6],
  ] as const) {
    for (let i = 0, planted = 0; i < 80 && planted < treeCount; i++) {
      const x = orchardX + range(-halfSize, halfSize),
        z = orchardZ + range(-halfSize, halfSize);
      if (!isOpenGround(x, z) || !isFree(x, z, 2.2)) continue;
      placeTree(x, z, rng() < 0.7 ? 'apple' : 'pear', range(0.9, 1.15));
      planted++;
    }
  }
}

/** Scattered trees across the fields and the town edge (the castle valley stays clear). */
function plantScatteredTrees(placeTree: PlaceTree, pickBroadleaf: () => TreeKind) {
  for (let i = 0; i < 1100; i++) {
    const x = range(-300, 300),
      z = range(-300, 300);
    if (!isOpenGround(x, z) || !isFree(x, z, 3) || distanceToCastle(x, z) < CASTLE.half + 42) continue;
    placeTree(x, z, rng() < 0.3 ? 'pine' : rng() < 0.06 ? 'dead' : pickBroadleaf(), range(0.9, 1.4));
  }
}
