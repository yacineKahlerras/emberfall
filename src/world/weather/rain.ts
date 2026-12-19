// Rain streaks: one draw call, all motion in the vertex shader. Built once; moved and shown each frame.
import * as THREE from 'three';
import { scene, camera } from '../../core/engine';
import { daylight } from '../atmosphere';
import { lightning } from './lightning';
import { RAIN_VERTEX_SHADER, RAIN_FRAGMENT_SHADER } from './rain-shader';

// ---------- rain streaks: one draw call, all motion in the vertex shader ----------
const DROP_COUNT = 9000;
const RAIN_BOX_SIZE = new THREE.Vector3(36, 22, 36);
const BASE_RAIN_VELOCITY = new THREE.Vector3(1.6, -11, 0.7); // falling, slanted by a westerly breeze
const rainVelocity = BASE_RAIN_VELOCITY.clone();
const rainUniforms = {
  uOff: { value: new THREE.Vector3() },
  uCam: { value: new THREE.Vector3() },
  uBox: { value: RAIN_BOX_SIZE },
  uDir: { value: BASE_RAIN_VELOCITY.clone().normalize() },
  uRain: { value: 0 },
  uPx: { value: 0.001 },
  uColor: { value: new THREE.Color(0.85, 0.89, 0.95) },
};
/** The rain mesh, once built (null before buildWeather). */
export const rainStreaks = { mesh: null as THREE.Mesh | null };

export function buildRain() {
  const positions = new Float32Array(DROP_COUNT * 4 * 3),
    corners = new Float32Array(DROP_COUNT * 4 * 2),
    randoms = new Float32Array(DROP_COUNT * 4);
  const indices = new Uint32Array(DROP_COUNT * 6);
  for (let i = 0; i < DROP_COUNT; i++) {
    const startX = Math.random(),
      startY = Math.random(),
      startZ = Math.random(),
      dropRandom = Math.random();
    for (let corner = 0; corner < 4; corner++) {
      const vertex = i * 4 + corner;
      positions.set([startX, startY, startZ], vertex * 3);
      corners.set([corner & 1 ? 1 : -1, corner >> 1], vertex * 2);
      randoms[vertex] = dropRandom;
    }
    indices.set([i * 4, i * 4 + 1, i * 4 + 2, i * 4 + 2, i * 4 + 1, i * 4 + 3], i * 6);
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('aCorner', new THREE.BufferAttribute(corners, 2));
  geometry.setAttribute('aRand', new THREE.BufferAttribute(randoms, 1));
  geometry.setIndex(new THREE.BufferAttribute(indices, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: rainUniforms,
    vertexShader: RAIN_VERTEX_SHADER,
    fragmentShader: RAIN_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide,
    fog: false,
  });
  const mesh = new THREE.Mesh(geometry, material);
  rainStreaks.mesh = mesh;
  mesh.frustumCulled = false;
  mesh.renderOrder = 2;
  mesh.visible = false;
  scene.add(mesh);
}

/** Per frame while outdoors: show the streaks if it rains, and move them with the (storm-driven) wind. */
export function updateRainStreaks(dt: number, cameraPos: THREE.Vector3, rain: number, storm: number) {
  const mesh = rainStreaks.mesh!;
  mesh.visible = rain > 0.001;
  if (!mesh.visible) return;
  // storms drive the rain harder and more slanted
  rainVelocity.set(
    BASE_RAIN_VELOCITY.x * (1 + 1.6 * storm),
    BASE_RAIN_VELOCITY.y * (1 + 0.35 * storm),
    BASE_RAIN_VELOCITY.z * (1 + 1.6 * storm),
  );
  rainUniforms.uDir.value.copy(rainVelocity).normalize();
  rainUniforms.uOff.value.addScaledVector(rainVelocity, dt);
  const offset = rainUniforms.uOff.value;
  offset.set(offset.x % RAIN_BOX_SIZE.x, offset.y % RAIN_BOX_SIZE.y, offset.z % RAIN_BOX_SIZE.z);
  rainUniforms.uCam.value.copy(cameraPos);
  rainUniforms.uRain.value = rain * (1 + 0.28 * storm);
  rainUniforms.uColor.value
    .setRGB(0.85, 0.89, 0.95)
    .multiplyScalar((0.4 + 0.6 * daylight.light) * (1 + lightning.flash * 1.5)); // dimmer streaks at night
  rainUniforms.uPx.value = (2 * Math.tan(THREE.MathUtils.degToRad(camera.fov) / 2)) / window.innerHeight;
}
