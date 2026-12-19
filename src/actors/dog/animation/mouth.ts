// The mouth: panting when warmed up, a snap of the jaw on a bark, a yawn.
import { lerp } from '../../../core/math';
import type { Dog } from '../dog';

export function animateMouth(dog: Dog, dt: number, currentSpeed: number, isResting: boolean, yawn: number) {
  // panting when warmed up; bark snaps the jaw
  dog.pantAmount = lerp(
    dog.pantAmount,
    currentSpeed > 3 || dog.state === 'zoom' || dog.state === 'fight' ? 1 : isResting ? 0.55 : 0.2,
    dt * 0.5,
  );
  dog.jawSnap = Math.max(0, dog.jawSnap - dt * 5);
  const jawOpen =
    dog.pantAmount * (0.2 + Math.sin(dog.animTime * 13) * 0.08) * (1 - yawn) + dog.jawSnap * 0.5 + yawn * 0.85;
  dog.jaw.rotation.x = jawOpen;
  dog.tongue.visible = dog.pantAmount > 0.3 || yawn > 0.3;
  dog.tongue.scale.z = 1 + Math.sin(dog.animTime * 13) * 0.08;
}
