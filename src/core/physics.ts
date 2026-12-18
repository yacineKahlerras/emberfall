import RAPIER from '@dimforge/rapier3d-compat';

await RAPIER.init();
export { RAPIER };

export const world = new RAPIER.World({ x: 0, y: -25, z: 0 });

/** One fixed body holds all static colliders (terrain, walls, trees). */
export const staticBody = world.createRigidBody(RAPIER.RigidBodyDesc.fixed());

type Quat = { x: number; y: number; z: number; w: number };
const IDENT: Quat = { x: 0, y: 0, z: 0, w: 1 };

export function staticBox(x: number, y: number, z: number, hx: number, hy: number, hz: number, rot: Quat = IDENT) {
  return world.createCollider(
    RAPIER.ColliderDesc.cuboid(hx, hy, hz).setTranslation(x, y, z).setRotation(rot),
    staticBody,
  );
}

export function staticCylinder(x: number, y: number, z: number, halfHeight: number, radius: number) {
  return world.createCollider(RAPIER.ColliderDesc.cylinder(halfHeight, radius).setTranslation(x, y, z), staticBody);
}

export function staticBall(x: number, y: number, z: number, r: number) {
  return world.createCollider(RAPIER.ColliderDesc.ball(r).setTranslation(x, y, z), staticBody);
}

/** True for world geometry (used so the camera only collides with scenery, not characters). */
export const isScenery = (c: RAPIER.Collider) => c.parent()?.handle === staticBody.handle;
/** Small props (trees, bushes, stumps) block walking but not the camera: foliage fades out instead. */
export const camIgnore = new Set<number>();
export const blocksCamera = (c: RAPIER.Collider) => isScenery(c) && !camIgnore.has(c.handle);

/** Shared controller for every character: one instance can move many colliders. */
export const charController = world.createCharacterController(0.05);
charController.enableAutostep(0.45, 0.25, false);
charController.enableSnapToGround(0.5);
charController.setMaxSlopeClimbAngle((52 * Math.PI) / 180);
charController.setMinSlopeSlideAngle((60 * Math.PI) / 180);
charController.setSlideEnabled(true);
