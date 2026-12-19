// The skeleton every humanoid shares: a tree of bones (hips, torso, head, arms, legs) under the root.
import * as THREE from 'three';
import type { Rig } from '../body';
import type { Look } from './appearance';
import { MOUTH_HEIGHT, REST_HIP_HEIGHT, SHIN_LENGTH, THIGH_LENGTH } from './proportions';

/** Build the bones under root; bulky bodies (golems) get wider shoulders and hips, bony ones (skeletons) narrower. */
export function buildRig(root: THREE.Group, look: Look): Rig {
  const widthScale = look.bulky ? 1.45 : look.bony ? 0.85 : 1;
  const addBone = (parent: THREE.Object3D, x = 0, y = 0, z = 0) => {
    const bone = new THREE.Bone();
    bone.position.set(x, y, z);
    parent.add(bone);
    return bone;
  };
  const body = addBone(root, 0, REST_HIP_HEIGHT, 0);
  const hips = addBone(body);
  const torso = addBone(hips);
  const neck = addBone(torso, 0, 0.6, 0);
  const head = addBone(neck, 0, 0.06, 0);
  const eyes = addBone(head, 0, 0.215, 0.17);
  const mouth = addBone(head, 0, MOUTH_HEIGHT, 0.17);
  const plume = addBone(head, 0, 0.46, -0.06);
  const armR = addBone(torso, -0.27 * widthScale, 0.53, 0);
  const armL = addBone(torso, 0.27 * widthScale, 0.53, 0);
  armR.rotation.order = armL.rotation.order = 'YXZ';
  const elbowR = addBone(armR, 0, -0.34, 0),
    elbowL = addBone(armL, 0, -0.34, 0);
  const handR = addBone(elbowR, 0, -0.33, 0),
    handL = addBone(elbowL, 0, -0.33, 0);
  const legR = addBone(hips, -0.1 * widthScale, 0, 0),
    legL = addBone(hips, 0.1 * widthScale, 0, 0);
  const kneeR = addBone(legR, 0, -THIGH_LENGTH, 0),
    kneeL = addBone(legL, 0, -THIGH_LENGTH, 0);
  const footR = addBone(kneeR, 0, -SHIN_LENGTH, 0),
    footL = addBone(kneeL, 0, -SHIN_LENGTH, 0);
  return {
    root,
    body,
    hips,
    torso,
    neck,
    head,
    eyes,
    mouth,
    plume,
    armR,
    armL,
    elbowR,
    elbowL,
    handR,
    handL,
    legR,
    legL,
    kneeR,
    kneeL,
    footR,
    footL,
  };
}
