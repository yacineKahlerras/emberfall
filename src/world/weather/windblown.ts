import * as THREE from 'three';
import { scene, sun, hemisphereLight, timeUniform } from '../../core/engine';
import { wind, gustAt } from '../wind';

/**
 * Windy days: leaves and petals torn loose and carried across the land in the gusts. One instanced draw
 * call; every flake lives in a box that wraps around the camera and all motion (the downwind carry, the
 * gust lift, the tumbling) happens in the vertex shader. `amount` 0..1 decides how many are out.
 */
const FLAKE_COUNT = 520;
const FLAKE_BOX_SIZE = new THREE.Vector3(46, 14, 46);
const windblownUniforms = {
  uOff: { value: new THREE.Vector3() },
  uCam: { value: new THREE.Vector3() },
  uBox: { value: FLAKE_BOX_SIZE },
  uAmt: { value: 0 },
  uTime: timeUniform,
  uDir: { value: new THREE.Vector2(1, 0) },
  uLit: { value: new THREE.Color(1, 1, 1) },
  uAmb: { value: new THREE.Color(0.5, 0.5, 0.5) },
  uSunDir: { value: new THREE.Vector3(0, 1, 0) },
};
let flakesMesh: THREE.Mesh | null = null;

export function buildWindblown() {
  if (flakesMesh) return;
  const plane = new THREE.PlaneGeometry(1, 1);
  const geometry = new THREE.InstancedBufferGeometry();
  geometry.index = plane.index;
  geometry.setAttribute('position', plane.attributes.position);
  geometry.setAttribute('uv', plane.attributes.uv);
  const seeds = new Float32Array(FLAKE_COUNT * 4),
    colors = new Float32Array(FLAKE_COUNT * 4);
  // autumn leaves, green leaves, and petals (white, blossom pink, buttercup yellow)
  const leaves = [0xd98a2a, 0xc0562a, 0xe8b840, 0x8aa83a, 0x6a9a34, 0xb07a30];
  const petals = [0xf4f0e6, 0xf2b8c8, 0xf6d860, 0xe8e0f4];
  const color = new THREE.Color();
  for (let i = 0; i < FLAKE_COUNT; i++) {
    seeds.set([Math.random(), Math.random(), Math.random(), Math.random()], i * 4);
    const isPetal = i % 3 === 0;
    color
      .setHex(isPetal ? petals[i % petals.length] : leaves[i % leaves.length])
      .multiplyScalar(0.85 + Math.random() * 0.3);
    colors.set([color.r, color.g, color.b, isPetal ? 1 : 0], i * 4);
  }
  geometry.setAttribute('aSeed', new THREE.InstancedBufferAttribute(seeds, 4));
  geometry.setAttribute('aCol', new THREE.InstancedBufferAttribute(colors, 4));
  geometry.instanceCount = FLAKE_COUNT;
  const material = new THREE.ShaderMaterial({
    uniforms: windblownUniforms,
    vertexShader: /* glsl */ `
      uniform vec3 uOff, uCam, uBox, uSunDir;
      uniform vec2 uDir;
      uniform float uAmt, uTime;
      attribute vec4 aSeed, aCol;
      varying vec3 vCol;
      varying float vA, vShade;
      varying vec2 vUv;
      mat3 rotAxis(vec3 a, float r) {
        float s = sin(r), c = cos(r), oc = 1.0 - c;
        return mat3(oc*a.x*a.x + c, oc*a.x*a.y + a.z*s, oc*a.z*a.x - a.y*s,
                    oc*a.x*a.y - a.z*s, oc*a.y*a.y + c, oc*a.y*a.z + a.x*s,
                    oc*a.z*a.x + a.y*s, oc*a.y*a.z - a.x*s, oc*a.z*a.z + c);
      }
      void main() {
        float s = aSeed.w;
        // each flake has its own speed: some race, some lag behind
        vec3 off = uOff * (0.7 + 0.6 * aSeed.x);
        off.y += sin(uTime * (0.8 + s) + s * 40.0) * 1.6 + sin(uTime * 2.3 + s * 17.0) * 0.4;
        // swirl across the wind
        vec2 perp = vec2(-uDir.y, uDir.x);
        off.xz += perp * sin(uTime * (0.5 + aSeed.y) + s * 23.0) * 2.2;
        vec3 wp = mod(aSeed.xyz * uBox + off - uCam + uBox * 0.5, uBox) - uBox * 0.5 + uCam;
        wp.y = uCam.y - 3.0 + mod(aSeed.y * uBox.y + off.y, uBox.y) * 0.9;
        // tumble about a random axis
        vec3 axis = normalize(vec3(aSeed.z - 0.5, 0.6, aSeed.x - 0.5));
        mat3 R = rotAxis(axis, uTime * (3.0 + 6.0 * aSeed.y) + s * 30.0);
        float size = mix(0.17, 0.12, aCol.w) * (0.8 + 0.5 * aSeed.z);
        vec3 local = vec3(position.x * size * (aCol.w > 0.5 ? 1.0 : 0.65), 0.0, position.y * size);
        vec3 n = R * vec3(0.0, 1.0, 0.0);
        wp += R * local;
        vShade = 0.55 + 0.45 * abs(dot(n, uSunDir));
        float hd = length(wp.xz - uCam.xz);
        float d = distance(wp, cameraPosition);
        vA = (aSeed.x * 0.999 < uAmt ? 1.0 : 0.0)
           * (1.0 - smoothstep(uBox.x * 0.32, uBox.x * 0.5, hd))
           * smoothstep(0.8, 2.5, d);
        vCol = aCol.rgb;
        vUv = position.xy;
        gl_Position = vA > 0.0 ? projectionMatrix * viewMatrix * vec4(wp, 1.0) : vec4(2.0, 2.0, 2.0, 1.0);
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 uLit, uAmb;
      varying vec3 vCol;
      varying float vA, vShade;
      varying vec2 vUv;
      void main() {
        // a rounded leaf / petal outline
        vec2 q = vUv * 2.0;
        if (dot(q, q) * (1.0 + abs(q.y) * 0.4) > 1.0 || vA < 0.01) discard;
        vec3 c = vCol * (uAmb + uLit * vShade);
        gl_FragColor = vec4(c, vA);
      }`,
    transparent: true,
    side: THREE.DoubleSide,
    depthWrite: true,
    fog: false,
  });
  flakesMesh = new THREE.Mesh(geometry, material);
  flakesMesh.frustumCulled = false;
  flakesMesh.visible = false;
  flakesMesh.renderOrder = 2;
  scene.add(flakesMesh);
}

