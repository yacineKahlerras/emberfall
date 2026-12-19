// The mane: layered locks of hair along the crest of the neck.
import * as THREE from 'three';
import { addPart } from '../../add-part';
import type { Horse } from '../horse';
import { horsePaints } from '../paints';
import { HAIR_DARK, HAIR_TIP } from '../palette';
import { hairLock } from '../shapes';
import { BoneGroupTag } from '../types';

export function buildMane(
  horse: Horse,
  neck: THREE.Group,
  crest: THREE.Vector3[],
  groupTags: Map<THREE.Object3D, BoneGroupTag>,
) {
  // --- mane: layered locks falling to the off (right) side, a short brush along the crest ---
  neck.add(horse.mane);
  groupTags.set(horse.mane, { kind: 'mane' });
  const crestCurve = new THREE.CatmullRomCurve3(crest);
  for (let i = 0; i < 20; i++) {
    const along = 0.03 + (i / 19) * 0.94,
      point = crestCurve.getPoint(along),
      tangent = crestCurve.getTangent(along);
    const length = (0.17 + Math.sin(along * Math.PI) * 0.1) * (0.9 + ((i * 37) % 7) / 30);
    // drape: off to the right side and down the neck (inward from the crest), the tips curling clear of the coat
    const inward = new THREE.Vector3(0, -tangent.z, tangent.y);
    const down = new THREE.Vector3(-0.8, 0, 0).addScaledVector(inward, 0.42).normalize();
    const curl = new THREE.Vector3(-0.06, -0.02, ((i % 3) - 1) * 0.015);
    addPart(
      horse.mane,
      hairLock(
        point.clone().add(new THREE.Vector3(-0.01, 0.006, 0)),
        down,
        tangent,
        length,
        0.09,
        curl,
        0,
        1,
        i * 1.7,
        HAIR_DARK,
        HAIR_TIP,
        4,
      ),
      horsePaints.hair,
    );
    // a short brush standing along the crest, so it reads from the near side too
    if (i % 2 === 0)
      addPart(
        horse.mane,
        hairLock(
          point.clone().add(new THREE.Vector3(0.008, 0.0, 0)),
          new THREE.Vector3(0.35, 0, 0).addScaledVector(inward, -1).normalize(),
          tangent,
          0.06,
          0.07,
          new THREE.Vector3(0.015, 0, 0),
          0,
          0.4,
          i * 2.3,
          HAIR_DARK,
          HAIR_TIP,
          2,
        ),
        horsePaints.hair,
      );
  }
}
