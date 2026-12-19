// The upper-body pose a bandit holds at camp (sharpening, sleeping, warming hands, stretching).
import { clamp, damp } from '../../../core/math';
import { game } from '../../../game/state';
import { samplePose, type Pose } from '../../humanoid';
import type { Enemy } from '../enemy';
import { CAMP_REST_POSE, CAMP_STRETCH_TRACK } from './poses';
import * as THREE from 'three';

/** The upper-body pose for what they're doing at camp (blended in over the idle pose). */
export function campUpperBodyPose(
  enemy: Enemy,
  dt: number,
): { pose: Pose; w: number; nod: number; talk: number } | null {
  const t = game.time * 1 + enemy.home.x;
  const act = enemy.state === 'idle' ? enemy.campActivity : null;
  const still = enemy.currentSpeed < 0.2;
  let want: Pose | null = null,
    w = 0,
    nod = 0;
  if (act === 'sharpen' && enemy.sitAmount > 0.3) {
    const k = Math.sin(t * 5.5);
    want = {
      ...CAMP_REST_POSE,
      sx: -0.8,
      sy: 0.4,
      sz: -0.05,
      el: -1.2,
      wr: 1.4,
      wt: 0.15,
      lx: -1.0 + k * 0.12,
      ly: -0.5,
      lz: 0.05,
      lel: -1.3 + k * 0.22,
      tp: 0.22,
      ty: 0.12,
    };
    w = enemy.sitAmount;
    nod = 0.32;
  } else if ((act === 'sleep' || act === 'wake') && enemy.sitAmount > 0.05) {
    const br = Math.sin(t * 1.4) * 0.025;
    // slumped forward, blade laid across the lap, the free arm folded over it
    want = {
      ...CAMP_REST_POSE,
      sx: -0.7,
      sy: 0.4,
      sz: 0.05,
      el: -1.1,
      wr: 1.45,
      wt: 0.1,
      lx: -0.75,
      ly: -0.6,
      lz: -0.2,
      lel: -1.6,
      tp: 0.4 + br,
      ty: 0.05,
    };
    w = enemy.sitAmount;
    nod = act === 'sleep' ? 0.55 : 0.2;
  } else if (act === 'warm' && still) {
    const k = Math.sin(t * 0.8) * 0.06;
    want = {
      ...CAMP_REST_POSE,
      sx: -1.15 + k,
      sz: -0.14,
      el: -0.55,
      wr: 0.15,
      lx: -1.15 - k,
      lz: 0.14,
      lel: -0.55,
      tp: 0.07,
    };
    w = 1;
  } else if (act === 'stretch' && still) {
    want = samplePose(CAMP_STRETCH_TRACK, clamp(1 - enemy.campActivityTimer / 3.3, 0, 1), CAMP_REST_POSE);
    w = 1;
  }
  if (want) enemy.lastCampPose = want;
  enemy.campPoseWeight += (w - enemy.campPoseWeight) * damp(5, dt);
  const talk = enemy.talkTimer > 0 && act !== 'sleep' ? 1 : 0;
  if (!enemy.lastCampPose || enemy.campPoseWeight < 0.01)
    return talk ? { pose: CAMP_REST_POSE, w: 0, nod, talk } : null;
  return { pose: enemy.lastCampPose, w: enemy.campPoseWeight, nod, talk };
}
