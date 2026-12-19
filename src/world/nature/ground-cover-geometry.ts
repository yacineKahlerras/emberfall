import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { colorize, shadeByHeight, displaceLumpy, leafBlob } from './shaping';

/** The low-poly models that grow near the ground: bushes, ferns, mossy rocks, fallen logs and stumps. */

export function bushGeometry(seed: number) {
  const parts = [
    leafBlob(0.8, 1, 0, 0.45, 0, 0x4f8a37, seed),
    leafBlob(0.6, 1, 0.65, 0.35, 0.2, 0x5a963c, seed + 1),
    leafBlob(0.55, 1, -0.55, 0.3, -0.15, 0x467f32, seed + 2),
  ];
  // a few berries
  for (let i = 0; i < 6; i++) {
    const angle = i * 1.1 + seed;
    parts.push(
      colorize(
        new THREE.IcosahedronGeometry(0.07, 0).translate(
          Math.cos(angle) * 0.75,
          0.55 + Math.sin(i * 2.3) * 0.2,
          Math.sin(angle) * 0.7,
        ),
        seed % 2 ? 0xd2392b : 0x5b6ee1,
      ),
    );
  }
  return mergeGeometries(parts);
}

export function fernGeometry() {
  const parts: THREE.BufferGeometry[] = [];
  for (let frondIndex = 0; frondIndex < 7; frondIndex++) {
    // a frond: a thin arched leaf blade
    const frond = new THREE.PlaneGeometry(0.22, 0.9, 1, 4);
    const positions = frond.attributes.position as THREE.BufferAttribute;
    for (let i = 0; i < positions.count; i++) {
      const y = positions.getY(i) + 0.45; // 0..0.9 along the frond
      const x = positions.getX(i) * (1 - y / 1.0);
      positions.setXYZ(i, x, Math.sin(y * 1.9) * 0.45, y * 0.85);
    }
    frond.rotateY((frondIndex / 7) * Math.PI * 2);
    parts.push(shadeByHeight(colorize(frond, 0x3f7f35), 0, 0.45, 0.6, 1.2));
  }
  return mergeGeometries(parts);
}

export function rockGeometry(seed: number) {
  const lumpyRock = new THREE.DodecahedronGeometry(1, 1);
  displaceLumpy(lumpyRock, 0.18, seed);
  colorize(lumpyRock, 0x9a958d);
  const rock = lumpyRock.index ? lumpyRock.toNonIndexed() : lumpyRock;
  // moss on the upward-facing faces
  rock.computeVertexNormals();
  const normals = rock.attributes.normal,
    colors = rock.attributes.color as THREE.BufferAttribute,
    positions = rock.attributes.position;
  for (let i = 0; i < normals.count; i++) {
    const moss = Math.max(0, (normals.getY(i) - 0.55) / 0.45);
    const brightness = 0.75 + 0.3 * (positions.getY(i) * 0.5 + 0.5);
    colors.setXYZ(
      i,
      (0.4 + (0.27 - 0.4) * moss) * brightness,
      (0.38 + (0.42 - 0.38) * moss) * brightness,
      (0.35 + (0.17 - 0.35) * moss) * brightness,
    );
  }
  return rock;
}

export function logGeometry() {
  const bark = colorize(new THREE.CylinderGeometry(0.32, 0.36, 4, 9).rotateZ(Math.PI / 2), 0x5e4330);
  const ends = [-2, 2].map((x) =>
    colorize(
      new THREE.CircleGeometry(0.31, 9).rotateY(x > 0 ? Math.PI / 2 : -Math.PI / 2).translate(x * 1.001, 0, 0),
      0xc9a27a,
    ),
  );
  const moss = shadeByHeight(
    colorize(
      new THREE.SphereGeometry(0.36, 9, 4, 0, Math.PI * 2, 0, 0.9).scale(5, 0.6, 1).translate(0.3, 0.18, 0),
      0x56873a,
    ),
    0,
    0.4,
    0.8,
    1.1,
  );
  return mergeGeometries([bark, ...ends, moss]);
}

/** A sawn stump: bark, a pale cut face with growth rings, and a little bracket fungus. */
export function stumpGeometry() {
  return mergeGeometries([
    shadeByHeight(
      colorize(new THREE.CylinderGeometry(0.38, 0.5, 0.6, 9).translate(0, 0.3, 0), 0x5e4330),
      0,
      0.6,
      0.7,
      1.05,
    ),
    colorize(new THREE.CircleGeometry(0.38, 9).rotateX(-Math.PI / 2).translate(0, 0.601, 0), 0xc9a27a),
    colorize(new THREE.TorusGeometry(0.22, 0.012, 3, 12).rotateX(-Math.PI / 2).translate(0, 0.605, 0), 0x9a7a5a),
    colorize(new THREE.TorusGeometry(0.12, 0.01, 3, 10).rotateX(-Math.PI / 2).translate(0, 0.605, 0), 0x9a7a5a),
    colorize(
      new THREE.SphereGeometry(0.12, 6, 4, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.4, 1).translate(0.3, 0.35, 0.1),
      0xc8a070,
    ),
  ]);
}
