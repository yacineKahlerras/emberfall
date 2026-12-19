// Geometry for the hiding spots: a round mossy stone, and the flat slabs a cairn is stacked from.
import * as THREE from 'three';
import { mulberry32 } from './seeded-random';
import { STONE_COLOR, MOSS_COLOR, LICHEN_COLOR } from './colors';

export function buildMossyRockGeometry(radius: number, seed: number) {
  const icosahedron = new THREE.IcosahedronGeometry(radius, 1);
  const random = mulberry32(seed);
  const positions = icosahedron.attributes.position;
  const vertex = new THREE.Vector3();
  for (let i = 0; i < positions.count; i++) {
    vertex.fromBufferAttribute(positions, i);
    const jitter = 0.82 + random() * 0.3;
    positions.setXYZ(
      i,
      vertex.x * jitter * 1.25,
      Math.max(vertex.y * jitter * 0.72, -radius * 0.25),
      vertex.z * jitter,
    );
  }
  const geometry = icosahedron.toNonIndexed();
  geometry.computeVertexNormals();
  const normals = geometry.attributes.normal,
    colors = new Float32Array(normals.count * 3);
  const color = new THREE.Color();
  for (let i = 0; i < normals.count; i += 3) {
    const upFacing = (normals.getY(i) + normals.getY(i + 1) + normals.getY(i + 2)) / 3;
    color
      .copy(STONE_COLOR)
      .lerp(upFacing > 0.55 ? MOSS_COLOR : upFacing > 0.25 ? LICHEN_COLOR : STONE_COLOR, upFacing > 0.25 ? 0.85 : 0)
      .offsetHSL(0, 0, (random() - 0.5) * 0.06);
    for (let j = 0; j < 3; j++) color.toArray(colors, (i + j) * 3);
  }
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return geometry;
}
export const mossyRockMaterial = new THREE.MeshStandardMaterial({
  vertexColors: true,
  roughness: 0.95,
  flatShading: true,
});
const slabMaterial = new THREE.MeshStandardMaterial({ color: 0x9a958a, roughness: 0.9, flatShading: true });

export function buildSlab(radius: number, height: number, seed: number) {
  const geometry = new THREE.CylinderGeometry(radius * 0.92, radius, height, 7);
  const random = mulberry32(seed);
  const positions = geometry.attributes.position;
  for (let i = 0; i < positions.count; i++)
    positions.setXYZ(
      i,
      positions.getX(i) * (0.85 + random() * 0.3),
      positions.getY(i),
      positions.getZ(i) * (0.85 + random() * 0.3),
    );
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(geometry, slabMaterial);
  mesh.castShadow = mesh.receiveShadow = true;
  return mesh;
}
