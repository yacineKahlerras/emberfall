// The upper-body pose a bandit holds at camp (sharpening, sleeping, warming hands, stretching).
import { clamp, damp } from '../../../core/math';
import { game } from '../../../game/state';
import { samplePose, type Pose } from '../../humanoid';
import type { Enemy } from '../enemy';
import { CAMP_REST_POSE, CAMP_STRETCH_TRACK } from './poses';

/** The upper-body pose for what they're doing at camp (blended in over the idle pose). */
export function campUpperBodyPose(
  enemy: Enemy,
  dt: number,
): { pose: Pose; weight: number; nod: number; talk: number } | null {
  const time = game.time * 1 + enemy.home.x;
  const activity = enemy.state === 'idle' ? enemy.campActivity : null;
  const isStill = enemy.currentSpeed < 0.2;
  let wantedPose: Pose | null = null,
    weight = 0,
    nod = 0;
  if (activity === 'sharpen' && enemy.sitAmount > 0.3) {
    const strokeSwing = Math.sin(time * 5.5);
    wantedPose = {
      ...CAMP_REST_POSE,
      rightShoulderX: -0.8,
      rightShoulderY: 0.4,
      rightShoulderZ: -0.05,
      rightElbow: -1.2,
      rightWristPitch: 1.4,
      rightWristTwist: 0.15,
      leftShoulderX: -1.0 + strokeSwing * 0.12,
      leftShoulderY: -0.5,
      leftShoulderZ: 0.05,
      leftElbow: -1.3 + strokeSwing * 0.22,
      torsoPitch: 0.22,
      torsoYaw: 0.12,
    };
    weight = enemy.sitAmount;
    nod = 0.32;
  } else if ((activity === 'sleep' || activity === 'wake') && enemy.sitAmount > 0.05) {
    const breath = Math.sin(time * 1.4) * 0.025;
    // slumped forward, blade laid across the lap, the free arm folded over it
    wantedPose = {
      ...CAMP_REST_POSE,
      rightShoulderX: -0.7,
      rightShoulderY: 0.4,
      rightShoulderZ: 0.05,
      rightElbow: -1.1,
      rightWristPitch: 1.45,
      rightWristTwist: 0.1,
      leftShoulderX: -0.75,
      leftShoulderY: -0.6,
      leftShoulderZ: -0.2,
      leftElbow: -1.6,
      torsoPitch: 0.4 + breath,
      torsoYaw: 0.05,
    };
    weight = enemy.sitAmount;
    nod = activity === 'sleep' ? 0.55 : 0.2;
  } else if (activity === 'warm' && isStill) {
    const handRub = Math.sin(time * 0.8) * 0.06;
    wantedPose = {
      ...CAMP_REST_POSE,
      rightShoulderX: -1.15 + handRub,
      rightShoulderZ: -0.14,
      rightElbow: -0.55,
      rightWristPitch: 0.15,
      leftShoulderX: -1.15 - handRub,
      leftShoulderZ: 0.14,
      leftElbow: -0.55,
      torsoPitch: 0.07,
    };
    weight = 1;
  } else if (activity === 'stretch' && isStill) {
    wantedPose = samplePose(CAMP_STRETCH_TRACK, clamp(1 - enemy.campActivityTimer / 3.3, 0, 1), CAMP_REST_POSE);
    weight = 1;
  }
  if (wantedPose) enemy.lastCampPose = wantedPose;
  enemy.campPoseWeight += (weight - enemy.campPoseWeight) * damp(5, dt);
  const talk = enemy.talkTimer > 0 && activity !== 'sleep' ? 1 : 0;
  if (!enemy.lastCampPose || enemy.campPoseWeight < 0.01)
    return talk ? { pose: CAMP_REST_POSE, weight: 0, nod, talk } : null;
  return { pose: enemy.lastCampPose, weight: enemy.campPoseWeight, nod, talk };
}
