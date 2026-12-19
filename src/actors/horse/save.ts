// Saving and loading where the horse stands.
import { game } from '../../game/state';
import { horse } from './instance';

export function horseSave() {
  return horse ? { x: horse.position.x, z: horse.position.z, yaw: horse.yaw } : undefined;
}
export function horseLoad(saved: { x: number; z: number; yaw: number }) {
  const activeHorse = horse;
  if (!activeHorse) return;
  let { x, z } = saved;
  const playerPos = game.player.position;
  // saved while riding: stand beside the rider instead of on top of them
  if (Math.hypot(x - playerPos.x, z - playerPos.z) < 2) {
    x = playerPos.x + Math.cos(saved.yaw) * 2.2;
    z = playerPos.z - Math.sin(saved.yaw) * 2.2;
  }
  activeHorse.teleport(x, z, saved.yaw);
}
