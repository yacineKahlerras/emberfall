// Floppy ears: a spring driven by the body's up-and-down motion, pricked in a fight.
import { clamp } from '../../../core/math';
import type { Dog } from '../dog';

export function animateEars(
  dog: Dog,
  dt: number,
  bodyHeight: number,
  gallopWeight: number,
  yawn: number,
  scratch: number,
) {
  // floppy ears: a spring driven by the body's vertical motion
  const bodyVerticalSpeed = (bodyHeight - dog.lastBodyHeight) / Math.max(dt, 1e-4);
  dog.lastBodyHeight = bodyHeight;
  dog.earSwingVelocity += (-dog.earSwing * 140 - dog.earSwingVelocity * 9 - bodyVerticalSpeed * 6) * dt;
  dog.earSwing += dog.earSwingVelocity * dt;
  const alert = dog.state === 'fight' ? 0.35 : 0;
  for (const [i, ear] of dog.ears.entries()) {
    const side = i ? 1 : -1;
    ear.rotation.z =
      side * (0.1 + clamp(dog.earSwing, -0.5, 0.6) + gallopWeight * 0.35) -
      side * alert +
      (i === 1 ? Math.sin(dog.animTime * 22) * 0.3 * scratch : 0) -
      side * yawn * 0.2;
    ear.rotation.x = -gallopWeight * 0.6 - alert * 0.5;
  }
}
