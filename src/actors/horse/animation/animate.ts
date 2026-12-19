// Animates the horse each frame, step by step: gait, resting leg, feet, body, legs, head, ears, tail and hair.
import type { Horse } from '../horse';
import { poseBody } from './body-pose';
import { animateEars } from './ears';
import { planFootfalls } from './footfalls';
import { advanceGait } from './gait';
import { blowHair } from './hair-wind';
import { animateNeckAndHead } from './head-motion';
import { solveLegIk } from './leg-ik';
import { updateRestingLeg } from './resting-leg';
import { animateTail } from './tail-motion';

/** Gait, body, head and tail animation from the measured ground speed. */
export function animateHorse(horse: Horse, dt: number) {
  const gait = advanceGait(horse, dt);
  updateRestingLeg(horse, dt, gait.gaitSpeed);
  const { feet, frontTarget, hindTarget } = planFootfalls(horse, gait);
  const bodyPitchUp = poseBody(horse, dt, gait, frontTarget, hindTarget);
  solveLegIk(horse, feet);
  const shake = animateNeckAndHead(horse, dt, gait, bodyPitchUp);
  animateEars(horse, dt, gait.gallopWeight, shake);
  animateTail(horse, dt, gait);
  blowHair(horse, gait, shake);
}
