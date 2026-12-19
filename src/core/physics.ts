// The Rapier physics world: static scenery colliders, the scenery/camera collision filters, and the shared character controller.
import RAPIER from '@dimforge/rapier3d-compat';

await RAPIER.init();
export { RAPIER };

export const world = new RAPIER.World({ x: 0, y: -25, z: 0 });

/** One fixed body holds all static colliders (terrain, walls, trees). */
export const staticBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());

type Quat = { x: number; y: number; z: number; w: number };
const IDENTITY_ROTATION: Quat = { x: 0, y: 0, z: 0, w: 1 };

export function staticBox(
  x: number,
  y: number,
  z: number,
  hx: number,
  hy: number,
  hz: number,
  rot: Quat = IDENTITY_ROTATION,
) {
  return world.createCollider(
    RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation(rot),
    staticBody,
  );
}

export function staticCylinder(x: number, y: number, z: number, halfHeight: number, radius: number) {
  return world.createCollider(RAPIER.ColliderDesc.cylinder(halfHeight, radius).setTranslation(x, y, z), staticBody);
}

export function staticBall(x: number, y: number, z: number, radius: number) {
  return world.createCollider(RAPIER.ColliderDesc.ball(radius).setTranslation(x, y, z), staticBody);
}

/** True for world geometry (used so the camera only collides with scenery, not characters). */
export const isScenery = (collider: RAPIER.Collider) => collider.parent()?.handle === staticBody.handle;
/** Small props (trees, bushes, stumps) block walking but not the camera: foliage fades out instead. */
export const cameraIgnoredColliders = new Set<number>();
export const blocksCamera = (collider: RAPIER.Collider) =>
  isScenery(collider) && !cameraIgnoredColliders.has(collider.handle);

/** Shared controller for every character: one instance can move many colliders. */
export const characterController = world.createCharacterController(0.05);
characterController.enableAutostep(0.45, 0.25, false);
characterController.enableSnapToGround(0.5);
characterController.setMaxSlopeClimbAngle((52 * Math.PI) / 180);
characterController.setMinSlopeSlideAngle((60 * Math.PI) / 180);
characterController.setSlideEnabled(true);
