import * as THREE from 'three';
import { batch } from '../../core/batch';
import { gy, nearGroup, pickR, rand, rr, toWorld } from './common';

/**
 * What the living leave at Hollow Rest: guttering candles in little clusters and bunches of
 * wilted flowers. Candles are two InstancedMeshes (wax, flame); the flames use the same
 * white-coloured, vertex-coloured, untonemapped basic material as every other glow piece, so the
 * atmosphere's night-glow pass finds them and makes them burn brighter as the light goes.
 */

const candles: { x: number; y: number; z: number; h: number; r: number; seed: number }[] = [];

/** A cluster of n candles of mixed heights around (x, z), standing on a surface at y (default: the ground). */
export function candleCluster(x: number, z: number, n: number, y?: number, spread = 0.16) {
  const base = y ?? gy(x, z);
  for (let i = 0; i < n; i++) {
    const a = rand() * Math.PI * 2,
      d = i === 0 ? 0 : rr(0.07, spread);
    const cx = x + Math.cos(a) * d,
      cz = z + Math.sin(a) * d;
    candles.push({
      x: cx,
      y: y === undefined ? gy(cx, cz) : base,
      z: cz,
      h: rr(0.08, 0.26),
      r: rr(0.026, 0.042),
      seed: rand() * 100,
    });
  }
}

/** A bunch of wilted flowers laid down at (x, z), stems pointing along yaw. */
export function wiltedBunch(x: number, z: number, yaw: number, y?: number) {
  const g = y ?? gy(x, z);
  const HEADS = [0x6a2a32, 0x4e2a48, 0x7a6a3a, 0x8a5a4a, 0x5a3a52];
  const head = pickR(HEADS);
  for (let k = 0; k < 6; k++) {
    // stems laid together, splaying at the flower end; heads droop over the tips
    const spread = rr(-0.35, 0.35),
      len = rr(0.32, 0.46);
    const a = yaw + spread * 0.5;
    const [mx, mz] = [x + Math.sin(a) * len * 0.5, z + Math.cos(a) * len * 0.5];
    batch.add(
      new THREE.CylinderGeometry(0.007, 0.009, len, 3),
      k % 2 ? 0x56532e : 0x4a4a28,
      { x: mx, y: g + 0.025, z: mz },
      [Math.PI / 2, a, 0],
    );
    const hx = x + Math.sin(a) * len,
      hz = z + Math.cos(a) * len;
    batch.add(new THREE.ConeGeometry(0.035, 0.06, 5), k === 0 ? 0x7a6a4a : head, { x: hx, y: g + 0.04, z: hz }, [
      Math.PI / 2 + rr(0.3, 0.9),
      a,
      rr(-0.4, 0.4),
    ]);
    // a couple of fallen petals
    if (k < 2)
      batch.add(
        new THREE.CircleGeometry(0.018, 4),
        head,
        { x: hx + rr(-0.12, 0.12), y: g + 0.012, z: hz + rr(-0.12, 0.12) },
        [-Math.PI / 2, rand() * 3, 0],
      );
  }
  // a faded ribbon round the stems
  batch.add(
    new THREE.TorusGeometry(0.03, 0.009, 3, 8),
    pickR([0x5a2a2a, 0x7a7060, 0x3a3050]),
    { x: x + Math.sin(yaw) * 0.12, y: g + 0.03, z: z + Math.cos(yaw) * 0.12 },
    [0, yaw, 0],
  );
}

/** Candles and flowers at the foot of a marker at (x, z) facing rotY, `d` metres in front of it. */
export function tribute(x: number, z: number, rotY: number, d: number, n = 3, flowers = true, y?: number) {
  const [cx, cz] = toWorld(x, z, rotY, rr(-0.22, 0.22), d);
  candleCluster(cx, cz, n, y);
  if (flowers) {
    const [fx, fz] = toWorld(x, z, rotY, rr(-0.3, 0.3) * (cx > x ? -1 : 1), d + rr(0.05, 0.2));
    wiltedBunch(fx, fz, rotY + rr(-1.2, 1.2), y);
  }
}

let flames: THREE.InstancedMesh | null = null;
const _m = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _s = new THREE.Vector3(),
  _p = new THREE.Vector3();

export function buildTributes() {
  if (!candles.length) return;
  const n = candles.length;
  const waxMat = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, flatShading: true });
  // wax: body, a melted rim and a pool of drips at the foot, coloured per instance
  const body = new THREE.CylinderGeometry(1, 1.06, 1, 7).translate(0, 0.5, 0);
  const wax = new THREE.InstancedMesh(tint(body, 0xffffff), waxMat, n);
  const pool = new THREE.InstancedMesh(
    tint(new THREE.CylinderGeometry(1.7, 2.1, 0.02, 7).translate(0, 0.01, 0), 0xe0d6bc),
    waxMat,
    n,
  );
  const WAX = [0xe8dfc8, 0xd9cfb4, 0xc9bfa2, 0x9a8a72, 0x7a2a26];
  candles.forEach((c, i) => {
    wax.setMatrixAt(i, _m.compose(_p.set(c.x, c.y, c.z), _q.identity(), _s.set(c.r, c.h, c.r)));
    wax.setColorAt(i, new THREE.Color(rand() < 0.12 ? WAX[4] : pickR(WAX.slice(0, 4))));
    pool.setMatrixAt(i, _m.compose(_p.set(c.x, c.y, c.z), _q.identity(), _s.set(c.r, 1, c.r)));
  });
  const flameGeo = tint(
    new THREE.ConeGeometry(0.5, 2.4, 5).translate(0, 1.2, 0),
    new THREE.Color(1.0, 0.42, 0.1).multiplyScalar(3.2),
  );
  // a hot white-yellow core at the base of the flame
  const col = flameGeo.attributes.color as THREE.BufferAttribute,
    pos = flameGeo.attributes.position;
  for (let i = 0; i < pos.count; i++) if (pos.getY(i) < 0.6) col.setXYZ(i, 4.2, 2.6, 0.9);
  flames = new THREE.InstancedMesh(flameGeo, new THREE.MeshBasicMaterial({ vertexColors: true, toneMapped: false }), n);
  for (const m of [wax, pool, flames]) {
    m.computeBoundingSphere();
    nearGroup.add(m);
  }
  flames.frustumCulled = false; // its matrices move every frame
  wax.castShadow = true;
  wax.receiveShadow = pool.receiveShadow = true;
  updateTributes(0);
}

/** Flicker the flames. */
export function updateTributes(t: number) {
  if (!flames) return;
  candles.forEach((c, i) => {
    const k = 0.85 + Math.sin(t * 11 + c.seed) * 0.08 + Math.sin(t * 23.7 + c.seed * 3) * 0.06;
    const lean = Math.sin(t * 1.7 + c.seed) * 0.12;
    _q.setFromAxisAngle(_p.set(Math.cos(c.seed), 0, Math.sin(c.seed)), lean);
    flames!.setMatrixAt(
      i,
      _m.compose(_p.set(c.x, c.y + c.h + 0.012, c.z), _q, _s.set(c.r * 0.7, c.r * 1.15 * k, c.r * 0.7)),
    );
  });
  flames.instanceMatrix.needsUpdate = true;
}

function tint(g: THREE.BufferGeometry, hex: THREE.ColorRepresentation) {
  const q = g.index ? g.toNonIndexed() : g;
  q.deleteAttribute('uv');
  const c = new THREE.Color(hex),
    n = q.attributes.position.count,
    a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  q.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return q;
}
