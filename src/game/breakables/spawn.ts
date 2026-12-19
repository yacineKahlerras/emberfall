// Placing one breakable prop: its record, its instance in the kind's mesh, its collider, and its hit target.
import * as THREE from 'three';
import { game, type HitInfo } from '../state';
import { heightAt } from '../../world/layout';
import { props, propMeshes, ensurePropMeshes, setPropPlaced } from './props';
import { smash } from './smash';
import { placementRandom } from './random';
import { MAX_PROPS_PER_KIND, PROP_SIZE, type Prop, type PropKind } from './types';

/** Place one breakable prop at (x, z). Returns false when the kind is full. */
export function spawnProp(x: number, z: number, kind: PropKind, yaw = placementRandom() * 6.28, scale = 1) {
  ensurePropMeshes();
  const mesh = propMeshes[kind];
  if (mesh.count >= MAX_PROPS_PER_KIND[kind]) return false;
  const y = heightAt(x, z);
  const size = PROP_SIZE[kind];
  const prop: Prop = {
    prop: true,
    kind,
    instanceIndex: mesh.count++,
    x,
    z,
    y,
    yaw,
    scale,
    broken: false,
    brokenTime: 0,
    collider: null,
    position: new THREE.Vector3(x, y, z),
    radius: size.r * scale,
    height: size.h * scale,
    canBeHit: () => !prop.broken,
    onHit: (info: HitInfo) => smash(prop, info),
  };
  props.push(prop);
  game.targets.push(prop);
  setPropPlaced(prop, true);
  return true;
}