/** Per frame. amount 0..1: how many flakes are out (windy days and storms). */
export function updateWindblown(dt: number, amount: number, cameraPos: THREE.Vector3, indoors: boolean) {
  if (!flakesMesh) return;
  flakesMesh.visible = amount > 0.01 && !indoors;
  if (!flakesMesh.visible) return;
  // carried downwind at gust speed: lulls let them drift, gusts throw them
  const gust = gustAt(cameraPos.x, cameraPos.z);
  const carry = (2.5 + wind.strength * (4 + 7 * gust)) * dt;
  const offset = windblownUniforms.uOff.value;
  offset.x = (offset.x + wind.dir.x * carry) % 10000;
  offset.z = (offset.z + wind.dir.y * carry) % 10000;
  offset.y = (offset.y + (gust - 0.35) * 1.2 * dt + 10000) % 10000;
  windblownUniforms.uDir.value.copy(wind.dir);
  windblownUniforms.uCam.value.copy(cameraPos);
  windblownUniforms.uAmt.value = amount;
  windblownUniforms.uLit.value.copy(sun.color).multiplyScalar(sun.intensity * 0.32);
  windblownUniforms.uAmb.value.copy(hemisphereLight.color).multiplyScalar(hemisphereLight.intensity * 0.55);
  windblownUniforms.uSunDir.value.copy(sun.position).sub(sun.target.position).normalize();
}
