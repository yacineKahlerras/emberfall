import * as THREE from 'three';
import { camera, scene, glowPointsMaterial, glowTexture } from '../core/engine';
import { range, rng } from '../core/math';
import { heightAt } from '../world/layout';

// ---------- Particle pools ----------
interface P { pos: THREE.Vector3; vel: THREE.Vector3; life: number; max: number; size: number; color: THREE.Color; gravity: number; spin: THREE.Vector3; rot: THREE.Euler; drag: number; floor: boolean; grow: boolean }

class Pool {
  mesh: THREE.InstancedMesh;
  items: P[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  constructor(geo: THREE.BufferGeometry, mat: THREE.Material, public max: number, shadows = false) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadows;
    this.mesh.setColorAt(0, new THREE.Color());
    scene.add(this.mesh);
  }
  spawn(p: Partial<P> & { pos: THREE.Vector3 }) {
    if (this.items.length >= this.max) this.items.shift();
    const life = p.life ?? 0.6;
    this.items.push({
      pos: p.pos.clone(), vel: p.vel?.clone() ?? new THREE.Vector3(), life, max: life, size: p.size ?? 0.1,
      color: p.color?.clone() ?? new THREE.Color(1, 1, 1), gravity: p.gravity ?? 0,
      spin: p.spin ?? new THREE.Vector3(range(-8, 8), range(-8, 8), range(-8, 8)), rot: new THREE.Euler(rng() * 6, rng() * 6, 0),
      drag: p.drag ?? 1.5, floor: p.floor ?? false, grow: p.grow ?? false,
    });
  }
  update(dt: number) {
    let n = 0;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.life -= dt;
      if (p.life <= 0) { this.items.splice(i, 1); continue; }
      p.vel.y -= p.gravity * dt;
      p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.pos.addScaledVector(p.vel, dt);
      if (p.floor) {
        const g = heightAt(p.pos.x, p.pos.z) + p.size * 0.5;
        if (p.pos.y < g) { p.pos.y = g; p.vel.y *= -0.3; p.vel.x *= 0.6; p.vel.z *= 0.6; p.spin.multiplyScalar(0.6); }
      }
      p.rot.x += p.spin.x * dt; p.rot.y += p.spin.y * dt; p.rot.z += p.spin.z * dt;
    }
    for (const p of this.items) {
      const k = p.life / p.max;
      const sc = p.size * (p.grow ? (1 + (1 - k) * 3) * Math.min(1, k * 4) : p.floor ? Math.min(1, k * 3) : k);
      this.q.setFromEuler(p.rot);
      this.s.set(sc, sc, sc);
      this.m.compose(p.pos, this.q, this.s);
      this.mesh.setMatrixAt(n, this.m);
      this.mesh.setColorAt(n, p.color);
      n++;
    }
    this.mesh.count = n;
    this.mesh.instanceMatrix.needsUpdate = true;
    if (this.mesh.instanceColor) this.mesh.instanceColor.needsUpdate = true;
  }
}

const glowPool = new Pool(new THREE.OctahedronGeometry(1, 0), new THREE.MeshBasicMaterial({ toneMapped: false }), 1500);
const solidPool = new Pool(new THREE.DodecahedronGeometry(0.6, 0), new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.8 }), 600, true);

const softPool = new Pool(new THREE.IcosahedronGeometry(1, 1), new THREE.MeshStandardMaterial({ roughness: 1, color: 0xffffff }), 500);
const waterPool = new Pool(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshBasicMaterial({ toneMapped: false }), 400);

const tmp = new THREE.Vector3();
const randDir = () => tmp.set(range(-1, 1), range(-1, 1), range(-1, 1)).normalize();

