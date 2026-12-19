import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { nearGroup, rand, rr } from './common';
import { sfx3d } from '../../core/audio';

/**
 * Crows on the headstones of Hollow Rest. They preen and look about; come within a few strides and
 * the nearest bursts up with its neighbours, wheels over the graves and comes back to a perch once
 * you have moved off. Bodies and wings are two InstancedMeshes for the whole flock.
 */

const SCARE = 6.5,
  CALM = 11;
type State = 'perch' | 'flee' | 'wheel' | 'return';
interface Crow {
  perch: THREE.Vector3;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  yaw: number;
  pitch: number;
  bank: number;
  state: State;
  t: number;
  flap: number;
  flapRate: number;
  look: number;
  lookT: number;
  hop: number;
  seed: number;
  center: THREE.Vector3;
  radius: number;
  alt: number;
  dir: number;
}

const crows: Crow[] = [];
let cawT = 4; // seconds to the next call from a perched crow
let bodies: THREE.InstancedMesh | null = null,
  wings: THREE.InstancedMesh | null = null;

function paint(g: THREE.BufferGeometry, hex: number) {
  const q = g.index ? g.toNonIndexed() : g;
  q.deleteAttribute('uv');
  const c = new THREE.Color(hex),
    n = q.attributes.position.count,
    a = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) a.set([c.r, c.g, c.b], i * 3);
  q.setAttribute('color', new THREE.BufferAttribute(a, 3));
  return q;
}

function bodyGeo() {
  const BLACK = 0x15141a,
    SHEEN = 0x232634,
    BEAK = 0x2a2a2c;
  return mergeGeometries([
    paint(new THREE.SphereGeometry(0.1, 7, 5).scale(0.72, 0.72, 1.35).translate(0, 0.14, 0), BLACK),
    paint(new THREE.SphereGeometry(0.065, 6, 5).scale(0.95, 1.0, 1.1).translate(0, 0.22, 0.12), SHEEN),
    paint(new THREE.ConeGeometry(0.022, 0.085, 4).rotateX(Math.PI / 2).translate(0, 0.21, 0.205), BEAK),
    // wedge tail
    paint(new THREE.BoxGeometry(0.09, 0.012, 0.15).translate(0, 0.13, -0.19).rotateX(-0.15), BLACK),
    // legs
    paint(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 3).translate(-0.025, 0.035, 0.01), BEAK),
    paint(new THREE.CylinderGeometry(0.006, 0.006, 0.07, 3).translate(0.025, 0.035, 0.01), BEAK),
  ])!;
}

/** One wing reaching out along +X from the shoulder, ragged primaries at the tip. */
function wingGeo() {
  const s = new THREE.Shape();
  s.moveTo(0, 0.06);
  s.lineTo(0.16, 0.07);
  s.lineTo(0.3, 0.03);
  s.lineTo(0.34, -0.02);
  s.lineTo(0.3, -0.05);
  s.lineTo(0.31, -0.09);
  s.lineTo(0.25, -0.08);
  s.lineTo(0.25, -0.12);
  s.lineTo(0.19, -0.1);
  s.lineTo(0.15, -0.12);
  s.lineTo(0, -0.07);
  return paint(new THREE.ShapeGeometry(s).rotateX(Math.PI / 2), 0x1a1a22);
}

/** Settle n crows on a spread of the given perches. */
export function placeCrows(perches: THREE.Vector3[], n: number, center: THREE.Vector3) {
  const pool = perches.slice();
  for (let i = 0; i < n && pool.length; i++) {
    const p = pool.splice(Math.floor(rand() * pool.length), 1)[0];
    // keep them a few metres apart
    for (let k = pool.length - 1; k >= 0; k--) if (pool[k].distanceTo(p) < 2.2) pool.splice(k, 1);
    crows.push({
      perch: p.clone(),
      pos: p.clone(),
      vel: new THREE.Vector3(),
      yaw: rand() * Math.PI * 2,
      pitch: 0,
      bank: 0,
      state: 'perch',
      t: rand() * 5,
      flap: 0,
      flapRate: rr(15, 19),
      look: 0,
      lookT: rr(0.5, 3),
      hop: 0,
      seed: rand() * 100,
      center: center.clone(),
      radius: rr(14, 22),
      alt: rr(9, 14),
      dir: rand() < 0.5 ? 1 : -1,
    });
  }
}

