/**
 * Bramble, the player's horse: a bay with black points and a white blaze, saddled and bridled.
 * Real gaits (four-beat walk, two-beat trot, transverse gallop) with hooves placed by IK and
 * phase-locked to ground speed. While ridden, the player's own character controller does the
 * moving (with a wider capsule and a gentler slope limit) and the horse follows it.
 *
 * Where things live:
 * - horse.ts: the Horse class; model/: building the mesh; animation/: the per-frame gait and body animation
 * - drive.ts, roam.ts: moving it; riding.ts, whistle.ts, steering.ts: the player's side of riding
 * - rider-seat.ts, rider-pose.ts, mounted-attack.ts, tack.ts: the rider in the saddle, the reins and stirrups
 * - paints.ts, palette.ts, paint.ts, baked-materials.ts: how it is coloured
 */

export { HORSE_NAME } from './constants';
export { rideController } from './controller';
export { horseDebug } from './debug';
export { horse } from './instance';
export { isMounted, ride } from './ride-state';
export { riderAction } from './rider-pose';
export { knockOff } from './riding';
export { horseLoad, horseSave } from './save';
export { buildHorse } from './spawn';
export { rideSteer } from './steering';
export { updateHorse } from './update';
