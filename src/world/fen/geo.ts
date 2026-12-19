import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';

/**
 * Geometry helpers for vertex-coloured, swaying fen vegetation.
 * Every piece carries the same attributes (position, normal, color, aSway) so they merge cleanly.
 * aSway is how far a vertex may drift in the wind: 0 for wood, growing down hanging moss
 * and up reed blades.
 */

export function paint(src: THREE.BufferGeometry, hex: THREE.ColorRepresentation, sway = 0) {
  const g = src.index ? src.toNonIndexed() : src;
  g.deleteAttribute('uv');
  if (!g.attributes.normal) g.computeVertexNormals();
  const c = new THREE.Color(hex);
  const n = g.attributes.position.count;
  const col = new Float32Array(n * 3),
    sw = new Float32Array(n).fill(sway);
  for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
  g.setAttribute('color', new THREE.BufferAttribute(col, 3));
  g.setAttribute('aSway', new THREE.BufferAttribute(sw, 1));
  return g;
}

/** Vertical gradient: darker low down, lighter on top. */
export function shadeY(g: THREE.BufferGeometry, y0: number, y1: number, lo: number, hi: number) {
  const p = g.attributes.position,
    c = g.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const t = Math.min(1, Math.max(0, (p.getY(i) - y0) / (y1 - y0)));
    const k = lo + (hi - lo) * t;
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
  return g;
}

/** Per-vertex brightness noise (uneven bark, mottled leaves). */
export function jitter(g: THREE.BufferGeometry, amt: number, seed = 0) {
  const p = g.attributes.position,
    c = g.attributes.color as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const n =
      Math.sin(p.getX(i) * 9.1 + p.getY(i) * 7.7 + p.getZ(i) * 8.3 + seed) *
      Math.sin(p.getX(i) * 3.3 - p.getZ(i) * 4.1 + seed);
    const k = 1 + n * amt;
    c.setXYZ(i, c.getX(i) * k, c.getY(i) * k, c.getZ(i) * k);
  }
  return g;
}

/** Tapered cylinder from a to b. */
export function limb(a: THREE.Vector3, b: THREE.Vector3, r0: number, r1: number, hex: number, seg = 6) {
  const d = b.clone().sub(a);
  const len = d.length();
  const g = new THREE.CylinderGeometry(r1, r0, len, seg, 1);
  g.translate(0, len / 2, 0);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
  g.translate(a.x, a.y, a.z);
  return paint(g, hex);
}

/**
 * A hanging ribbon (moss, willow fronds): top fixed at `top`, tapering to a ragged tip,
 * swaying more the further down it hangs.
 */
export function strand(
  top: THREE.Vector3,
  len: number,
  width: number,
  hexTop: number,
  hexTip: number,
  seed: number,
  swayK = 0.35,
) {
  const g = new THREE.PlaneGeometry(width, len, 1, 5);
  const p = g.attributes.position as THREE.BufferAttribute;
  for (let i = 0; i < p.count; i++) {
    const t = 0.5 - p.getY(i) / len; // 0 top .. 1 tip
    const x = p.getX(i) * (1 - t * 0.75) + Math.sin(t * 3.2 + seed) * 0.06 * len * 0.3;
    p.setXYZ(i, x, -t * len, Math.sin(t * 2.1 + seed * 1.7) * 0.08 * len * 0.25);
  }
  g.rotateY(seed * 2.399);
  g.translate(top.x, top.y, top.z);
  const out = paint(g, hexTop);
  const c = out.attributes.color as THREE.BufferAttribute,
    sw = out.attributes.aSway as THREE.BufferAttribute,
    q = out.attributes.position;
  const a = new THREE.Color(hexTop),
    b = new THREE.Color(hexTip),
    m = new THREE.Color();
  for (let i = 0; i < q.count; i++) {
    const t = Math.min(1, Math.max(0, (top.y - q.getY(i)) / len));
    m.copy(a).lerp(b, t);
    c.setXYZ(i, m.r, m.g, m.b);
    sw.setX(i, t * t * len * swayK);
  }
  return out;
}

export const merge = (parts: THREE.BufferGeometry[]) => {
  const g = mergeGeometries(parts);
  if (!g) throw new Error('fen: geometry merge failed');
  g.computeBoundingSphere();
  return g;
};
