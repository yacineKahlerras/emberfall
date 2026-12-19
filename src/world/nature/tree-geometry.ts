import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { colorize, shadeByHeight } from '../../core/batch';
import { leafBlob, jitterBrightness, branchGeometry } from './shaping';

/** The low-poly tree models (one merged, vertex-coloured geometry each): pine, oak, birch, fruit, dead, ancient oak. */

export function pineGeometry() {
  const parts = [colorize(new THREE.CylinderGeometry(0.14, 0.32, 3.2, 7).translate(0, 1.6, 0), 0x5a3d2a)];
  // six drooping tiers with jagged, uneven edges
  const tierCount = 8;
  for (let tier = 0; tier < tierCount; tier++) {
    const progress = tier / (tierCount - 1);
    const radius = 2.3 - progress * 1.75,
      height = 1.5 - progress * 0.45,
      y = 1.6 + progress * 4.7;
    const cone = new THREE.ConeGeometry(radius, height, 11, 2, false);
    const positions = cone.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i++) {
      const x = positions.getX(i),
        z = positions.getZ(i),
        vertexY = positions.getY(i);
      if (vertexY < 0) {
        // bottom ring: zig-zag edge, drooping tips
        const angle = Math.atan2(z, x);
        const zigzag = 1 + Math.sin(angle * 11 + tier) * 0.12;
        positions.setXYZ(i, x * zigzag, vertexY - Math.abs(Math.sin(angle * 5.5 + tier * 2)) * 0.25, z * zigzag);
      }
    }
    cone.computeVertexNormals();
    cone.translate(0, y, 0);
    const baseColor = [0x285a30, 0x2b5e33, 0x2f6a38, 0x34743c, 0x3a7e41, 0x3e8446, 0x41884a, 0x4a9350][tier];
    parts.push(
      jitterBrightness(shadeByHeight(colorize(cone, baseColor), y - height / 2, y + height / 2, 0.5, 1.22), 0.1, tier),
    );
  }
  return mergeGeometries(parts);
}

export function oakGeometry(seed: number) {
  const bark = 0x6a4a33;
  const parts = [
    colorize(new THREE.CylinderGeometry(0.22, 0.42, 3.0, 8).translate(0, 1.5, 0), bark),
    // forked branches up into the crown
    colorize(new THREE.CylinderGeometry(0.09, 0.18, 1.8, 6).rotateZ(0.6).translate(-0.55, 3.2, 0), bark),
    colorize(
      new THREE.CylinderGeometry(0.08, 0.16, 1.6, 6).rotateZ(-0.55).rotateY(1.2).translate(0.35, 3.1, 0.4),
      bark,
    ),
    // root flare
    ...[0, 1, 2, 3].map((root) =>
      colorize(
        new THREE.ConeGeometry(0.18, 0.7, 5)
          .rotateZ(Math.PI / 2 - 0.5)
          .rotateY((root / 4) * Math.PI * 2 + seed)
          .translate(
            Math.cos((root / 4) * Math.PI * 2 + seed) * 0.3,
            0.15,
            -Math.sin((root / 4) * Math.PI * 2 + seed) * 0.3,
          ),
        bark,
      ),
    ),
  ];
  // crown: a cluster of leafy lobes
  const lobes: [number, number, number, number][] = [
    [0, 4.4, 0, 1.75],
    [-1.3, 3.9, 0.4, 1.25],
    [1.2, 4.0, -0.3, 1.3],
    [0.3, 3.8, 1.25, 1.2],
    [-0.4, 3.9, -1.2, 1.2],
    [0.5, 5.3, 0.2, 1.15],
    [-0.7, 5.0, -0.4, 1.0],
  ];
  const greens = [0x4f8f38, 0x5a9c3e, 0x66a845, 0x4a8636];
  lobes.forEach(([x, y, z, r], i) =>
    parts.push(jitterBrightness(leafBlob(r, 1, x, y, z, greens[(i + seed) % greens.length], seed * 10 + i), 0.13, i)),
  );
  // small leaf clumps breaking up the silhouette, twigs poking out underneath
  for (let i = 0; i < 9; i++) {
    const angle = i * 2.399 + seed,
      y = 3.6 + Math.sin(i * 1.9) * 1.1;
    parts.push(
      jitterBrightness(
        leafBlob(
          0.55,
          0,
          Math.cos(angle) * 2.1,
          y,
          Math.sin(angle) * 2.1,
          greens[(i + 1) % greens.length],
          seed * 31 + i,
        ),
        0.15,
        i,
      ),
    );
  }
  for (let i = 0; i < 4; i++) {
    const angle = i * 1.6 + seed;
    parts.push(
      branchGeometry(
        new THREE.Vector3(0, 2.6, 0),
        new THREE.Vector3(Math.cos(angle) * 1.5, 3.4, Math.sin(angle) * 1.5),
        0.08,
        0.03,
        bark,
      ),
    );
  }
  return mergeGeometries(parts);
}

