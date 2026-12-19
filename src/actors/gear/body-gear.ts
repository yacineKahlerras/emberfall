// Body gear: builds every worn piece as parts on bones, then skins them to the knight's skeleton and merges them into its meshes.
import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { swapGeometry } from '../humanoid';
import { PartList, emptyGeometry } from '../forge';
import type { KnightGear } from './knight-gear';
import type { GearState, GearBoneName, GearMaterialKind } from './types';
import { addCollarAndBaldric, addArmAndHipPlates, addGildedTrim, addPauldrons } from './body-armor';
import { addCharmAndMantle, addLanterns, addCrestAndCirclet } from './body-trinkets';

// ------------------------------------------------------------------ body
/** Rebuild all body gear for the state and merge it into the knight's metal and cloth meshes (plus gem and glow meshes). */
export function buildBodyGear(gear: KnightGear, state: GearState) {
  if (!gear.baseMeshes || !gear.baseGeometries || !gear.gearSkinnedMeshes) return;
  const lists = new Map<GearBoneName, PartList<GearMaterialKind>>();
  const partsOnBone = (b: GearBoneName) => {
    let parts = lists.get(b);
    if (!parts) lists.set(b, (parts = new PartList<GearMaterialKind>()));
    return parts;
  };
  const torsoParts = partsOnBone('torso'),
    hipParts = partsOnBone('hips');
  const isGilded = state.armorTier >= 3;

  addCollarAndBaldric(state, torsoParts);
  addArmAndHipPlates(state, partsOnBone, hipParts, isGilded);
  addGildedTrim(state, torsoParts, isGilded);
  addPauldrons(state, torsoParts);
  addCharmAndMantle(state, torsoParts);
  addLanterns(state, torsoParts);
  addCrestAndCirclet(state, partsOnBone);

  // skin every list to its bone and merge
  const geometriesByKind: Record<GearMaterialKind, THREE.BufferGeometry[]> = {
    metal: [],
    matte: [],
    gem: [],
    glow: [],
  };
  for (const [name, boneParts] of lists) {
    const bindInfo = gear.boneBindWorld.get(name);
    if (!bindInfo) continue;
    for (const kind of ['metal', 'matte', 'gem', 'glow'] as GearMaterialKind[]) {
      const geometry = boneParts.take(kind);
      const vertexCount = geometry.attributes.position.count;
      if (!vertexCount) {
        geometry.dispose();
        continue;
      }
      geometry.applyMatrix4(bindInfo.bindMatrix);
      const skinIndices = new Uint16Array(vertexCount * 4),
        skinWeights = new Float32Array(vertexCount * 4);
      for (let i = 0; i < vertexCount; i++) {
        skinIndices[i * 4] = bindInfo.index;
        skinWeights[i * 4] = 1;
      }
      geometry.setAttribute('skinIndex', new THREE.Uint16BufferAttribute(skinIndices, 4));
      geometry.setAttribute('skinWeight', new THREE.Float32BufferAttribute(skinWeights, 4));
      geometriesByKind[kind].push(geometry);
    }
  }
  const mergeWithBase = (base: THREE.BufferGeometry | null, list: THREE.BufferGeometry[]) => {
    if (!list.length) return base ?? emptyGeometry();
    const geometry = mergeGeometries(base ? [base, ...list] : list)!;
    for (const parts of list) parts.dispose();
    return geometry;
  };
  swapGeometry(gear.baseMeshes.metal, mergeWithBase(gear.baseGeometries.metal, geometriesByKind.metal));
  swapGeometry(gear.baseMeshes.matte, mergeWithBase(gear.baseGeometries.matte, geometriesByKind.matte));
  swapGeometry(gear.gearSkinnedMeshes.gem, mergeWithBase(null, geometriesByKind.gem));
  swapGeometry(gear.gearSkinnedMeshes.glow, mergeWithBase(null, geometriesByKind.glow));
}