export function buildCrows() {
  if (!crows.length) return;
  const mat = new THREE.MeshStandardMaterial({
    vertexColors: true,
    roughness: 0.55,
    flatShading: true,
    side: THREE.DoubleSide,
  });
  bodies = new THREE.InstancedMesh(bodyGeo(), mat, crows.length);
  wings = new THREE.InstancedMesh(wingGeo(), mat, crows.length * 2);
  for (const m of [bodies, wings]) {
    m.frustumCulled = false;
    m.castShadow = true;
    nearGroup.add(m);
  }
  updateCrows(0, new THREE.Vector3(0, -1e4, 0));
}

const _m = new THREE.Matrix4(),
  _w = new THREE.Matrix4(),
  _q = new THREE.Quaternion(),
  _e = new THREE.Euler(),
  _s = new THREE.Vector3(1, 1, 1);
const _v = new THREE.Vector3(),
  _a = new THREE.Vector3();

function scare(c: Crow, player: THREE.Vector3) {
  if (c.state === 'flee') return;
  c.state = 'flee';
  c.t = 0;
  _v.subVectors(c.pos, player).setY(0);
  if (_v.lengthSq() < 1e-3) _v.set(rand() - 0.5, 0, rand() - 0.5);
  _v.normalize();
  c.vel.set(_v.x * rr(3, 4.5), rr(4.5, 6), _v.z * rr(3, 4.5));
}