export const fx = {
  /** Bright sparks when steel hits. */
  sparks(pos: THREE.Vector3, color = new THREE.Color(5, 3, 1.2), n = 18, speed = 9) {
    for (let i = 0; i < n; i++) {
      glowPool.spawn({ pos, vel: randDir().clone().multiplyScalar(range(0.3, 1) * speed).add(new THREE.Vector3(0, 2, 0)), life: range(0.2, 0.45), size: range(0.04, 0.09), color, gravity: 18, drag: 3 });
    }
  },
  /** Soft puff (slime splat, magic). */
  burst(pos: THREE.Vector3, color: THREE.Color, n = 24, speed = 5, size = 0.18, gravity = 6) {
    for (let i = 0; i < n; i++) {
      glowPool.spawn({ pos, vel: randDir().clone().multiplyScalar(range(0.2, 1) * speed).add(new THREE.Vector3(0, speed * 0.4, 0)), life: range(0.4, 0.9), size: range(size * 0.5, size), color, gravity, drag: 2.5 });
    }
  },
  /** Chunks that bounce on the ground (bones, wood, rock). */
  debris(pos: THREE.Vector3, color: THREE.Color, n = 10, speed = 6, size = 0.2) {
    for (let i = 0; i < n; i++) {
      const c = color.clone().multiplyScalar(range(0.75, 1.15));
      solidPool.spawn({ pos: pos.clone().add(randDir().clone().multiplyScalar(0.3)), vel: randDir().clone().multiplyScalar(range(0.4, 1) * speed).add(new THREE.Vector3(0, speed * 0.6, 0)), life: range(1.5, 2.5), size: range(size * 0.5, size), color: c, gravity: 22, drag: 0.4, floor: true });
    }
  },
  dust(pos: THREE.Vector3, n = 6, color = new THREE.Color(0.55, 0.48, 0.38)) {
    for (let i = 0; i < n; i++) {
      solidPool.spawn({ pos: pos.clone().add(new THREE.Vector3(range(-0.3, 0.3), 0.05, range(-0.3, 0.3))), vel: new THREE.Vector3(range(-1.5, 1.5), range(0.5, 1.5), range(-1.5, 1.5)), life: range(0.4, 0.7), size: range(0.1, 0.22), color, gravity: -0.5, drag: 3, spin: new THREE.Vector3(1, 1, 1) });
    }
  },
  ember(pos: THREE.Vector3) {
    glowPool.spawn({ pos: pos.clone().add(new THREE.Vector3(range(-0.2, 0.2), 0, range(-0.2, 0.2))), vel: new THREE.Vector3(range(-0.3, 0.3), range(1, 2.5), range(-0.3, 0.3)), life: range(0.8, 1.8), size: range(0.025, 0.05), color: new THREE.Color(4, 1.6, 0.4), gravity: -0.5, drag: 0.5 });
  },
  /** Chimney smoke: soft puffs that grow, drift with the wind and fade. */
  smoke(pos: THREE.Vector3) {
    const g = range(0.78, 0.92);
    softPool.spawn({ pos: pos.clone().add(new THREE.Vector3(range(-0.15, 0.15), 0, range(-0.15, 0.15))), vel: new THREE.Vector3(range(0.3, 0.7), range(0.8, 1.3), range(-0.2, 0.2)), life: range(2.5, 3.5), size: range(0.18, 0.3), color: new THREE.Color(g, g, g * 1.02), gravity: -0.05, drag: 0.15, spin: new THREE.Vector3(0.2, 0.3, 0.1), grow: true });
  },
  /** Fountain droplets arcing out of the spout. */
  /** Small splash/mist off a water surface. */
  splash(pos: THREE.Vector3) {
    const a = rng() * Math.PI * 2, sp = range(0.3, 0.9);
    waterPool.spawn({ pos, vel: new THREE.Vector3(Math.cos(a) * sp, range(0.8, 2), Math.sin(a) * sp), life: range(0.35, 0.6), size: range(0.03, 0.06), color: new THREE.Color(1.3, 1.7, 2), gravity: 9, drag: 0.4 });
  },
  water(pos: THREE.Vector3) {
    const a = rng() * Math.PI * 2, sp = range(1.2, 1.8);
    waterPool.spawn({ pos, vel: new THREE.Vector3(Math.cos(a) * sp, range(2.5, 3.5), Math.sin(a) * sp), life: 0.9, size: range(0.04, 0.07), color: new THREE.Color(1.1, 1.6, 2.2), gravity: 9, drag: 0.1 });
  },
  /** Licking flames: bright cores that rise, shrink and cool from yellow to deep red. */
  fire(pos: THREE.Vector3, n = 3, spread = 0.2, size = 0.16, color = FIRE) {
    for (let i = 0; i < n; i++) {
      const c = color[Math.floor(rng() * color.length)];
      glowPool.spawn({ pos: pos.clone().add(new THREE.Vector3(range(-spread, spread), range(-spread, spread) * 0.5, range(-spread, spread))), vel: new THREE.Vector3(range(-0.5, 0.5), range(1.2, 2.8), range(-0.5, 0.5)), life: range(0.2, 0.45), size: range(size * 0.4, size * 0.8), color: c, gravity: -2, drag: 2 });
    }
  },
  /** Fireball impact: flash, flames, embers, smoke, a ring of heat. */
  explosion(pos: THREE.Vector3, radius = 3, color = FIRE) {
    flashLight(pos, color[1], radius * 4, 0.35);
    for (let i = 0; i < 22 + radius * 6; i++) {
      const d = randDir().clone();
      glowPool.spawn({ pos: pos.clone().addScaledVector(d, rng() * 0.4), vel: d.multiplyScalar(range(0.3, 1) * radius * 3).add(new THREE.Vector3(0, radius, 0)), life: range(0.25, 0.6), size: range(0.08, 0.2) * (0.6 + radius * 0.12), color: color[Math.floor(rng() * color.length)], gravity: -1, drag: 4 });
    }
    for (let i = 0; i < 14; i++) glowPool.spawn({ pos, vel: randDir().clone().multiplyScalar(range(4, 10)).add(new THREE.Vector3(0, 5, 0)), life: range(0.6, 1.2), size: range(0.03, 0.06), color: new THREE.Color(5, 2.4, 0.6), gravity: 12, drag: 1 });
    for (let i = 0; i < 6; i++) softPool.spawn({ pos: pos.clone().add(new THREE.Vector3(range(-0.5, 0.5), range(0, 0.6), range(-0.5, 0.5))), vel: new THREE.Vector3(range(-1, 1), range(1, 2.4), range(-1, 1)), life: range(0.9, 1.5), size: range(0.3, 0.5) * (0.6 + radius * 0.15), color: new THREE.Color(0.22, 0.2, 0.19), gravity: -0.3, drag: 1.2, grow: true });
    shockwave(pos, radius * 1.2, color[0].clone().multiplyScalar(0.8));
  },
  heal(pos: THREE.Vector3) {
    for (let i = 0; i < 40; i++) {
      const a = rng() * Math.PI * 2;
      glowPool.spawn({ pos: pos.clone().add(new THREE.Vector3(Math.cos(a) * 0.8, range(0, 1.8), Math.sin(a) * 0.8)), vel: new THREE.Vector3(0, range(1, 3), 0), life: range(0.6, 1.2), size: range(0.05, 0.1), color: new THREE.Color(1, 4, 2), drag: 1 });
    }
  },
  update(dt: number) {
    glowPool.update(dt);
    solidPool.update(dt);
    softPool.update(dt);
    waterPool.update(dt);
    updateRings(dt);
    updateLights(dt);
    updateTeles(dt);
    updateNumbers(dt);
    updateMotes(dt);
  },
};

