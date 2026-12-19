// Stirrups under the rider's feet (or hanging free), reins from the bit to the hand (or the pommel).
import * as THREE from 'three';
import { lerp } from '../../core/math';
import { game } from '../../game/state';
import { horse } from './instance';
import { ride } from './ride-state';
import { tempVector, tempVector2 } from './scratch';

/** Stirrups under the rider's feet (or hanging free), reins from the bit to the hand (or the pommel). */
export function updateTack() {
  const activeHorse = horse!,
    player = game.player;
  const seatedBlend = ride.seatedBlend;
  if (seatedBlend > 0) player.model.root.updateMatrixWorld(true);
  activeHorse.root.updateMatrixWorld(true);
  const feet = [player.model.rig.footL, player.model.rig.footR];
  for (let i = 0; i < 2; i++) {
    const stirrup = activeHorse.stirrups[i];
    const restPos = activeHorse.body.localToWorld(tempVector.copy(stirrup.restPosition));
    if (seatedBlend > 0) {
      const ballOfFoot = feet[i].localToWorld(tempVector2.set(0, -0.06, 0.05));
      restPos.lerp(ballOfFoot.add(new THREE.Vector3(0, 0.055, 0)), seatedBlend); // tread under the ball of the foot
    }
    stirrup.group.position.copy(activeHorse.body.worldToLocal(restPos.clone()));
    const strapBottom = restPos.clone().add(new THREE.Vector3(0, 0.0, 0));
    stirrup.strap.set(activeHorse.body.localToWorld(stirrup.anchor.clone()), strapBottom, 0);
  }
  const handPos = player.model.rig.handL.localToWorld(new THREE.Vector3(0, -0.06, 0.04));
  const pommelPos = activeHorse.pommelAnchor.getWorldPosition(new THREE.Vector3());
  const reinEnd = pommelPos.lerp(handPos, seatedBlend);
  for (let i = 0; i < 2; i++)
    activeHorse.reins[i].set(
      activeHorse.bitAnchors[i].getWorldPosition(new THREE.Vector3()),
      reinEnd,
      lerp(0.16, 0.07, seatedBlend),
    );
}
