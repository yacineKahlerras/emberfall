// The tail: hangs and swishes at rest, lifts and streams behind at speed.
import { damp, lerp } from '../../../core/math';
import type { Horse } from '../horse';
import { GaitFrame } from './gait';

export function animateTail(horse: Horse, dt: number, gait: GaitFrame) {
  const { gallopWeight, trotWeight } = gait;
  // tail: hangs and swishes at rest, lifts and streams behind at speed
  if ((horse.swishTimer -= dt) < 0) {
    horse.swishTimer = 2 + Math.random() * 5;
    horse.swishAmount = 1;
  }
  horse.swishAmount = Math.max(0, horse.swishAmount - dt * 0.7);
  const swishSwing = (horse.swishAmount * 0.5 + 0.06) * (1 - gallopWeight * 0.7);
  const tailRestPitch = [
    0.55 + trotWeight * 0.3 + gallopWeight * 0.55,
    -0.3 + trotWeight * 0.1 + gallopWeight * 0.12,
    -0.2 + gallopWeight * 0.05,
    -0.1 + gallopWeight * 0.02,
  ];
  horse.tail.forEach((segment, i) => {
    segment.rotation.x = lerp(
      segment.rotation.x,
      tailRestPitch[i] +
        Math.sin(horse.gaitPhase * Math.PI * 2 - i * 0.9) * (0.05 + i * 0.04) * (gallopWeight + trotWeight * 0.5),
      damp(8, dt),
    );
    segment.rotation.z =
      Math.sin(horse.animTime * 3.1 - i * 0.7) * swishSwing * (0.6 + i * 0.35) +
      Math.sin(horse.animTime * 13 - i) * 0.04 * gallopWeight;
  });
}
