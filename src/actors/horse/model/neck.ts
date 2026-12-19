// The neck with its arched crest. Returns the crest line the mane hangs from.
import * as THREE from 'three';
import { addPart } from '../../add-part';
import type { Horse } from '../horse';
import { horsePaints } from '../paints';
import { LoftPoint, loft } from '../shapes';
import { BoneGroupTag } from '../types';

export function buildNeck(horse: Horse, body: THREE.Group, groupTags: Map<THREE.Object3D, BoneGroupTag>) {
  // --- neck: arched crest, clean throatlatch ---
  const neck = horse.neck;
  neck.position.set(0, 0.2, 0.6);
  body.add(neck);
  groupTags.set(neck, { kind: 'neck' });
  const neckProfile: LoftPoint[] = [
    [0, -0.05, 0, 0.17, 0.29],
    [0, 0.17, 0.12, 0.15, 0.24],
    [0, 0.36, 0.24, 0.12, 0.18],
    [0, 0.51, 0.36, 0.092, 0.135],
    [0, 0.6, 0.43, 0.08, 0.11],
  ];
  addPart(neck, loft(neckProfile, 18, 4), horsePaints.coat);
  // the crest: a muscled arch along the top of the neck
  const crest: THREE.Vector3[] = [];
  for (let i = 0; i < neckProfile.length; i++) {
    const point = new THREE.Vector3(neckProfile[i][0], neckProfile[i][1], neckProfile[i][2]);
    const tangent = new THREE.Vector3(
      ...(neckProfile[Math.min(neckProfile.length - 1, i + 1)].slice(0, 3) as [number, number, number]),
    )
      .sub(new THREE.Vector3(...(neckProfile[Math.max(0, i - 1)].slice(0, 3) as [number, number, number])))
      .normalize();
    const arch = Math.sin((i / (neckProfile.length - 1)) * Math.PI) * 0.035;
    crest.push(point.addScaledVector(new THREE.Vector3(0, tangent.z, -tangent.y), neckProfile[i][4] * 0.92 + arch));
  }
  addPart(
    neck,
    loft(
      crest.map((c, i) => [c.x, c.y - 0.02, c.z, 0.05, i === 0 ? 0.03 : 0.06] as LoftPoint),
      10,
      3,
    ),
    horsePaints.coat,
  );
  return crest;
}
