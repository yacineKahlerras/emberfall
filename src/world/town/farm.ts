// Farmland pieces shared by the town's countryside and the hamlet: fences, swaying wheat and vegetable rows.
import * as THREE from 'three';
import { batch } from '../../core/batch';
import { scene, timeUniform } from '../../core/engine';
import { staticBox } from '../../core/physics';
import { range, rng } from '../../core/math';
import { reserve } from '../nature';
import { heightAt } from '../layout';

export function buildFence(points: [number, number][], closed = true) {
  const corners = closed ? [...points, points[0]] : points;
  for (let i = 0; i < corners.length - 1; i++) {
    const [ax, az] = corners[i],
      [bx, bz] = corners[i + 1];
    const len = Math.hypot(bx - ax, bz - az);
    const rot = Math.atan2(-(bz - az), bx - ax);
    const spans = Math.ceil(len / 2.2);
    for (let k = 0; k <= spans; k++) {
      const x = ax + ((bx - ax) * k) / spans,
        z = az + ((bz - az) * k) / spans;
      batch.box(0.16, 1.2, 0.16, 0x6b4a32, x, heightAt(x, z) + 0.55, z);
    }
    for (let k = 0; k < spans; k++) {
      const x = ax + ((bx - ax) * (k + 0.5)) / spans,
        z = az + ((bz - az) * (k + 0.5)) / spans;
      const y = heightAt(x, z);
      batch.box(len / spans + 0.1, 0.1, 0.07, 0x7a5636, x, y + 0.9, z, rot);
      batch.box(len / spans + 0.1, 0.1, 0.07, 0x7a5636, x, y + 0.45, z, rot);
    }
    const rotation = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), rot);
    staticBox((ax + bx) / 2, heightAt((ax + bx) / 2, (az + bz) / 2) + 0.6, (az + bz) / 2, len / 2, 0.6, 0.1, rotation);
  }
}

// ---------- Fields of wheat that sway in the wind ----------
export function buildWheatField(cx: number, cz: number, w: number, d: number, rot: number) {
  const stalk = new THREE.ConeGeometry(0.06, 1.1, 4, 1);
  stalk.translate(0, 0.55, 0);
  const material = new THREE.MeshStandardMaterial({ color: 0xe2c060, roughness: 0.8 });
  material.onBeforeCompile = (shader) => {
    shader.uniforms.uTime = timeUniform;
    shader.vertexShader =
      'uniform float uTime;\n' +
      shader.vertexShader.replace(
        '#include <begin_vertex>',
        `#include <begin_vertex>
      vec3 ip = vec3(instanceMatrix[3][0], 0.0, instanceMatrix[3][2]);
      float w = sin(uTime * 1.6 + ip.x * 0.25 + ip.z * 0.2) * 0.2;
      transformed.x += w * position.y * position.y;`,
      );
  };
  const rows = Math.floor(d / 0.8),
    stalksPerRow = Math.floor(w / 0.22);
  const mesh = new THREE.InstancedMesh(stalk, material, rows * stalksPerRow);
  const matrix = new THREE.Matrix4(),
    cos = Math.cos(rot),
    sin = Math.sin(rot);
  let instance = 0;
  for (let row = 0; row < rows; row++) {
    for (let i = 0; i < stalksPerRow; i++) {
      const lx = -w / 2 + i * 0.22 + range(-0.08, 0.08),
        lz = -d / 2 + row * 0.8 + range(-0.12, 0.12);
      const x = cx + lx * cos + lz * sin,
        z = cz - lx * sin + lz * cos;
      const scale = range(0.8, 1.15);
      matrix.compose(
        new THREE.Vector3(x, heightAt(x, z) - 0.05, z),
        new THREE.Quaternion().setFromEuler(new THREE.Euler(range(-0.1, 0.1), rng() * 6, range(-0.1, 0.1))),
        new THREE.Vector3(scale, scale, scale),
      );
      mesh.setMatrixAt(instance++, matrix);
    }
  }
  mesh.receiveShadow = true;
  mesh.castShadow = false; // thousands of stalks: too costly in the shadow map
  scene.add(mesh);
  reserve(cx, cz, Math.max(w, d) * 0.6);
}

export function buildCropRows(cx: number, cz: number, rows: number, len: number, color: number, size: number) {
  for (let row = 0; row < rows; row++) {
    const z = cz - rows / 2 + row * 1.1;
    batch.box(len, 0.2, 0.7, 0x6b4f35, cx, heightAt(cx, z) + 0.05, z);
    for (let i = 0; i < len / 0.9; i++) {
      const x = cx - len / 2 + 0.45 + i * 0.9;
      batch.add(new THREE.IcosahedronGeometry(size, 0), color, { x, y: heightAt(x, z) + 0.15 + size * 0.6, z });
    }
  }
  reserve(cx, cz, Math.max(rows, len) * 0.7);
}
