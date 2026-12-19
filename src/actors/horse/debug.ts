// The window.game.horse debug handle.
import { horse } from './instance';
import { mountState, ride } from './ride-state';
import { dismount, mount } from './riding';
import { whistle } from './whistle';

/** Debug handle for window.game.horse. */
export const horseDebug = {
  get h() {
    return horse;
  },
  get state() {
    return horse
      ? {
          x: horse.position.x,
          z: horse.position.z,
          yaw: horse.yaw,
          gs: horse.groundSpeed,
          speed: horse.speed,
          mounted: ride.isRiding,
          k: ride.seatedBlend,
          trans: mountState.transition?.kind ?? null,
        }
      : null;
  },
  mount,
  dismount: () => dismount(),
  whistle,
  /** Run the gait in place at this speed (null to stop) for close-up animation checks. */
  treadmill(speed: number | null) {
    if (horse) {
      horse.treadmillSpeed = speed;
      if (speed === null) horse.groundSpeed = horse.speed = 0;
    }
  },
  teleport(x: number, z: number, yaw?: number) {
    horse?.teleport(x, z, yaw);
  },
};
