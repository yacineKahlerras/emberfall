// The sun and moon drawn in the sky as sprites (disc plus glow), kept far out along their directions from the camera.
import * as THREE from 'three';
import { camera, scene } from './renderer';
import { MOON_DIR, SKY_SUN_DIR } from './sky';
import { glowTexture } from './glow';
import { moonTexture, sunTexture } from './celestialTextures';

const sunDisc = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: sunTexture(0.55, 0.12),
    color: new THREE.Color(2.6, 2.1, 1.5),
    depthWrite: false,
    fog: false,
    toneMapped: false,
  }),
);
sunDisc.scale.setScalar(22);
const sunCorona = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: glowTexture,
    color: new THREE.Color(0.55, 0.36, 0.2),
    depthWrite: false,
    fog: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    transparent: true,
  }),
);
sunCorona.scale.setScalar(130);
sunDisc.renderOrder = sunCorona.renderOrder = -1;
scene.add(sunCorona, sunDisc);
/** [atmosphere] the sun sprites' materials: atmosphere.ts reddens them at sunset and hides them behind clouds. */
export const sunSprites = { disc: sunDisc.material, corona: sunCorona.material };

const moonDisc = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: moonTexture(),
    color: new THREE.Color(0, 0, 0),
    depthWrite: false,
    fog: false,
    toneMapped: false,
    transparent: true,
  }),
);
moonDisc.scale.setScalar(30);
const moonHalo = new THREE.Sprite(
  new THREE.SpriteMaterial({
    map: glowTexture,
    color: new THREE.Color(0, 0, 0),
    depthWrite: false,
    fog: false,
    toneMapped: false,
    blending: THREE.AdditiveBlending,
    transparent: true,
  }),
);
moonHalo.scale.setScalar(170);
moonDisc.renderOrder = moonHalo.renderOrder = -2;
moonDisc.visible = moonHalo.visible = false;
scene.add(moonHalo, moonDisc);
export const moonSprites = { disc: moonDisc, halo: moonHalo };

export function updateSunSprite() {
  sunDisc.position.copy(camera.position).addScaledVector(SKY_SUN_DIR, 900);
  sunCorona.position.copy(sunDisc.position).addScaledVector(SKY_SUN_DIR, 10);
  if (moonDisc.visible) {
    moonDisc.position.copy(camera.position).addScaledVector(MOON_DIR, 900);
    moonHalo.position.copy(moonDisc.position).addScaledVector(MOON_DIR, 10);
  }
}
