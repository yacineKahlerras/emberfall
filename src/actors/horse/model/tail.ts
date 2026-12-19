// The tail: a dock of coat, then hanging locks of hair in segments that swing with a lag.
import * as THREE from 'three';
import { addPart } from '../../add-part';
import type { Horse } from '../horse';
import { horsePaints } from '../paints';
import { HAIR_DARK, HAIR_TIP } from '../palette';
import { hairLock, loft } from '../shapes';
import { BoneGroupTag } from '../types';

export function buildTail(horse: Horse, body: THREE.Group, groupTags: Map<THREE.Object3D, BoneGroupTag>) {
  // --- tail: a coat dock, then three hanging locks of hair that swing with a lag ---
  let parent: THREE.Object3D = body;
  const tailSegmentLengths = [0.17, 0.21, 0.22, 0.28];
  for (let i = 0; i < tailSegmentLengths.length; i++) {
    const segment = new THREE.Group();
    if (i === 0) segment.position.set(0, 0.25, -0.8);
    else segment.position.y = -tailSegmentLengths[i - 1];
    parent.add(segment);
    groupTags.set(segment, { kind: 'tail' });
    if (i === 0) {
      addPart(
        segment,
        loft(
          [
            [0, 0.02, 0, 0.055, 0.055],
            [0, -0.17, 0, 0.045, 0.045],
          ],
          10,
        ),
        horsePaints.coat,
      );
      // hair already starts on the dock
      for (let lockIndex = 0; lockIndex < 5; lockIndex++) {
        const angle = (lockIndex / 5) * Math.PI * 2;
        addPart(
          segment,
          hairLock(
            new THREE.Vector3(Math.cos(angle) * 0.03, -0.04, Math.sin(angle) * 0.03 - 0.03),
            new THREE.Vector3(Math.cos(angle) * 0.12, -1, Math.sin(angle) * 0.12 - 0.15).normalize(),
            new THREE.Vector3(-Math.sin(angle), 0, Math.cos(angle)),
            0.2,
            0.07,
            new THREE.Vector3(),
            0,
            0.15,
            lockIndex,
            HAIR_DARK,
            HAIR_DARK,
            2,
          ),
          horsePaints.hair,
        );
      }
      horse.tail.push(segment);
      parent = segment;
      continue;
    }
    const length = tailSegmentLengths[i],
      rootRadius = 0.03 + i * 0.012,
      tipRadius = 0.045 + i * 0.016;
    const rootSway = (i - 1) / 3,
      tipSway = i / 3;
    const lockCount = 7;
    for (let lockIndex = 0; lockIndex < lockCount; lockIndex++) {
      const angle = (lockIndex / lockCount) * Math.PI * 2 + i * 0.4;
      const outward = new THREE.Vector3(Math.cos(angle), 0, Math.sin(angle));
      const from = outward.clone().multiplyScalar(rootRadius).setY(0.05);
      const to = outward
        .clone()
        .multiplyScalar(tipRadius)
        .setY(-length - (i === 3 ? 0.06 + (lockIndex % 3) * 0.04 : 0.06));
      const dir = to.clone().sub(from);
      addPart(
        segment,
        hairLock(
          from,
          dir.clone().normalize(),
          new THREE.Vector3(-outward.z, 0, outward.x),
          dir.length(),
          0.075 - i * 0.008,
          outward.clone().multiplyScalar(0.015),
          rootSway,
          tipSway,
          lockIndex * 0.9 + i,
          HAIR_DARK,
          i === 3 ? HAIR_TIP : HAIR_DARK,
          3,
        ),
        horsePaints.hair,
      );
    }
    horse.tail.push(segment);
    parent = segment;
  }
}
