/** The crypt's darkness: while the player is inside, the sun, sky light, environment and fog are swapped for the crypt's, and the overworld is hidden. */
import * as THREE from 'three';
import { hideOutside } from '../../core/perf';
import { scene, sun } from '../../core/engine';
import { game } from '../../game/state';
import { CRYPT, inCrypt } from '../layout';
import { root } from './shared';

// ======================================================================
// Darkness: swap the outdoor light for the crypt's while the player is inside
// ======================================================================
export const env = {
  inside: false,
  base: null as null | {
    sun: number;
    hemi: number;
    hc: THREE.Color;
    hg: THREE.Color;
    env: number;
    fc: THREE.Color;
    near: number;
    far: number;
  },
  hemi: null as THREE.HemisphereLight | null,
};
const IN = {
  hemi: 0.26,
  hc: new THREE.Color(0x6a7890),
  hg: new THREE.Color(0x2a2018),
  env: 0.05,
  fc: new THREE.Color(0x080706),
  near: 3,
  far: 34,
};

function applyEnv(k: number) {
  const b = env.base!,
    fog = scene.fog as THREE.Fog | null;
  sun.intensity = b.sun * (1 - k);
  if (env.hemi) {
    env.hemi.intensity = b.hemi + (IN.hemi - b.hemi) * k;
    env.hemi.color.lerpColors(b.hc, IN.hc, k);
    env.hemi.groundColor.lerpColors(b.hg, IN.hg, k);
  }
  scene.environmentIntensity = b.env + (IN.env - b.env) * k;
  if (fog) {
    fog.color.lerpColors(b.fc, IN.fc, k);
    fog.near = b.near + (IN.near - b.near) * k;
    fog.far = b.far + (IN.far - b.far) * k;
  }
}

export function refreshInside(force = false) {
  const p = game.player?.position;
  if (!p || !env.base) return;
  const now = inCrypt(p.x, p.z);
  if (now === env.inside && !force) return;
  env.inside = now;
  root.visible = now;
  applyEnv(now ? 1 : 0);
  // the barrow is fully enclosed: stop drawing the overworld (terrain, grass, trees, town...) meanwhile
  hideOutside(now ? CRYPT_BOX : null, [root]);
}
const CRYPT_BOX = new THREE.Box3(
  new THREE.Vector3(CRYPT.x0 - 2, -50, CRYPT.z0 - 2),
  new THREE.Vector3(CRYPT.x1 + 2, 100, CRYPT.z1 + 2),
);

/** Remember the outdoor lighting (sun, hemisphere light, environment, fog) to restore on leaving. */
export function captureOutdoorLighting() {
  env.hemi =
    (scene.children.find((o) => (o as THREE.HemisphereLight).isHemisphereLight) as THREE.HemisphereLight) ?? null;
  const fog = scene.fog as THREE.Fog | null;
  env.base = {
    sun: sun.intensity,
    hemi: env.hemi?.intensity ?? 0,
    hc: env.hemi?.color.clone() ?? new THREE.Color(),
    hg: env.hemi?.groundColor.clone() ?? new THREE.Color(),
    env: scene.environmentIntensity,
    fc: fog?.color.clone() ?? new THREE.Color(),
    near: fog?.near ?? 90,
    far: fog?.far ?? 360,
  };
}
