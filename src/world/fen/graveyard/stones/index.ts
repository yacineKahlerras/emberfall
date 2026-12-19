/**
 * Hollow Rest's grave markers: chunky bevelled headstones, crosses, obelisks, broken columns,
 * chest tombs, urn pedestals and little family vaults. Each kind is one weathered geometry
 * (moss creeping up from the ground and over the tops, lichen blotches, grime low down, carved
 * panels and lettering picked out dark) drawn as one InstancedMesh, so a whole graveyard of them
 * is a dozen draw calls. Every marker gets a collider the camera ignores.
 */

export type { StoneKind } from './kinds';
export { placeMarker, markerPerches, randomTilt } from './placement';
export { buildStones } from './build';
