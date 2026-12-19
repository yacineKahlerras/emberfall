// Neck and head: nod with the stride, graze, watch the player, and shake now and then. Returns the shake amount.
import { sfx } from '../../../core/audio';
import { angleDelta, clamp, damp, lerp } from '../../../core/math';
import { game } from '../../../game/state';
import { HEAD_REST_PITCH } from '../constants';
import type { Horse } from '../horse';
import { ride } from '../ride-state';
import { GaitFrame } from './gait';

export function animateNeckAndHead(horse: Horse, dt: number, gait: GaitFrame, bodyPitchUp: number) {
  const { movingBlend, gallopWeight, trotWeight, walkWeight } = gait;
  // --- neck and head: nod with the stride, stretch out at the gallop, graze, watch the rider ---
  const nod =
    movingBlend *
      (walkWeight * 0.07 * Math.sin(horse.gaitPhase * Math.PI * 4 + 0.5) +
        trotWeight * 0.025 * Math.sin(horse.gaitPhase * Math.PI * 4 + 1)) +
    gallopWeight * 0.12 * Math.sin(horse.gaitPhase * Math.PI * 2 + 1.4);
  if (!ride.isRiding && movingBlend < 0.1 && horse.state === 'idle') {
    if ((horse.grazeTimer -= dt) < 0) {
      horse.grazeTimer = horse.grazeWanted > 0.5 ? 6 + Math.random() * 10 : 4 + Math.random() * 6;
      horse.grazeWanted = horse.grazeWanted > 0.5 ? 0 : 1.01;
    }
  } else if (horse.grazeWanted > 0.5) horse.grazeWanted = 0;
  const graze = (horse.grazeBlend = lerp(horse.grazeBlend, horse.grazeWanted > 0.5 ? 1 : 0, damp(2.2, dt)));
  const player = game.player;
  let wantLookYaw = 0;
  if (!ride.isRiding && graze < 0.3) {
    const yawToPlayer = Math.atan2(player.position.x - horse.position.x, player.position.z - horse.position.z);
    const distToPlayer = horse.position.distanceTo(player.position);
    if (distToPlayer < 9) wantLookYaw = clamp(angleDelta(horse.yaw, yawToPlayer), -0.9, 0.9);
  }
  horse.lookYaw = lerp(horse.lookYaw, wantLookYaw, damp(2.5, dt));
  // standing about: now and then a snort and a shake of the head that ripples down the mane
  horse.headShakeTime = Math.max(0, horse.headShakeTime - dt);
  if (movingBlend < 0.1 && graze < 0.2 && (horse.idleTimer -= dt) <= 0) {
    horse.idleTimer = 7 + Math.random() * 10;
    horse.headShakeTime = 0.9;
    if (horse.position.distanceToSquared(player.position) < 400) sfx.snort();
  }
  const shake =
    horse.headShakeTime > 0
      ? Math.sin((0.9 - horse.headShakeTime) * 26) * Math.sin((Math.PI * horse.headShakeTime) / 0.9)
      : 0;
  horse.neck.rotation.x = lerp(
    horse.neck.rotation.x,
    graze * 1.35 + gallopWeight * 0.34 + trotWeight * 0.12 + nod + bodyPitchUp * 0.6,
    damp(10, dt),
  );
  horse.neck.rotation.y = horse.lookYaw * 0.55 + shake * 0.08;
  horse.head.rotation.x = lerp(
    horse.head.rotation.x,
    HEAD_REST_PITCH -
      gallopWeight * 0.28 -
      trotWeight * 0.08 -
      graze * 0.35 +
      nod * 0.6 +
      Math.sin(horse.animTime * 7) * 0.03 * graze,
    damp(10, dt),
  );
  horse.head.rotation.z = horse.lookYaw * 0.25 + shake * 0.35;
  return shake;
}