export function updateCrows(dt: number, player: THREE.Vector3) {
  if (!bodies || !wings) return;
  // now and then one of the perched birds calls (sfx3d drops it when too far to hear)
  if ((cawT -= dt) <= 0) {
    cawT = rr(7, 20);
    const sat = crows.filter((c) => c.state === 'perch');
    if (sat.length) {
      const c = sat[Math.floor(rand() * sat.length)];
      sfx3d('caw', c.pos, rand() < 0.5 ? 1 : 2 + Math.floor(rand() * 2));
    }
  }
  for (const c of crows) {
    c.t += dt;
    const dP = Math.hypot(c.pos.x - player.x, c.pos.z - player.z);
    if (c.state === 'perch') {
      if (dP < SCARE && Math.abs(player.y - c.pos.y) < 6) {
        scare(c, player);
        // the rest of the murder goes up with it, a beat later
        let n = 1;
        for (const o of crows)
          if (o !== c && o.state === 'perch' && o.pos.distanceTo(c.pos) < 9) {
            scare(o, player);
            o.t = -rr(0.05, 0.4);
            n++;
          }
        sfx3d('crowFlush', c.pos, n); // one burst of wings and alarm calls for the lot
        continue;
      }
      // look about, peck, the odd hop round on the spot
      if ((c.lookT -= dt) < 0) {
        c.lookT = rr(0.6, 2.8);
        c.look = rr(-1.2, 1.2);
        if (rand() < 0.25) c.hop = 1;
      }
      c.hop = Math.max(0, c.hop - dt * 4);
      if (c.hop > 0) c.yaw += dt * 3 * Math.sign(c.look || 1);
      c.pos.copy(c.perch).setY(c.perch.y + Math.sin(c.hop * Math.PI) * 0.06);
      c.pitch = Math.max(0, Math.sin(c.t * 0.9 + c.seed)) ** 8 * 0.6; // a peck now and then
      c.flap = Math.max(0, c.flap - dt * 3);
      c.bank = 0;
    } else {
      if (c.t < 0) continue; // still on the stone, about to go
      let flapK = 1;
      if (c.state === 'flee') {
        // burst up and away, then curve into a wide circle overhead
        c.vel.y = Math.max(c.vel.y - 3 * dt, 1.2);
        c.vel.multiplyScalar(1 + dt * 0.3).clampLength(0, 9);
        if (c.t > 2.2) {
          c.state = 'wheel';
          c.t = 0;
        }
      } else if (c.state === 'wheel') {
        // circle the graveyard on set wings, now and then flapping
        _v.subVectors(c.pos, c.center).setY(0);
        const r = _v.length() || 1;
        _a.set(-_v.z * c.dir, 0, _v.x * c.dir)
          .normalize()
          .multiplyScalar(7.5);
        _a.addScaledVector(_v, ((c.radius - r) / r) * 0.8);
        _a.y = (c.center.y + c.alt - c.pos.y) * 0.8;
        c.vel.lerp(_a, Math.min(1, dt * 1.5));
        flapK = Math.sin(c.t * 0.9 + c.seed) > 0.3 ? 1 : 0;
        const calm = Math.hypot(c.perch.x - player.x, c.perch.z - player.z) > CALM;
        if (calm && c.t > 7) {
          c.state = 'return';
          c.t = 0;
        }
      } else {
        // glide in to the perch, flare and land
        _v.subVectors(c.perch, c.pos);
        const d = _v.length();
        if (Math.hypot(c.perch.x - player.x, c.perch.z - player.z) < SCARE) {
          c.state = 'wheel';
          c.t = 0;
        }
        const sp = Math.min(7, 1 + d * 0.9);
        c.vel.lerp(_v.normalize().multiplyScalar(sp), Math.min(1, dt * 2.5));
        flapK = d < 2.5 ? 1 : 0.4;
        if (d < 0.12) {
          c.state = 'perch';
          c.pos.copy(c.perch);
          c.vel.set(0, 0, 0);
          c.t = 0;
          c.flap = 1;
        }
      }
      c.pos.addScaledVector(c.vel, dt);
      const hs = Math.hypot(c.vel.x, c.vel.z);
      if (hs > 0.3) {
        const want = Math.atan2(c.vel.x, c.vel.z);
        let d = want - c.yaw;
        d = Math.atan2(Math.sin(d), Math.cos(d));
        c.yaw += d * Math.min(1, dt * 6);
        c.bank += (THREE.MathUtils.clamp(-d * 1.5, -0.7, 0.7) - c.bank) * Math.min(1, dt * 4);
      }
      c.pitch +=
        (THREE.MathUtils.clamp(-Math.atan2(c.vel.y, Math.max(hs, 0.5)) * 0.6, -0.6, 0.5) - c.pitch) *
        Math.min(1, dt * 5);
      c.flap = flapK;
      c.look = 0;
    }
  }
  // write the instances
  crows.forEach((c, i) => {
    const flying = c.state !== 'perch' && c.t >= 0;
    _e.set(c.pitch, c.yaw, c.bank, 'YXZ');
    _q.setFromEuler(_e);
    _m.compose(c.pos, _q, _s);
    bodies!.setMatrixAt(i, _m);
    const beat = flying
      ? c.flap > 0.5
        ? Math.sin(c.t * c.flapRate + c.seed) * 0.9
        : 0.12 + Math.sin(c.t * 2 + c.seed) * 0.05
      : 0;
    for (let s = 0; s < 2; s++) {
      const sx = s ? -1 : 1;
      // folded along the back while perched (a half-open shrug as it lands); spread and beating in flight
      const fold = flying ? 0 : 1 - c.flap * 0.6;
      _e.set(0, sx * fold * 1.45, sx * (beat + fold * 0.25), 'YXZ');
      _q.setFromEuler(_e);
      _w.compose(_a.set(sx * 0.055, 0.17, 0.03), _q, _v.set(sx, 1, 1));
      wings!.setMatrixAt(i * 2 + s, _w.premultiply(_m));
    }
  });
  bodies.instanceMatrix.needsUpdate = true;
  wings.instanceMatrix.needsUpdate = true;
}