export function birchGeometry() {
  const trunk = colorize(new THREE.CylinderGeometry(0.12, 0.2, 5.2, 7).translate(0, 2.6, 0), 0xe8e4da);
  // dark bark marks
  const marks = [0.8, 1.6, 2.3, 3.1, 3.9].map((y, i) =>
    colorize(
      new THREE.CylinderGeometry(0.205 - y * 0.015, 0.21 - y * 0.015, 0.08, 7, 1, true).rotateY(i).translate(0, y, 0),
      0x2a2622,
    ),
  );
  const leaves = [
    leafBlob(1.1, 1, 0, 5.4, 0, 0x9cc24a, 3, 1.25),
    leafBlob(0.85, 1, 0.6, 4.5, 0.3, 0xa8cc52, 4, 1.2),
    leafBlob(0.8, 1, -0.55, 4.7, -0.3, 0x8fb844, 5, 1.2),
    leafBlob(0.6, 1, 0.1, 6.4, 0.1, 0xb4d45c, 6, 1.2),
  ];
  return mergeGeometries([trunk, ...marks, ...leaves]);
}

export function fruitTreeGeometry(seed: number, fruit: number) {
  const bark = 0x6e5038;
  const parts: THREE.BufferGeometry[] = [
    jitterBrightness(colorize(new THREE.CylinderGeometry(0.16, 0.3, 2.2, 8).translate(0, 1.1, 0), bark), 0.12, seed),
    branchGeometry(new THREE.Vector3(0, 1.9, 0), new THREE.Vector3(-0.9, 2.9, 0.3), 0.13, 0.06, bark),
    branchGeometry(new THREE.Vector3(0, 2.0, 0), new THREE.Vector3(0.8, 3.0, -0.4), 0.12, 0.06, bark),
    branchGeometry(new THREE.Vector3(0, 2.1, 0), new THREE.Vector3(0.1, 3.2, 0.9), 0.11, 0.05, bark),
  ];
  const lobes: [number, number, number, number][] = [
    [0, 3.3, 0, 1.4],
    [-1.0, 3.0, 0.3, 1.0],
    [0.95, 3.0, -0.35, 1.05],
    [0.2, 2.9, 1.0, 0.95],
    [-0.3, 3.0, -0.95, 0.95],
    [0.1, 4.0, 0.1, 0.95],
  ];
  const greens = [0x5a9a3e, 0x66a845, 0x4f8f38];
  lobes.forEach(([x, y, z, r], i) =>
    parts.push(jitterBrightness(leafBlob(r, 1, x, y, z, greens[(i + seed) % 3], seed * 10 + i), 0.12, i)),
  );
  // fruit dotted over the outside of the crown
  for (let i = 0; i < 22; i++) {
    const [lobeX, lobeY, lobeZ, lobeRadius] = lobes[i % lobes.length];
    const angle = i * 2.399 + seed,
      elevation = Math.sin(i * 1.7) * 0.6;
    const offset = new THREE.Vector3(
      Math.cos(angle) * Math.cos(elevation),
      Math.sin(elevation) - 0.2,
      Math.sin(angle) * Math.cos(elevation),
    ).multiplyScalar(lobeRadius * 0.92);
    parts.push(
      colorize(
        new THREE.SphereGeometry(0.11, 6, 5).translate(lobeX + offset.x, lobeY + offset.y * 0.85, lobeZ + offset.z),
        fruit,
      ),
    );
  }
  return mergeGeometries(parts);
}

