// The character controller shared by the horse on its own and the ridden rider's capsule.
import { world } from '../../core/physics';

/** One controller for the horse: walking it about on its own, and moving the rider's capsule. */
export const rideController = world.createCharacterController(0.05);
rideController.enableAutostep(0.4, 0.3, false);
rideController.enableSnapToGround(0.6);
rideController.setMaxSlopeClimbAngle((34 * Math.PI) / 180);
rideController.setMinSlopeSlideAngle((40 * Math.PI) / 180);
rideController.setSlideEnabled(true);