export const FIRE = [new THREE.Color(2.6, 1.3, 0.35), new THREE.Color(2.2, 0.75, 0.15), new THREE.Color(1.6, 0.4, 0.08), new THREE.Color(3, 2.1, 0.9)];
export const FROST = [new THREE.Color(0.6, 1.3, 2.5), new THREE.Color(0.4, 0.8, 2), new THREE.Color(1.5, 2, 3)];
export const VENOM = [new THREE.Color(0.8, 2, 0.3), new THREE.Color(0.4, 1.3, 0.15), new THREE.Color(1.3, 2.5, 0.5)];
export const ARCANE = [new THREE.Color(1.6, 0.6, 2.5), new THREE.Color(1, 0.3, 2), new THREE.Color(2.2, 1.3, 3)];

// ---------- Dynamic lights: a fixed pool (a changing light count would recompile every shader) ----------
const lights = Array.from({ length: 3 }, () => {
  const l = new THREE.PointLight(0xffffff, 0, 10, 2);
  scene.add(l);
  return { l, life: 0, max: 1, peak: 0, follow: null as THREE.Object3D | null };
});
export function flashLight(pos: THREE.Vector3, color: THREE.Color, intensity = 12, life = 0.3) {
  const slot = lights.reduce((a, b) => (a.life < b.life ? a : b));
  slot.l.position.copy(pos);
  slot.l.color.copy(color).multiplyScalar(1 / Math.max(color.r, color.g, color.b));
  slot.l.distance = Math.max(8, intensity * 1.2);
  slot.peak = intensity * 1.6;
  slot.life = slot.max = life;
  slot.follow = null;
}
/** A light that rides along with something (a fireball). Re-call every frame to keep it alive. */
export function carryLight(obj: THREE.Object3D, color: THREE.Color, intensity = 5) {
  let slot = lights.find((s) => s.follow === obj);
  if (!slot) {
    slot = lights.reduce((a, b) => (a.life < b.life ? a : b));
    if (slot.life > 0.05 && !slot.follow) return;
    slot.follow = obj;
  }
  slot.l.color.copy(color).multiplyScalar(1 / Math.max(color.r, color.g, color.b));
  slot.l.distance = 9;
  slot.peak = intensity * 1.6;
  slot.life = slot.max = 0.08;
  slot.l.position.copy(obj.position);
}
function updateLights(dt: number) {
  for (const s of lights) {
    s.life = Math.max(0, s.life - dt);
    if (s.life <= 0) s.follow = null;
    s.l.intensity = s.follow ? s.peak : s.peak * (s.life / s.max) ** 1.5;
  }
}

