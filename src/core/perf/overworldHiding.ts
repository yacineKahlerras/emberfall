// Hides whole top-level objects: small things far away, and the whole overworld while the player is
// down in the barrow (it is built far off-map).
import * as THREE from 'three';
import { camera, scene, sun } from '../engine';
import { CRYPT_BIT, FAR_BIT, hidden, keep, setHidden } from './hiddenLayers';
import { objectBounds } from './objectBounds';

/** Top-level objects hidden with the overworld although they are not frustum-culled or have moving bounds. */
const OVERWORLD_NAMES = new Set(['terrain', 'horizon-ranges', 'fen-near', 'fen-far', 'grass']);
const FAR_SMALL = 200;
/** Small things (actors, props: bounding radius below SMALL_R) are not drawn past FAR_SMALL metres. */
export const SMALL_R = 3;

const boundsSphere = new THREE.Sphere(),
  boundsCenter = new THREE.Vector3();
/** The barrow's box while the overworld is hidden, else null. */
let cryptZone: THREE.Box3 | null = null;
export function updateHidden(cameraPosition: THREE.Vector3) {
  for (const object of scene.children) {
    if (keep.has(object) || (object as THREE.Light).isLight || (object as THREE.Camera).isCamera) continue;
    const isNamedOverworld = !!object.userData.overworld || OVERWORLD_NAMES.has(object.name);
    const bounds = isNamedOverworld ? null : objectBounds(object);
    if (!isNamedOverworld && (!bounds || bounds.isUnbounded)) continue; // GPU-wrapped particles, fx pools: their owners handle them
    if (bounds) boundsCenter.setFromMatrixPosition(bounds.anchor.matrixWorld).add(bounds.centerOffset);
    // the barrow: everything that is not inside it
    setHidden(
      object,
      CRYPT_BIT,
      !!cryptZone && (isNamedOverworld || !cryptZone.intersectsSphere(boundsSphere.set(boundsCenter, bounds!.radius))),
    );
    // small and far: a few pixels deep in the haze (with a little hysteresis)
    if (bounds && bounds.radius < SMALL_R) {
      const distance = boundsCenter.distanceTo(cameraPosition) - bounds.radius,
        wasFar = ((hidden.get(object) ?? 0) & FAR_BIT) !== 0;
      setHidden(object, FAR_BIT, distance > FAR_SMALL + (wasFar ? -8 : 8));
    }
  }
}
/**
 * While `box` is set, everything in the scene outside it is hidden from the camera and the shadow
 * pass (`keepObjs` always stays). Pass null to restore. Re-checked a few times a second, so actors
 * that walk in (or are spawned) show up. The sun's shadow map is frozen meanwhile (it is dark).
 */
export function hideOutside(box: THREE.Box3 | null, keepObjs: THREE.Object3D[] = []) {
  for (const kept of keepObjs) keep.add(kept);
  if (box) {
    cryptZone = box.clone();
    updateHidden(camera.position);
    sun.shadow.autoUpdate = false;
    sun.shadow.needsUpdate = true; // one last clean update, then frozen
  } else if (cryptZone) {
    cryptZone = null;
    // also clears objects that have left the scene meanwhile
    for (const object of [...hidden.keys()]) setHidden(object, CRYPT_BIT, false);
    updateHidden(camera.position);
    sun.shadow.autoUpdate = true;
  }
}
export const overworldHidden = () => cryptZone !== null;
