// The windmill's body: stone plinth, whitewashed tapered tower, the gallery around it, and the turning cap.
import * as THREE from 'three';
import { batch, stoneBatch } from '../../../core/batch';
import { staticCylinder } from '../../../core/physics';
import { WOOD_COLOR, WOOD_DARK, WOOD_LIGHT, STONE, STONE_D, groundHeight, vec3, cylinderBetween } from '../props';
import type { MillFrame } from './windmill-frame';

export function buildMillTower(mill: MillFrame) {
  const { x, z, plinthY, PLASTER, towerHeight, baseRadius, topRadius, towerBaseY, radiusAt } = mill;
  // plinth of fieldstone (masonry shader)
  stoneBatch.cyl(3.7, 4.1, 1.4, 10, STONE, x, plinthY + 0.5, z);
  stoneBatch.cyl(3.85, 3.85, 0.25, 10, STONE_D, x, plinthY + 1.25, z);
  // tapered tower
  batch.cyl(topRadius, baseRadius, towerHeight, 8, PLASTER, x, towerBaseY + towerHeight / 2, z);
  staticCylinder(x, towerBaseY + towerHeight / 2 - 0.7, z, towerHeight / 2 + 0.7, baseRadius);
  for (const bandHeight of [0.15, 3.6, 7.1])
    batch.cyl(
      radiusAt(bandHeight) + 0.07,
      radiusAt(bandHeight) + 0.09,
      0.28,
      8,
      WOOD_DARK,
      x,
      towerBaseY + bandHeight,
      z,
    );
  // vertical corner timbers on the octagon
  for (let i = 0; i < 8; i++) {
    const angle = (i / 8) * Math.PI * 2;
    const timberBaseRadius = baseRadius + 0.02,
      timberTopRadius = topRadius + 0.02;
    cylinderBetween(
      vec3(x + Math.cos(angle) * timberBaseRadius, towerBaseY, z + Math.sin(angle) * timberBaseRadius),
      vec3(x + Math.cos(angle) * timberTopRadius, towerBaseY + towerHeight, z + Math.sin(angle) * timberTopRadius),
      0.08,
      WOOD_DARK,
      4,
    );
  }
}

export function buildMillGallery(mill: MillFrame) {
  const { x, z, towerBaseY, radiusAt } = mill;
  // gallery: a plank deck with railing at mid height
  const galleryY = towerBaseY + 6.2,
    galleryRadius = 4.2;
  batch.cyl(galleryRadius, galleryRadius, 0.18, 16, WOOD_COLOR, x, galleryY, z);
  for (let i = 0; i < 16; i++) {
    const angle = (i / 16) * Math.PI * 2,
      nextAngle = ((i + 1) / 16) * Math.PI * 2;
    const px = x + Math.cos(angle) * (galleryRadius - 0.1),
      pz = z + Math.sin(angle) * (galleryRadius - 0.1);
    batch.box(0.09, 0.95, 0.09, WOOD_DARK, px, galleryY + 0.55, pz);
    cylinderBetween(
      vec3(px, galleryY + 1.0, pz),
      vec3(
        x + Math.cos(nextAngle) * (galleryRadius - 0.1),
        galleryY + 1.0,
        z + Math.sin(nextAngle) * (galleryRadius - 0.1),
      ),
      0.04,
      WOOD_DARK,
      4,
    );
    cylinderBetween(
      vec3(px, galleryY + 0.55, pz),
      vec3(
        x + Math.cos(nextAngle) * (galleryRadius - 0.1),
        galleryY + 0.55,
        z + Math.sin(nextAngle) * (galleryRadius - 0.1),
      ),
      0.03,
      WOOD_LIGHT,
      4,
    );
    // brackets under the deck
    if (i % 2 === 0) {
      const bracketRadius = radiusAt(galleryY - towerBaseY - 0.9);
      cylinderBetween(
        vec3(x + Math.cos(angle) * bracketRadius, galleryY - 1.1, z + Math.sin(angle) * bracketRadius),
        vec3(x + Math.cos(angle) * (galleryRadius - 0.4), galleryY - 0.1, z + Math.sin(angle) * (galleryRadius - 0.4)),
        0.05,
        WOOD_DARK,
        4,
      );
    }
  }
}

export function buildMillCap(mill: MillFrame) {
  const { x, z, rot, toWorld, ROOF, topRadius, towerTopY } = mill;
  // cap: eave ring, conical roof, finial
  batch.cyl(topRadius + 0.45, topRadius + 0.3, 0.35, 8, WOOD_DARK, x, towerTopY + 0.1, z);
  batch.cone(topRadius + 0.75, 3.4, 8, ROOF, x, towerTopY + 1.95, z);
  batch.cyl(0.08, 0.08, 1.0, 6, WOOD_DARK, x, towerTopY + 3.9, z);
  batch.add(new THREE.SphereGeometry(0.16, 8, 6), 0xd4af37, { x, y: towerTopY + 4.45, z });
  // cap housing the axle, poking out toward the sails
  const [housingX, housingZ] = toWorld(0, 2.3);
  batch.add(new THREE.BoxGeometry(1.2, 1.2, 2.6), ROOF, { x: housingX, y: towerTopY + 0.65, z: housingZ }, [0, rot, 0]);
  batch.roof(2.6, 1.5, 0.6, 0x7a3322, housingX, towerTopY + 1.25, housingZ, rot + Math.PI / 2);
  // tail pole that turns the cap, braced to the ground behind
  const [tailStartX, tailStartZ] = toWorld(0, -topRadius + 0.2),
    [tailEndX, tailEndZ] = toWorld(0, -topRadius - 5.5);
  cylinderBetween(
    vec3(tailStartX, towerTopY + 0.3, tailStartZ),
    vec3(tailEndX, groundHeight(tailEndX, tailEndZ) + 0.2, tailEndZ),
    0.14,
    WOOD_DARK,
    6,
  );
  for (const side of [-1, 1]) {
    const [braceX, braceZ] = toWorld(side * 1.6, -topRadius - 0.4);
    cylinderBetween(
      vec3(braceX, towerTopY - 0.6, braceZ),
      vec3(tailEndX, groundHeight(tailEndX, tailEndZ) + 1.4, tailEndZ),
      0.06,
      WOOD_DARK,
      4,
    );
  }
  batch.add(
    new THREE.CylinderGeometry(0.3, 0.3, 0.9, 8).rotateZ(Math.PI / 2),
    WOOD_COLOR,
    { x: tailEndX, y: groundHeight(tailEndX, tailEndZ) + 0.3, z: tailEndZ },
    [0, rot, 0],
  ); // winch
}
