// Sit, lie down and play bow fade in and out, plus resting quirks: a yawn, or a scratch behind the ear.
import { damp } from '../../../core/math';
import type { Dog } from '../dog';

export function blendPoses(dog: Dog, dt: number, isMoving: boolean) {
  // poses fade in while resting
  const isResting = !isMoving && dog.state === 'idle';
  const pose = dog.poseBlend;
  pose.sit += ((isResting && dog.stillTime > 1.2 && dog.stillTime < 12 ? 1 : 0) - pose.sit) * damp(3, dt);
  pose.lie += ((isResting && dog.stillTime >= 12 ? 1 : 0) - pose.lie) * damp(2, dt);
  pose.bow += ((dog.state === 'bow' ? 1 : 0) - pose.bow) * damp(8, dt);
  if (!isResting) dog.stillTime = Math.max(0, dog.stillTime - dt * 4);
  // little resting quirks: a big yawn, or a scratch behind the ear while sitting
  dog.yawnTime = Math.max(0, dog.yawnTime - dt);
  dog.scratchTime = Math.max(0, dog.scratchTime - dt);
  if (
    isResting &&
    (pose.sit > 0.8 || pose.lie > 0.8) &&
    dog.yawnTime <= 0 &&
    dog.scratchTime <= 0 &&
    (dog.idleTimer -= dt) <= 0
  ) {
    dog.idleTimer = 5 + Math.random() * 8;
    if (pose.sit > 0.8 && Math.random() < 0.55) dog.scratchTime = 1.6;
    else dog.yawnTime = 1.5;
  }
  if (!isResting) {
    dog.yawnTime = 0;
    dog.scratchTime = 0;
  }
  const yawn = dog.yawnTime > 0 ? Math.sin(Math.PI * (1 - dog.yawnTime / 1.5)) : 0;
  const scratch = dog.scratchTime > 0 ? Math.min(1, dog.scratchTime * 4, (1.6 - dog.scratchTime) * 4) * pose.sit : 0;
  return { isResting, yawn, scratch };
}
