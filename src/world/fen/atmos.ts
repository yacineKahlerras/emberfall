import * as THREE from 'three';
import { smoothstep } from '../../core/math';
import { GRAVEYARD, MARSH } from '../layout';
import { W, blocked, farGroup, gy, nearGroup, rand, rr } from './common';
import { chapelAltar } from './chapel';
import { marshWaterMaterial, mistPuffMaterial, mistSheetMaterial, wispMaterial } from './materials';
import { MAIN_WALK } from './boardwalk';

/** Water, mist and lights in the dark: the parts of the fen that move. */

export const WATER_R = MARSH.r * 1.25;

export function buildWater() {
  // bake the water depth over the fen so the shader can clear up the shallows and fade out at the banks
  const half = WATER_R + 2,
    N = 192;
  const data = new Float32Array(N * N * 4);
  for (let j = 0; j < N; j++)
    for (let i = 0; i < N; i++) {
      const x = MARSH.x + (i / (N - 1) - 0.5) * 2 * half,
        z = MARSH.z + (j / (N - 1) - 0.5) * 2 * half;
      data[(j * N + i) * 4] = W - gy(x, z);
    }
  const tex = new THREE.DataTexture(data, N, N, THREE.RGBAFormat, THREE.FloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.wrapS = tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.needsUpdate = true;
  const mat = marshWaterMaterial({ center: new THREE.Vector2(MARSH.x, MARSH.z), radius: WATER_R, depthTex: tex, half });
  const mesh = new THREE.Mesh(new THREE.CircleGeometry(WATER_R, 96).rotateX(-Math.PI / 2), mat);
  mesh.position.set(MARSH.x, W, MARSH.z);
  mesh.renderOrder = 1;
  farGroup.add(mesh);
}

export function buildMist() {
  const R = WATER_R;
  // two translucent sheets: a dense carpet on the water, a thinner veil above it
  const sheets: THREE.BufferGeometry[] = [];
  for (const [layer, y] of [
    [0, W + 0.32],
    [1, W + 1.05],
  ] as const) {
    const g = new THREE.PlaneGeometry(R * 2, R * 2, 72, 72).rotateX(-Math.PI / 2);
    const p = g.attributes.position as THREE.BufferAttribute;
    const dens = new Float32Array(p.count),
      lay = new Float32Array(p.count).fill(layer);
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i) + MARSH.x,
        z = p.getZ(i) + MARSH.z;
      const d = Math.hypot(x - MARSH.x, z - MARSH.z);
      const wet = smoothstep(-0.25, 0.45, W - gy(x, z));
      const grave =
        layer === 1
          ? (1 - smoothstep(GRAVEYARD.r * 0.6, GRAVEYARD.r * 1.3, Math.hypot(x - GRAVEYARD.x, z - GRAVEYARD.z))) * 0.8
          : 0;
      dens[i] =
        Math.max(wet, grave) * (1 - smoothstep(R * 0.78, R * 0.98, d)) * (gy(x, z) > y - 0.05 && grave === 0 ? 0 : 1);
      p.setY(i, y);
    }
    g.translate(MARSH.x, 0, MARSH.z);
    g.setAttribute('aDens', new THREE.BufferAttribute(dens, 1));
    g.setAttribute('aLayer', new THREE.BufferAttribute(lay, 1));
    g.deleteAttribute('uv');
    sheets.push(g);
  }
  const sheet = new THREE.Mesh(mergeSheets(sheets), mistSheetMaterial(0x9aa49a));
  sheet.renderOrder = 3;
  nearGroup.add(sheet);

  // upright mist banks drifting over the pools and between the graves
  const N = 38;
  const center: number[] = [],
    corner: number[] = [],
    size: number[] = [],
    phase: number[] = [],
    pos: number[] = [];
  const idx: number[] = [];
  for (let i = 0, k = 0; i < 400 && k < N; i++) {
    const a = rand() * Math.PI * 2,
      d = Math.sqrt(rand()) * MARSH.r * 1.05;
    let x = MARSH.x + Math.cos(a) * d,
      z = MARSH.z + Math.sin(a) * d;
    if (k < 5) {
      x = GRAVEYARD.x + rr(-10, 10);
      z = GRAVEYARD.z + rr(-10, 10);
    } else if (gy(x, z) > W + 0.4) continue;
    const base = Math.max(gy(x, z), W) - 0.25;
    const w = rr(9, 18),
      h = rr(2.4, 4.2),
      ph = rand() * 100;
    for (const [cx, cy] of [
      [-1, -1],
      [1, -1],
      [1, 1],
      [-1, 1],
    ]) {
      center.push(x, base, z);
      pos.push(x, base, z);
      corner.push(cx, cy);
      size.push(w, h);
      phase.push(ph);
    }
    const o = k * 4;
    idx.push(o, o + 1, o + 2, o, o + 2, o + 3);
    k++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aCenter', new THREE.Float32BufferAttribute(center, 3));
  g.setAttribute('aCorner', new THREE.Float32BufferAttribute(corner, 2));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 2));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  g.setIndex(idx);
  const puffs = new THREE.Mesh(g, mistPuffMaterial(0xa6b0a4, W));
  puffs.frustumCulled = false;
  puffs.renderOrder = 4;
  nearGroup.add(puffs);
}