// ---------- Ground telegraphs: a disc fills up, then the attack lands ----------
const teleGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
const teleRing = new THREE.RingGeometry(0.94, 1, 48).rotateX(-Math.PI / 2);
const teles: { g: THREE.Group; fill: THREE.Mesh; life: number; max: number; radius: number }[] = [];
export function telegraph(pos: THREE.Vector3, radius: number, time: number, color = new THREE.Color(2.4, 0.35, 0.15)) {
  const mk = (geo: THREE.BufferGeometry, op: number) => new THREE.Mesh(geo, new THREE.MeshBasicMaterial({ color, transparent: true, opacity: op, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -4 }));
  const g = new THREE.Group();
  const base = mk(teleGeo, 0.12), ring = mk(teleRing, 0.7), fill = mk(teleGeo, 0.28);
  g.add(base, ring, fill);
  g.position.set(pos.x, heightAt(pos.x, pos.z) + 0.12, pos.z);
  g.scale.setScalar(radius);
  fill.scale.setScalar(0.01);
  scene.add(g);
  teles.push({ g, fill, life: time, max: time, radius });
}
function updateTeles(dt: number) {
  for (let i = teles.length - 1; i >= 0; i--) {
    const t = teles[i];
    t.life -= dt;
    const k = 1 - Math.max(0, t.life) / t.max;
    t.fill.scale.setScalar(Math.max(0.01, k));
    if (t.life <= 0) {
      scene.remove(t.g);
      t.g.traverse((o) => { if ((o as THREE.Mesh).isMesh) ((o as THREE.Mesh).material as THREE.Material).dispose(); });
      teles.splice(i, 1);
    }
  }
}

// ---------- Glow sprites (fireball halos) ----------
export function glowSprite(color: THREE.Color, size: number) {
  const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: glowTexture, color, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true }));
  s.scale.setScalar(size);
  return s;
}

// ---------- Shockwave rings ----------
const rings: { mesh: THREE.Mesh; life: number; max: number; radius: number }[] = [];
export function shockwave(pos: THREE.Vector3, radius: number, color = new THREE.Color(3, 1.6, 0.6)) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1, 48),
    new THREE.MeshBasicMaterial({ color, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }),
  );
  mesh.rotation.x = -Math.PI / 2;
  mesh.position.copy(pos).setY(heightAt(pos.x, pos.z) + 0.15);
  scene.add(mesh);
  rings.push({ mesh, life: 0.5, max: 0.5, radius });
}
function updateRings(dt: number) {
  for (let i = rings.length - 1; i >= 0; i--) {
    const r = rings[i];
    r.life -= dt;
    const k = 1 - r.life / r.max;
    r.mesh.scale.setScalar(0.5 + k * r.radius);
    (r.mesh.material as THREE.MeshBasicMaterial).opacity = (1 - k) * 0.9;
    if (r.life <= 0) {
      scene.remove(r.mesh);
      r.mesh.geometry.dispose();
      (r.mesh.material as THREE.Material).dispose();
      rings.splice(i, 1);
    }
  }
}

// ---------- Sword trail ----------
export class SwordTrail {
  private N = 16;
  private pts: { a: THREE.Vector3; b: THREE.Vector3; age: number }[] = [];
  private geo = new THREE.BufferGeometry();
  private mesh: THREE.Mesh;
  color = new THREE.Color(0.7, 1.1, 2.0);
  constructor() {
    const n = this.N * 2;
    this.geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(n * 3), 3));
    this.geo.setAttribute('color', new THREE.BufferAttribute(new Float32Array(n * 4), 4));
    const idx: number[] = [];
    for (let i = 0; i < this.N - 1; i++) {
      const a = i * 2, b = a + 1, c = a + 2, d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(this.geo, new THREE.MeshBasicMaterial({
      vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false,
    }));
    this.mesh.frustumCulled = false;
    scene.add(this.mesh);
  }
  update(dt: number, base: THREE.Vector3, tip: THREE.Vector3, active: boolean) {
    for (const p of this.pts) p.age += dt;
    if (active) this.pts.unshift({ a: base.clone(), b: tip.clone(), age: 0 });
    while (this.pts.length > this.N || (this.pts.length && this.pts[this.pts.length - 1].age > 0.14)) this.pts.pop();
    const pos = this.geo.attributes.position as THREE.BufferAttribute;
    const col = this.geo.attributes.color as THREE.BufferAttribute;
    for (let i = 0; i < this.N; i++) {
      const p = this.pts[Math.min(i, this.pts.length - 1)];
      if (!p) { pos.setXYZ(i * 2, 0, -999, 0); pos.setXYZ(i * 2 + 1, 0, -999, 0); continue; }
      pos.setXYZ(i * 2, p.a.x, p.a.y, p.a.z);
      pos.setXYZ(i * 2 + 1, p.b.x, p.b.y, p.b.z);
      const f = i < this.pts.length ? Math.max(0, 1 - p.age / 0.14) * (1 - i / this.N) : 0;
      col.setXYZW(i * 2, this.color.r * f * 0.2, this.color.g * f * 0.2, this.color.b * f * 0.2, f * 0.2);
      col.setXYZW(i * 2 + 1, this.color.r * f, this.color.g * f, this.color.b * f, f);
    }
    pos.needsUpdate = col.needsUpdate = true;
  }
}