export function deadTreeGeometry(seed: number) {
  const bark = 0x5a4a3e;
  const parts: THREE.BufferGeometry[] = [
    jitterBrightness(colorize(new THREE.CylinderGeometry(0.16, 0.36, 4.2, 7).translate(0, 2.1, 0), bark), 0.18, seed),
  ];
  const hashNoise = (i: number) => Math.sin(i * 12.9898 + seed * 78.233) * 0.5 + 0.5;
  for (let i = 0; i < 6; i++) {
    const y = 1.8 + i * 0.45,
      angle = i * 2.2 + seed;
    const end = new THREE.Vector3(
      Math.cos(angle) * (1.4 - i * 0.12),
      y + 0.8 + hashNoise(i) * 0.6,
      Math.sin(angle) * (1.4 - i * 0.12),
    );
    parts.push(branchGeometry(new THREE.Vector3(0, y, 0), end, 0.1 - i * 0.01, 0.025, bark));
    parts.push(
      branchGeometry(
        end,
        end.clone().add(new THREE.Vector3(Math.cos(angle + 1) * 0.5, 0.5, Math.sin(angle + 1) * 0.5)),
        0.03,
        0.01,
        bark,
      ),
    );
  }
  return mergeGeometries(parts);
}

/** A huge, mossy old oak with buttress roots, for grove centres. */
export function ancientOakGeometry() {
  const bark = 0x5e4430,
    moss = 0x55803a;
  const parts: THREE.BufferGeometry[] = [
    jitterBrightness(colorize(new THREE.CylinderGeometry(0.5, 0.9, 3.4, 10).translate(0, 1.7, 0), bark), 0.15, 2),
  ];
  for (let i = 0; i < 6; i++) {
    const angle = (i / 6) * Math.PI * 2;
    parts.push(
      branchGeometry(
        new THREE.Vector3(Math.cos(angle) * 0.4, 1.1, Math.sin(angle) * 0.4),
        new THREE.Vector3(Math.cos(angle) * 1.6, -0.1, Math.sin(angle) * 1.6),
        0.32,
        0.08,
        bark,
      ),
    );
    parts.push(
      branchGeometry(
        new THREE.Vector3(0, 3.0, 0),
        new THREE.Vector3(Math.cos(angle + 0.4) * 2.4, 4.6 + (i % 2) * 0.8, Math.sin(angle + 0.4) * 2.4),
        0.25,
        0.1,
        bark,
      ),
    );
  }
  parts.push(
    shadeByHeight(
      colorize(
        new THREE.SphereGeometry(0.95, 10, 5, 0, Math.PI * 2, 0, 1.0).scale(1.1, 0.5, 1.1).translate(0, 0.8, 0),
        moss,
      ),
      0.5,
      1.4,
      0.8,
      1.1,
    ),
  );
  const greens = [0x3f7a2e, 0x4a8636, 0x55923c, 0x427f30];
  for (let i = 0; i < 13; i++) {
    const angle = i * 2.399,
      distance = i === 0 ? 0 : 1.6 + (i % 3) * 0.6;
    parts.push(
      jitterBrightness(
        leafBlob(
          i === 0 ? 2.4 : 1.5 + (i % 2) * 0.3,
          1,
          Math.cos(angle) * distance,
          5.6 + Math.sin(i * 1.3) * 0.6 + (i === 0 ? 0.6 : 0),
          Math.sin(angle) * distance,
          greens[i % 4],
          40 + i,
        ),
        0.12,
        i,
      ),
    );
  }
  return mergeGeometries(parts);
}
