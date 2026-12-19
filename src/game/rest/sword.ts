// The sword beside him: laid flat in the grass while he rests, back in his hand when he rises.
import { sfx } from '../../core/audio';
import { game } from '../state';
import { restState } from './state';

// ---------------------------------------------------------------- the sword beside him
export function layDownSword(down: boolean) {
  const model = game.player.model,
    sword = model.sword;
  restState.isSwordDown = down;
  if (!sword) return;
  if (down) {
    // flat in the grass along his right side, hilt by the knee, the point behind him
    model.root.add(sword);
    sword.position.set(-0.44, 0.06, 0.32);
    sword.rotation.set(0, Math.PI - 0.12, Math.PI / 2);
    sfx.pick();
  } else {
    model.rig.handR.add(sword);
    sword.position.set(0, -0.055, 0.02);
    sword.rotation.set(0, 0, 0);
  }
}