function mergeSheets(gs: THREE.BufferGeometry[]) {
  const out = new THREE.BufferGeometry();
  const names = ['position', 'normal', 'aDens', 'aLayer'];
  for (const n of names) {
    const item = gs[0].attributes[n].itemSize;
    const arr = new Float32Array(gs.reduce((s, g) => s + g.attributes[n].count * item, 0));
    let o = 0;
    for (const g of gs) {
      arr.set(g.attributes[n].array as Float32Array, o);
      o += g.attributes[n].array.length;
    }
    out.setAttribute(n, new THREE.BufferAttribute(arr, item));
  }
  const idx: number[] = [];
  let base = 0;
  for (const g of gs) {
    for (const v of g.index!.array) idx.push(v + base);
    base += g.attributes.position.count;
  }
  out.setIndex(idx);
  out.computeBoundingSphere();
  return out;
}

let wisps: THREE.Points | null = null;
export function buildWisps() {
  const pos: number[] = [],
    phase: number[] = [],
    sz: number[] = [],
    wander: number[] = [],
    kind: number[] = [],
    max: number[] = [],
    col: number[] = [];
  const add = (
    x: number,
    y: number,
    z: number,
    ph: number,
    s: number,
    wd: number,
    k: number,
    mx: number,
    c: THREE.Color,
  ) => {
    pos.push(x, y, z);
    phase.push(ph);
    sz.push(s);
    wander.push(wd);
    kind.push(k);
    max.push(mx);
    col.push(c.r, c.g, c.b);
  };
  const wisp = (x: number, z: number, wd: number) => {
    const y = Math.max(gy(x, z), W) + rr(0.9, 1.8),
      ph = rand() * 100;
    const hue = rand() < 0.75 ? new THREE.Color(0.35, 1.0, 0.9) : new THREE.Color(0.45, 0.75, 1.0);
    add(x, y, z, ph, 0.26, wd, 0, 28, hue.clone().multiplyScalar(3.2));
    add(x, y, z, ph, 0.9, wd, 0, 70, hue.clone().multiplyScalar(0.55));
    add(x, y, z, ph, 2.8, wd, 1, 180, hue.clone().multiplyScalar(0.16));
  };
  // over open water, along the boardwalk, at the chapel windows, among the graves
  for (let i = 0, k = 0; i < 300 && k < 7; i++) {
    const a = rand() * Math.PI * 2,
      d = Math.sqrt(rand()) * MARSH.r * 0.95;
    const x = MARSH.x + Math.cos(a) * d,
      z = MARSH.z + Math.sin(a) * d;
    if (W - gy(x, z) < 0.3 || blocked(x, z, 1)) continue;
    wisp(x, z, rr(2.5, 5));
    k++;
  }
  const mid = MAIN_WALK[2];
  wisp(mid[0] + 3, mid[1] + 3.5, 2.5);
  wisp(chapelAltar.x - 6, chapelAltar.z - 8.5, 1.5);
  wisp(chapelAltar.x + 1, chapelAltar.z + 8.5, 1.5);
  wisp(GRAVEYARD.x + 6, GRAVEYARD.z - 6, 2);
  wisp(GRAVEYARD.x - 7, GRAVEYARD.z + 4, 2);
  // fireflies: dim green sparks blinking over the reeds
  for (let i = 0, k = 0; i < 600 && k < 110; i++) {
    const a = rand() * Math.PI * 2,
      d = Math.sqrt(rand()) * MARSH.r * 1.1;
    const x = MARSH.x + Math.cos(a) * d,
      z = MARSH.z + Math.sin(a) * d;
    if (blocked(x, z, 0)) continue;
    add(
      x,
      Math.max(gy(x, z), W) + rr(0.4, 2.4),
      z,
      rand() * 100,
      0.16,
      rr(0.6, 1.6),
      2,
      9,
      new THREE.Color(1.1, 1.8, 0.45),
    );
    k++;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('aPhase', new THREE.Float32BufferAttribute(phase, 1));
  g.setAttribute('aSize', new THREE.Float32BufferAttribute(sz, 1));
  g.setAttribute('aWander', new THREE.Float32BufferAttribute(wander, 1));
  g.setAttribute('aKind', new THREE.Float32BufferAttribute(kind, 1));
  g.setAttribute('aMax', new THREE.Float32BufferAttribute(max, 1));
  g.setAttribute('aColor', new THREE.Float32BufferAttribute(col, 3));
  wisps = new THREE.Points(g, wispMaterial());
  wisps.frustumCulled = false;
  wisps.renderOrder = 5;
  nearGroup.add(wisps);
}

export function setWispPlayer(p: THREE.Vector3) {
  if (wisps) ((wisps.material as THREE.ShaderMaterial).uniforms.uPlayer.value as THREE.Vector3).copy(p);
}
