// The tail: wag speed and height follow mood, each segment lagging the last.
import { clamp, lerp } from '../../../core/math';
import type { Dog } from '../dog';

export function wagTail(dog: Dog, isResting: boolean, distToPlayer: number, gallopWeight: number, scratch: number) {
  const pose = dog.poseBlend;
  // tail: wag speed and height follow mood, each segment lags the last
  // the player close by makes for a happier tail; sitting it sweeps the ground, lying it thumps slowly
  const nearBonus = isResting && distToPlayer < 2.5 ? 0.3 : 0;
  const mood = clamp(dog.happiness + nearBonus, 0, 1);
  const wagFrequency = (4 + mood * 12) * (pose.lie > 0.5 ? 0.6 : 1),
    wagAmplitude = (0.15 + mood * 0.55) * (pose.lie > 0.5 ? 0.4 : 1) * (1 - scratch * 0.7);
  const tailLift = dog.state === 'fight' ? -1.4 : lerp(-0.6, -1.6, dog.happiness) + gallopWeight * 0.9;
  dog.tail.forEach((segment, i) => {
    segment.rotation.x = i === 0 ? lerp(tailLift, 0.3, pose.sit * 0.8 + pose.lie * 0.6) : 0.25 + gallopWeight * 0.1;
    segment.rotation.z = Math.sin(dog.animTime * wagFrequency - i * 0.7) * wagAmplitude * (1 + i * 0.3);
  });
}
