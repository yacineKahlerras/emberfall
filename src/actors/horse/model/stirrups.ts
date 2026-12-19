// The stirrups, which hang free or sit under the rider's feet.
import * as THREE from 'three';
import { addPart } from '../../add-part';
import type { Horse } from '../horse';
import { horsePaints } from '../paints';
import { Strap } from '../strap';
import { BoneGroupTag } from '../types';

export function buildStirrups(horse: Horse, body: THREE.Group, groupTags: Map<THREE.Object3D, BoneGroupTag>) {
  // stirrups (they move on their own; baked like the rest, in their own group)
  for (const side of [1, -1]) {
    const group = new THREE.Group();
    addPart(
      group,
      new THREE.TorusGeometry(0.055, 0.009, 5, 14, Math.PI * 1.25).rotateZ(-Math.PI * 0.125),
      horsePaints.steel,
      0,
      -0.055,
      0,
    );
    addPart(group, new THREE.BoxGeometry(0.11, 0.012, 0.05), horsePaints.steel, 0, -0.058, 0);
    body.add(group);
    groupTags.set(group, { kind: 'body' });
    horse.stirrups.push({
      group: group,
      anchor: new THREE.Vector3(side * 0.33, 0.24, 0.0),
      restPosition: new THREE.Vector3(side * 0.37, -0.27, 0.02),
      strap: new Strap(2, 0.013),
    });
  }
}
