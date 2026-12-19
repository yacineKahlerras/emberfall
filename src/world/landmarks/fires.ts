/** Campfires, fire rings and candle clusters for the landmarks; each flickers through the animation list. */
import * as THREE from 'three';
import { batch, hdrColor } from '../../core/batch';
import { cullable } from '../../core/cull';
import { scene } from '../../core/engine';
import { glowSprite } from '../../game/fx';
import { propCylinder } from '../frontier/props';
import { fireSpots } from '../structures';
import { groundHeight, landmarkAnimations, pickRandom, random, randomRange, addRock, vec3 } from './kit';

let fireOuterMaterial: THREE.MeshBasicMaterial | null = null,
  fireInnerMaterial: THREE.MeshBasicMaterial | null = null;
export function addFire(x: number, y: number, z: number, size = 1) {
  fireOuterMaterial ??= new THREE.MeshBasicMaterial({ color: hdrColor(0xff7a1a, 4), toneMapped: false });
  fireInnerMaterial ??= new THREE.MeshBasicMaterial({ color: hdrColor(0xffe08a, 6), toneMapped: false });
  const flame = new THREE.Group();
  const outer = new THREE.Mesh(new THREE.ConeGeometry(0.2 * size, 0.62 * size, 6), fireOuterMaterial);
  outer.position.y = 0.3 * size;
  const inner = new THREE.Mesh(new THREE.ConeGeometry(0.1 * size, 0.36 * size, 6), fireInnerMaterial);
  inner.position.y = 0.2 * size;
  flame.add(outer, inner);
  for (let i = 0; i < 3; i++) {
    const tongue = new THREE.Mesh(new THREE.ConeGeometry(0.09 * size, 0.36 * size, 5), fireOuterMaterial);
    const a = (i / 3) * Math.PI * 2;
    tongue.position.set(Math.cos(a) * 0.14 * size, 0.17 * size, Math.sin(a) * 0.14 * size);
    flame.add(tongue);
  }
  flame.position.set(x, y, z);
  scene.add(flame);
  cullable(flame, 110);
  const seed = random() * 100;
  landmarkAnimations.push((time) => {
    const flicker = 0.8 + Math.sin(time * 13 + seed) * 0.1 + Math.sin(time * 7.3 + seed * 2) * 0.1;
    flame.scale.set(1, flicker, 1);
    flame.rotation.y = time * 2 + seed;
  });
  fireSpots.push(vec3(x, y + 0.4 * size, z));
}

export function buildFireRing(x: number, z: number, lit: boolean) {
  const y = groundHeight(x, z);
  for (let i = 0; i < 9; i++) {
    const a = (i / 9) * Math.PI * 2 + randomRange(-0.1, 0.1);
    addRock(
      batch,
      x + Math.cos(a) * 0.62,
      y + 0.07,
      z + Math.sin(a) * 0.62,
      randomRange(0.14, 0.2),
      pickRandom([0x77706a, 0x6a645e, 0x837b72]),
    );
  }
  batch.add(new THREE.CylinderGeometry(0.5, 0.52, 0.04, 9), lit ? 0x3a2a22 : 0x5e5953, { x, y: y + 0.02, z });
  for (let i = 0; i < 3; i++) {
    batch.add(
      new THREE.CylinderGeometry(0.07, 0.08, 0.85, 6).rotateZ(Math.PI / 2),
      lit ? 0x3a2a1e : 0x221c18,
      { x, y: y + 0.1, z },
      [0, (i * Math.PI) / 3 + randomRange(-0.2, 0.2), 0],
    );
  }
  if (lit) {
    batch.cyl(0.32, 0.36, 0.05, 8, hdrColor(0xff5a1a, 1.4), x, y + 0.06, z, true);
    addFire(x, y + 0.08, z, 1.05);
  }
  propCylinder(x, y + 0.15, z, 0.15, 0.55);
}

const candleFlameMaterial = () => new THREE.MeshBasicMaterial({ color: hdrColor(0xffc070, 4), toneMapped: false });
/** A cluster of little flames sharing one mesh; flickers as one. */
export function addCandleFlames(points: THREE.Vector3[]) {
  const center = points.reduce((s, p) => s.add(p), vec3(0, 0, 0)).multiplyScalar(1 / points.length);
  const parts = points.map((p) =>
    new THREE.ConeGeometry(0.03, 0.09, 5).translate(p.x - center.x, p.y - center.y + 0.045, p.z - center.z),
  );
  const geometry = new THREE.BufferGeometry();
  const merged = parts.reduce<THREE.BufferGeometry[]>((a, x) => (a.push(x.toNonIndexed()), a), []);
  const pos = new Float32Array(merged.reduce((n, x) => n + x.attributes.position.count * 3, 0));
  let offset = 0;
  for (const m of merged) {
    pos.set(m.attributes.position.array as Float32Array, offset);
    offset += m.attributes.position.count * 3;
  }
  geometry.setAttribute('position', new THREE.BufferAttribute(pos, 3));
  const material = candleFlameMaterial();
  const mesh = new THREE.Mesh(geometry, material);
  mesh.position.copy(center);
  scene.add(mesh);
  cullable(mesh, 90);
  const halo = glowSprite(new THREE.Color(2.2, 1.4, 0.6), 1.4);
  halo.position.copy(center).add(vec3(0, 0.1, 0));
  scene.add(halo);
  cullable(halo, 90);
  const seed = random() * 10;
  landmarkAnimations.push((t) => {
    const flicker = 0.85 + Math.sin(t * 17 + seed) * 0.08 + Math.sin(t * 9.1 + seed) * 0.07;
    mesh.scale.set(1, flicker, 1);
    halo.material.opacity = 0.35 + flicker * 0.25;
  });
}
