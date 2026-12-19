import * as THREE from 'three';
import { timeUniform } from '../../core/engine';
import { createDecalPool, type DecalPool } from './decal-pool';
import { meshGroundHeight } from './mesh-ground';
import { WATER_Y, UP } from './shared';

/** The two decal pools: rings spreading on the water and footprints pressed into soft ground, and how to stamp one. */

// Water rings. aD = (birth, life, r0, r1). The quad grows from r0 to r1 with an ease-out.
const MAX_RINGS = 120;
let rings: DecalPool | null = null;
// Footprints. aD = (birth, kind 0 boot / 1 hoof, mirror +-1, strength)
const MAX_PRINTS = 260;
const PRINT_LIFE = 20;
let prints: DecalPool | null = null;

/** Create both pools on first use. */
function ensurePools() {
  if (rings) return;
  rings = createDecalPool(
    MAX_RINGS,
    /* glsl */ `
    void main() {
      vD = aD;
      vAge = clamp((uTime - aD.x) / aD.y, 0.0, 1.0);
      float e = 1.0 - (1.0 - vAge) * (1.0 - vAge);
      float r = mix(aD.z, aD.w, e) * 2.0;
      vUv = uv;
      vec3 p = position * vec3(r, 1.0, r);
      if (uTime - aD.x > aD.y || uTime < aD.x) p = vec3(0.0);
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
    }`,
    /* glsl */ `
    void main() {
      float d = length(vUv - 0.5) * 2.0;
      if (d > 1.0) discard;
      // a bright crest at the rim and a fainter one inside it, fading as it spreads
      float crest = smoothstep(0.74, 0.9, d) * (1.0 - smoothstep(0.92, 1.0, d));
      float inner = smoothstep(0.45, 0.58, d) * (1.0 - smoothstep(0.6, 0.72, d)) * 0.45;
      float fade = (1.0 - vAge) * (1.0 - vAge) * smoothstep(0.0, 0.06, vAge);
      float a = (crest + inner) * fade * 0.55;
      if (a < 0.004) discard;
      gl_FragColor = vec4(vec3(0.86, 0.94, 0.98), a);
    }`,
    3,
  );
  prints = createDecalPool(
    MAX_PRINTS,
    /* glsl */ `
    void main() {
      vD = aD;
      vAge = uTime - aD.x;
      vUv = vec2(aD.z < 0.0 ? 1.0 - uv.x : uv.x, uv.y);
      vec3 p = position;
      if (vAge > ${PRINT_LIFE}.0 || vAge < 0.0) p = vec3(0.0);
      gl_Position = projectionMatrix * modelViewMatrix * instanceMatrix * vec4(p, 1.0);
    }`,
    /* glsl */ `
    float ell(vec2 p, vec2 c, vec2 r) { return length((p - c) / r); }
    void main() {
      vec2 p = vUv;
      float d;
      if (vD.y < 0.5) {
        // a boot: ball of the foot (turned out a touch) and a separate heel
        float sole = ell(p, vec2(0.53, 0.66), vec2(0.36, 0.3));
        float heel = ell(p, vec2(0.47, 0.2), vec2(0.28, 0.17));
        d = min(sole, heel);
      } else {
        // a hoof: a rounded U, open at the back
        d = ell(p, vec2(0.5, 0.52), vec2(0.44, 0.44));
        if (ell(p, vec2(0.5, 0.12), vec2(0.14, 0.36)) < 1.0) discard;
      }
      if (d > 1.0) discard;
      float fade = 1.0 - smoothstep(${PRINT_LIFE - 7}.0, ${PRINT_LIFE}.0, vAge);
      fade *= smoothstep(0.0, 0.15, vAge);
      // pressed-in centre, a soft darker rim where the edge is pushed up
      float body = 0.55 + 0.45 * smoothstep(0.55, 0.95, d);
      float a = body * (1.0 - smoothstep(0.82, 1.0, d)) * fade * vD.w;
      gl_FragColor = vec4(vec3(0.1, 0.07, 0.045), a * 0.78);
    }`,
    1,
  );
}

const tempMatrix = new THREE.Matrix4(),
  yawRotation = new THREE.Quaternion(),
  tiltRotation = new THREE.Quaternion(),
  tempScale = new THREE.Vector3(),
  tempPosition = new THREE.Vector3(),
  groundNormal = new THREE.Vector3();

/** A ring spreading on the water at (x, z). stretch < 1 flattens it along `yaw` (a bow wave). */
export function waterRing(x: number, z: number, r0: number, r1: number, life: number, yaw = 0, stretch = 1) {
  ensurePools();
  yawRotation.setFromAxisAngle(UP, yaw);
  rings!.add(
    tempMatrix.compose(tempPosition.set(x, WATER_Y + 0.015, z), yawRotation, tempScale.set(1, 1, stretch)),
    timeUniform.value,
    life,
    r0,
    r1,
  );
}

/** Press a boot or hoof print into the ground at (x, z), tilted to the slope. `mirror` is +-1 (left/right foot). */
export function stampFootprint(x: number, z: number, yaw: number, isHoof: boolean, mirror: number, strength: number) {
  ensurePools();
  const y = meshGroundHeight(x, z, groundNormal);
  yawRotation.setFromAxisAngle(UP, yaw);
  tiltRotation.setFromUnitVectors(UP, groundNormal);
  yawRotation.premultiply(tiltRotation);
  const width = isHoof ? 0.22 : 0.17,
    length = isHoof ? 0.24 : 0.33;
  prints!.add(
    tempMatrix.compose(tempPosition.set(x, y + 0.012, z), yawRotation, tempScale.set(width, 1, length)),
    timeUniform.value,
    isHoof ? 1 : 0,
    mirror,
    strength,
  );
}

/** Upload this frame's new rings and prints. */
export function flushDecals() {
  rings?.flush();
  prints?.flush();
}
