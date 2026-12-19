/** Falling leaves under leafy crowns: they spin as they fall, drift downwind, land, lie a while and fade. */
import * as THREE from 'three';
import { scene, timeUniform } from '../../core/engine';
import { WORLD_SIZE } from '../layout';
import { groundMap } from '../terrain';
import { windUniforms } from '../wind';
import { GROUND_SAMPLING_GLSL, cameraCenterUniform } from './ground-sampling';

const LEAF_COUNT = 700,
  LEAF_BOX = 34;
export let leafMesh: THREE.Mesh | null = null;

export function buildLeaves() {
  const leafShape = new THREE.BufferGeometry();
  // a small diamond leaf with a raised midrib
  leafShape.setAttribute(
    'position',
    new THREE.Float32BufferAttribute([0, 0, -0.08, 0.05, 0.012, 0, 0, 0, 0.08, -0.05, 0.012, 0], 3),
  );
  leafShape.setAttribute('normal', new THREE.Float32BufferAttribute([0, 1, 0, 0, 1, 0, 0, 1, 0, 0, 1, 0], 3));
  leafShape.setIndex([0, 1, 2, 0, 2, 3]);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = leafShape.index;
  geometry.setAttribute('position', leafShape.attributes.position);
  geometry.setAttribute('normal', leafShape.attributes.normal);
  const seeds = new Float32Array(LEAF_COUNT * 4),
    colors = new Float32Array(LEAF_COUNT * 3);
  const palette = [0xd98a2a, 0xc0562a, 0xe8b840, 0x8aa83a, 0x6a9a34, 0xb8a03a];
  const color = new THREE.Color();
  for (let i = 0; i < LEAF_COUNT; i++) {
    seeds.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    color.setHex(palette[i % palette.length]).multiplyScalar(0.85 + Math.random() * 0.3);
    colors.set([color.r, color.g, color.b], i * 3);
  }
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  geometry.setAttribute('aCol', new THREE.InstancedBufferAttribute(colors, 3));
  geometry.instanceCount = LEAF_COUNT;
  const material = new THREE.MeshStandardMaterial({ roughness: 0.8, side: THREE.DoubleSide });
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, {
      uTime: timeUniform,
      uGround: groundMap,
      uWorld: { value: WORLD_SIZE },
      uCenter: cameraCenterUniform,
      uBox: { value: LEAF_BOX },
      ...windUniforms,
    });
    shader.vertexShader =
      /* glsl */ `
      uniform float uTime, uBox;
      uniform vec2 uCenter;
      uniform vec4 uWind;
      uniform float uWindT;
      attribute vec4 aSeed;
      attribute vec3 aCol;
      varying vec3 vLeafCol;
      ${GROUND_SAMPLING_GLSL}
      mat3 rotXZ(float a, float b) {
        float ca = cos(a), sa = sin(a), cb = cos(b), sb = sin(b);
        return mat3(cb, 0.0, -sb, 0.0, 1.0, 0.0, sb, 0.0, cb) * mat3(1.0, 0.0, 0.0, 0.0, ca, sa, 0.0, -sa, ca);
      }
      ` +
      shader.vertexShader.replace('#include <beginnormal_vertex>', 'vec3 objectNormal = vec3(0.0, 1.0, 0.0);').replace(
        '#include <begin_vertex>',
        /* glsl */ `
        float h0 = 2.4 + aSeed.w * 2.6;                 // starts this high above the ground (under the crown)
        float vFall = 0.65 + aSeed.z * 0.35;
        float tFall = h0 / vFall;
        float T = tFall + 3.5;                          // then lies on the ground for a few seconds
        float cyc = uTime / T + aSeed.z * 7.0;
        float age = fract(cyc) * T;
        float n = floor(cyc);
        // a new spot every cycle, on a world-anchored lattice wrapped around the camera
        vec2 o = fract(aSeed.xy + vec2(lhash(n * 1.7 + aSeed.x * 91.0), lhash(n * 2.3 + aSeed.y * 57.0))) * uBox;
        vec2 rel = mod(o - uCenter + uBox * 0.5, uBox) - uBox * 0.5;
        vec2 p0 = uCenter + rel;
        vec4 g0 = groundAt(p0);
        float live = step(lhash(n + aSeed.w * 13.0) * 0.8 + 0.05, g0.a);   // only under leafy crowns
        float tf = min(age, tFall);
        vec2 drift = uWind.xy * uWind.z * tf * 0.55 + vec2(sin(tf * 1.9 + aSeed.x * 6.0), cos(tf * 1.6 + aSeed.y * 6.0)) * 0.35;
        vec2 pxz = p0 + drift;
        vec4 g = groundAt(pxz);
        float y = g0.r + h0 - tf * vFall + sin(tf * 3.1 + aSeed.z * 9.0) * 0.12;
        float landed = step(y, g.r + 0.03);
        y = max(y, g.r + 0.03);
        // tumbling while it falls, flat on the ground once landed
        mat3 R = rotXZ((tf * 3.3 + aSeed.x * 6.0) * (1.0 - landed) + landed * 0.05, tf * 2.1 + aSeed.y * 6.0);
        float fade = smoothstep(0.0, 0.4, age) * (1.0 - smoothstep(T - 1.6, T, age)) * live
                   * (1.0 - smoothstep(uBox * 0.38, uBox * 0.5, length(rel)));
        vec3 transformed = R * position * (1.05 + aSeed.w * 0.6) * fade + vec3(pxz.x, y, pxz.y);
        objectNormal = R * objectNormal;
        vLeafCol = aCol;`,
      );
    shader.fragmentShader =
      'varying vec3 vLeafCol;\n' +
      shader.fragmentShader.replace(
        '#include <color_fragment>',
        '#include <color_fragment>\n diffuseColor.rgb = vLeafCol;',
      );
  };
  material.customProgramCacheKey = () => 'lifeLeaves';
  leafMesh = new THREE.Mesh(geometry, material);
  leafMesh.frustumCulled = false;
  leafMesh.receiveShadow = true;
  scene.add(leafMesh);
}