// ---------- Floating damage numbers ----------
const numbers: { el: HTMLDivElement; pos: THREE.Vector3; life: number; vy: number }[] = [];
const layer = document.getElementById('numbers')!;
export function damageNumber(pos: THREE.Vector3, text: string, kind: 'hit' | 'crit' | 'hurt' | 'heal' | 'info' | 'gold' | 'xp' = 'hit') {
  const el = document.createElement('div');
  el.className = `dmg ${kind}`;
  el.textContent = text;
  layer.appendChild(el);
  numbers.push({ el, pos: pos.clone().add(new THREE.Vector3(range(-0.4, 0.4), 0, range(-0.4, 0.4))), life: 1, vy: 1.6 });
}
const proj = new THREE.Vector3();
function updateNumbers(dt: number) {
  for (let i = numbers.length - 1; i >= 0; i--) {
    const n = numbers[i];
    n.life -= dt;
    n.pos.y += n.vy * dt;
    n.vy *= 0.95;
    if (n.life <= 0) { n.el.remove(); numbers.splice(i, 1); continue; }
    proj.copy(n.pos).project(camera);
    const hidden = proj.z > 1;
    n.el.style.display = hidden ? 'none' : 'block';
    n.el.style.transform = `translate(-50%, -50%) translate(${(proj.x * 0.5 + 0.5) * innerWidth}px, ${(-proj.y * 0.5 + 0.5) * innerHeight}px) scale(${0.8 + Math.min(1, (1 - n.life) * 8) * 0.4})`;
    n.el.style.opacity = String(Math.min(1, n.life * 2.5));
  }
}

// ---------- Ambient floating motes around the camera ----------
const MOTES = 220;
const motePos = new Float32Array(MOTES * 3);
const moteGeo = new THREE.BufferGeometry().setAttribute('position', new THREE.BufferAttribute(motePos, 3));
const motes = new THREE.Points(moteGeo, glowPointsMaterial(new THREE.Color(1.4, 1.1, 0.7), 0.08, 6));
motes.frustumCulled = false;
scene.add(motes);
for (let i = 0; i < MOTES; i++) motePos.set([range(-20, 20), range(0, 8), range(-20, 20)], i * 3);
let moteT = 0;
function updateMotes(dt: number) {
  moteT += dt;
  const c = camera.position;
  for (let i = 0; i < MOTES; i++) {
    let x = motePos[i * 3] + Math.sin(moteT * 0.3 + i) * 0.004;
    let y = motePos[i * 3 + 1] + 0.12 * dt;
    let z = motePos[i * 3 + 2] + Math.cos(moteT * 0.2 + i) * 0.004;
    // wrap around the camera
    if (x - c.x > 20) x -= 40; if (x - c.x < -20) x += 40;
    if (z - c.z > 20) z -= 40; if (z - c.z < -20) z += 40;
    if (y - c.y > 8) y -= 12;
    if (y - c.y < -4) y += 12;
    motePos.set([x, y, z], i * 3);
  }
  moteGeo.attributes.position.needsUpdate = true;
}

// ---------- Screen shake & hit-stop ----------
export const feel = {
  shake: 0,
  hitStop: 0,
  addShake(a: number) { this.shake = Math.min(1.2, this.shake + a); },
  freeze(sec: number) { this.hitStop = Math.max(this.hitStop, sec); },
  /** Slow motion (time scale) for a moment: the last foe of a fight falling. */
  slowT: 0,
  slowmo(sec: number) { this.slowT = Math.max(this.slowT, sec); },
};
