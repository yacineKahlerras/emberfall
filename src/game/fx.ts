import * as THREE from 'three';
import { camera, scene, glowPointsMaterial, glowTexture } from '../core/engine';
import { range, rng } from '../core/math';
import { heightAt } from '../world/layout';
import { ui } from './ui';

// ---------- Particle pools ----------
interface P {
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  life: number;
  max: number;
  size: number;
  color: THREE.Color;
  gravity: number;
  spin: THREE.Vector3;
  rot: THREE.Euler;
  drag: number;
  floor: boolean;
  grow: boolean;
}

class Pool {
  mesh: THREE.InstancedMesh;
  items: P[] = [];
  private m = new THREE.Matrix4();
  private q = new THREE.Quaternion();
  private s = new THREE.Vector3();
  constructor(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    public max: number,
    shadows = false,
  ) {
    this.mesh = new THREE.InstancedMesh(geo, mat, max);
    this.mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    this.mesh.count = 0;
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = shadows;
    this.mesh.setColorAt(0, new THREE.Color());
    scene.add(this.mesh);
  }
  private free: P[] = [];
  spawn(p: Partial<P> & { pos: THREE.Vector3 }) {
    if (this.items.length >= this.max) this.free.push(this.items.shift()!);
    const life = p.life ?? 0.6;
    const o = this.free.pop() ?? {
      pos: new THREE.Vector3(),
      vel: new THREE.Vector3(),
      life: 0,
      max: 0,
      size: 0,
      color: new THREE.Color(),
      gravity: 0,
      spin: new THREE.Vector3(),
      rot: new THREE.Euler(),
      drag: 0,
      floor: false,
      grow: false,
    };
    o.pos.copy(p.pos);
    if (p.vel) o.vel.copy(p.vel);
    else o.vel.set(0, 0, 0);
    o.life = o.max = life;
    o.size = p.size ?? 0.1;
    if (p.color) o.color.copy(p.color);
    else o.color.setRGB(1, 1, 1);
    o.gravity = p.gravity ?? 0;
    if (p.spin) o.spin.copy(p.spin);
    else o.spin.set(range(-8, 8), range(-8, 8), range(-8, 8));
    o.rot.set(rng() * 6, rng() * 6, 0);
    o.drag = p.drag ?? 1.5;
    o.floor = p.floor ?? false;
    o.grow = p.grow ?? false;
    this.items.push(o);
  }
  update(dt: number) {
    let n = 0;
    for (let i = this.items.length - 1; i >= 0; i--) {
      const p = this.items[i];
      p.life -= dt;
      if (p.life <= 0) {
        this.free.push(p);
        this.items.splice(i, 1);
        continue;
      }
      p.vel.y -= p.gravity * dt;
      p.vel.multiplyScalar(Math.max(0, 1 - p.drag * dt));
      p.pos.addScaledVector(p.vel, dt);
      if (p.floor) {
        const g = heightAt(p.pos.x, p.pos.z) + p.size * 0.5;
        if (p.pos.y < g) {
          p.pos.y = g;
          p.vel.y *= -0.3;
          p.vel.x *= 0.6;
          p.vel.z *= 0.6;
          p.spin.multiplyScalar(0.6);
        }
      }
      p.rot.x += p.spin.x * dt;
      p.rot.y += p.spin.y * dt;
      p.rot.z += p.spin.z * dt;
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
const solidPool = new Pool(
  new THREE.DodecahedronGeometry(0.6, 0),
  new THREE.MeshStandardMaterial({ flatShading: true, roughness: 0.8 }),
  600,
  true,
);

const softPool = new Pool(
  new THREE.IcosahedronGeometry(1, 1),
  new THREE.MeshStandardMaterial({ roughness: 1, color: 0xffffff }),
  500,
);
const waterPool = new Pool(new THREE.SphereGeometry(1, 6, 4), new THREE.MeshBasicMaterial({ toneMapped: false }), 400);

const tmp = new THREE.Vector3();
const _v = new THREE.Vector3(),
  _v2 = new THREE.Vector3(),
  _v3 = new THREE.Vector3(),
  _c = new THREE.Color();
const TWINKLE = new THREE.Color(5, 4, 1.8);
const randDir = () => tmp.set(range(-1, 1), range(-1, 1), range(-1, 1)).normalize();

export const fx = {
  /** Bright sparks when steel hits. */
  sparks(pos: THREE.Vector3, color = new THREE.Color(5, 3, 1.2), n = 18, speed = 9) {
    for (let i = 0; i < n; i++) {
      glowPool.spawn({
        pos,
        vel: randDir()
          .clone()
          .multiplyScalar(range(0.3, 1) * speed)
          .add(new THREE.Vector3(0, 2, 0)),
        life: range(0.2, 0.45),
        size: range(0.04, 0.09),
        color,
        gravity: 18,
        drag: 3,
      });
    }
  },
  /** Soft puff (slime splat, magic). */
  burst(pos: THREE.Vector3, color: THREE.Color, n = 24, speed = 5, size = 0.18, gravity = 6) {
    for (let i = 0; i < n; i++) {
      glowPool.spawn({
        pos,
        vel: randDir()
          .clone()
          .multiplyScalar(range(0.2, 1) * speed)
          .add(new THREE.Vector3(0, speed * 0.4, 0)),
        life: range(0.4, 0.9),
        size: range(size * 0.5, size),
        color,
        gravity,
        drag: 2.5,
      });
    }
  },
  /** Chunks that bounce on the ground (bones, wood, rock). */
  debris(pos: THREE.Vector3, color: THREE.Color, n = 10, speed = 6, size = 0.2) {
    for (let i = 0; i < n; i++) {
      const c = color.clone().multiplyScalar(range(0.75, 1.15));
      solidPool.spawn({
        pos: pos.clone().add(randDir().clone().multiplyScalar(0.3)),
        vel: randDir()
          .clone()
          .multiplyScalar(range(0.4, 1) * speed)
          .add(new THREE.Vector3(0, speed * 0.6, 0)),
        life: range(1.5, 2.5),
        size: range(size * 0.5, size),
        color: c,
        gravity: 22,
        drag: 0.4,
        floor: true,
      });
    }
  },
  dust(pos: THREE.Vector3, n = 6, color = new THREE.Color(0.55, 0.48, 0.38)) {
    for (let i = 0; i < n; i++) {
      solidPool.spawn({
        pos: pos.clone().add(new THREE.Vector3(range(-0.3, 0.3), 0.05, range(-0.3, 0.3))),
        vel: new THREE.Vector3(range(-1.5, 1.5), range(0.5, 1.5), range(-1.5, 1.5)),
        life: range(0.4, 0.7),
        size: range(0.1, 0.22),
        color,
        gravity: -0.5,
        drag: 3,
        spin: new THREE.Vector3(1, 1, 1),
      });
    }
  },
  ember(pos: THREE.Vector3) {
    glowPool.spawn({
      pos: pos.clone().add(new THREE.Vector3(range(-0.2, 0.2), 0, range(-0.2, 0.2))),
      vel: new THREE.Vector3(range(-0.3, 0.3), range(1, 2.5), range(-0.3, 0.3)),
      life: range(0.8, 1.8),
      size: range(0.025, 0.05),
      color: new THREE.Color(4, 1.6, 0.4),
      gravity: -0.5,
      drag: 0.5,
    });
  },
  /** Chimney smoke: soft puffs that grow, drift with the wind and fade. */
  smoke(pos: THREE.Vector3) {
    const g = range(0.78, 0.92);
    softPool.spawn({
      pos: pos.clone().add(new THREE.Vector3(range(-0.15, 0.15), 0, range(-0.15, 0.15))),
      vel: new THREE.Vector3(range(0.3, 0.7), range(0.8, 1.3), range(-0.2, 0.2)),
      life: range(2.5, 3.5),
      size: range(0.18, 0.3),
      color: new THREE.Color(g, g, g * 1.02),
      gravity: -0.05,
      drag: 0.15,
      spin: new THREE.Vector3(0.2, 0.3, 0.1),
      grow: true,
    });
  },
  /** Fountain droplets arcing out of the spout. */
  /** Small splash/mist off a water surface. */
  splash(pos: THREE.Vector3) {
    const a = rng() * Math.PI * 2,
      sp = range(0.3, 0.9);
    waterPool.spawn({
      pos,
      vel: new THREE.Vector3(Math.cos(a) * sp, range(0.8, 2), Math.sin(a) * sp),
      life: range(0.35, 0.6),
      size: range(0.03, 0.06),
      color: new THREE.Color(1.3, 1.7, 2),
      gravity: 9,
      drag: 0.4,
    });
  },
  water(pos: THREE.Vector3) {
    const a = rng() * Math.PI * 2,
      sp = range(1.2, 1.8);
    waterPool.spawn({
      pos,
      vel: new THREE.Vector3(Math.cos(a) * sp, range(2.5, 3.5), Math.sin(a) * sp),
      life: 0.9,
      size: range(0.04, 0.07),
      color: new THREE.Color(1.1, 1.6, 2.2),
      gravity: 9,
      drag: 0.1,
    });
  },
  /** Licking flames: bright cores that rise, shrink and cool from yellow to deep red. */
  fire(pos: THREE.Vector3, n = 3, spread = 0.2, size = 0.16, color = FIRE) {
    for (let i = 0; i < n; i++) {
      const c = color[Math.floor(rng() * color.length)];
      glowPool.spawn({
        pos: pos
          .clone()
          .add(new THREE.Vector3(range(-spread, spread), range(-spread, spread) * 0.5, range(-spread, spread))),
        vel: new THREE.Vector3(range(-0.5, 0.5), range(1.2, 2.8), range(-0.5, 0.5)),
        life: range(0.2, 0.45),
        size: range(size * 0.4, size * 0.8),
        color: c,
        gravity: -2,
        drag: 2,
      });
    }
  },
  /** Fireball impact: flash, flames, embers, smoke, a ring of heat. */
  explosion(pos: THREE.Vector3, radius = 3, color = FIRE) {
    flashLight(pos, color[1], radius * 4, 0.35);
    for (let i = 0; i < 22 + radius * 6; i++) {
      const d = randDir().clone();
      glowPool.spawn({
        pos: pos.clone().addScaledVector(d, rng() * 0.4),
        vel: d.multiplyScalar(range(0.3, 1) * radius * 3).add(new THREE.Vector3(0, radius, 0)),
        life: range(0.25, 0.6),
        size: range(0.08, 0.2) * (0.6 + radius * 0.12),
        color: color[Math.floor(rng() * color.length)],
        gravity: -1,
        drag: 4,
      });
    }
    for (let i = 0; i < 14; i++)
      glowPool.spawn({
        pos,
        vel: randDir()
          .clone()
          .multiplyScalar(range(4, 10))
          .add(new THREE.Vector3(0, 5, 0)),
        life: range(0.6, 1.2),
        size: range(0.03, 0.06),
        color: new THREE.Color(5, 2.4, 0.6),
        gravity: 12,
        drag: 1,
      });
    // smoke: kept small and quick (the puffs are opaque, so big ones read as boulders up close)
    for (let i = 0; i < 5; i++)
      softPool.spawn({
        pos: _v2.copy(pos).add(_v3.set(range(-0.5, 0.5), range(0.2, 0.8), range(-0.5, 0.5))),
        vel: _v.set(range(-1.2, 1.2), range(1.6, 3), range(-1.2, 1.2)),
        life: range(0.6, 0.9),
        size: range(0.16, 0.26) * (0.6 + radius * 0.12),
        color: _c.setRGB(0.3, 0.27, 0.25),
        gravity: -0.3,
        drag: 1.4,
        grow: true,
      });
    shockwave(pos, radius * 1.2, color[0].clone().multiplyScalar(0.8));
  },
  /** Dissolving corpse: an ember or a flake of ash lifting off a body. */
  ash(pos: THREE.Vector3, hot: THREE.Color, size = 1) {
    if (rng() < 0.6) {
      glowPool.spawn({
        pos,
        vel: _v.set(range(-0.4, 0.4), range(1.2, 2.6), range(-0.4, 0.4)),
        life: range(0.7, 1.4),
        size: range(0.025, 0.055) * size,
        color: hot,
        gravity: -1.2,
        drag: 0.8,
      });
    } else {
      const g = range(0.12, 0.22);
      solidPool.spawn({
        pos,
        vel: _v.set(range(-0.5, 0.5), range(0.6, 1.6), range(-0.5, 0.5)),
        life: range(0.8, 1.4),
        size: range(0.04, 0.08) * size,
        color: _c.setRGB(g, g * 0.95, g * 0.9),
        gravity: -0.6,
        drag: 1.2,
        spin: _v2.set(range(-6, 6), range(-6, 6), range(-6, 6)),
      });
    }
  },
  /** The last of a crumbling body: a low ring of embers and a flurry of ash flakes. */
  ashPuff(pos: THREE.Vector3, hot: THREE.Color, n = 6, size = 1) {
    for (let i = 0; i < n * 3; i++) {
      const a = rng() * Math.PI * 2,
        sp = range(0.8, 2.4) * size;
      glowPool.spawn({
        pos,
        vel: _v.set(Math.cos(a) * sp, range(0.6, 2.2), Math.sin(a) * sp),
        life: range(0.5, 1.1),
        size: range(0.03, 0.06) * size,
        color: hot,
        gravity: -0.8,
        drag: 2.5,
      });
    }
    for (let i = 0; i < n * 2; i++) {
      const g = range(0.1, 0.2);
      solidPool.spawn({
        pos: _v2.copy(pos).add(_v.set(range(-0.4, 0.4) * size, range(0, 0.3), range(-0.4, 0.4) * size)),
        vel: _v.set(range(-0.8, 0.8), range(0.8, 2), range(-0.8, 0.8)),
        life: range(0.8, 1.4),
        size: range(0.04, 0.08) * size,
        color: _c.setRGB(g, g * 0.95, g * 0.9),
        gravity: -0.4,
        drag: 1.5,
      });
    }
  },
  /** Faint streak left behind a fast projectile. */
  streak(pos: THREE.Vector3, color: THREE.Color, size = 0.03, life = 0.16) {
    glowPool.spawn({ pos, life, size, color, drag: 0, spin: _v2.set(0, 0, 0) });
  },
  /** A single twinkle (coins on the ground, loot). */
  twinkle(pos: THREE.Vector3, color = TWINKLE) {
    glowPool.spawn({ pos, vel: _v.set(0, 0.4, 0), life: 0.35, size: 0.05, color, drag: 2, spin: _v2.set(0, 0, 0) });
  },
  heal(pos: THREE.Vector3) {
    for (let i = 0; i < 40; i++) {
      const a = rng() * Math.PI * 2;
      glowPool.spawn({
        pos: pos.clone().add(new THREE.Vector3(Math.cos(a) * 0.8, range(0, 1.8), Math.sin(a) * 0.8)),
        vel: new THREE.Vector3(0, range(1, 3), 0),
        life: range(0.6, 1.2),
        size: range(0.05, 0.1),
        color: new THREE.Color(1, 4, 2),
        drag: 1,
      });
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
    updateGlints(dt);
    updateKick(dt);
  },
};

export const FIRE = [
  new THREE.Color(2.6, 1.3, 0.35),
  new THREE.Color(2.2, 0.75, 0.15),
  new THREE.Color(1.6, 0.4, 0.08),
  new THREE.Color(3, 2.1, 0.9),
];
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
  slot.peak = intensity * 1.6 * feel.flashScale;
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

// ---------- Ground telegraphs: a disc fills up behind a bright leading edge, then flashes as the attack lands ----------
const teleGeo = new THREE.CircleGeometry(1, 40).rotateX(-Math.PI / 2);
const teleRing = new THREE.RingGeometry(0.94, 1, 48).rotateX(-Math.PI / 2);
const teleEdge = new THREE.RingGeometry(0.9, 1, 48).rotateX(-Math.PI / 2);
interface Tele {
  g: THREE.Group;
  base: THREE.Mesh;
  ring: THREE.Mesh;
  fill: THREE.Mesh;
  edge: THREE.Mesh;
  life: number;
  max: number;
  radius: number;
}
const teles: Tele[] = [];
const TELE_FLASH = 0.16;
export function telegraph(pos: THREE.Vector3, radius: number, time: number, color = new THREE.Color(2.4, 0.35, 0.15)) {
  const mk = (geo: THREE.BufferGeometry, op: number) =>
    new THREE.Mesh(
      geo,
      new THREE.MeshBasicMaterial({
        color,
        transparent: true,
        opacity: op,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        toneMapped: false,
        polygonOffset: true,
        polygonOffsetFactor: -4,
      }),
    );
  const g = new THREE.Group();
  const base = mk(teleGeo, 0.12),
    ring = mk(teleRing, 0.7),
    fill = mk(teleGeo, 0.28),
    edge = mk(teleEdge, 0.9);
  (edge.material as THREE.MeshBasicMaterial).color = color.clone().multiplyScalar(1.6);
  g.add(base, ring, fill, edge);
  g.position.set(pos.x, heightAt(pos.x, pos.z) + 0.12, pos.z);
  g.scale.setScalar(radius);
  fill.scale.setScalar(0.01);
  edge.scale.setScalar(0.01);
  scene.add(g);
  teles.push({ g, base, ring, fill, edge, life: time, max: time, radius });
}
const op = (m: THREE.Mesh, v: number) => {
  (m.material as THREE.MeshBasicMaterial).opacity = v;
};
function updateTeles(dt: number) {
  for (let i = teles.length - 1; i >= 0; i--) {
    const t = teles[i];
    t.life -= dt;
    if (t.life > 0) {
      const k = 1 - t.life / t.max;
      const e = 1 - (1 - k) * (1 - k) * 0.15; // nearly linear, eases into the edge
      t.fill.scale.setScalar(Math.max(0.01, k * e));
      t.edge.scale.setScalar(Math.max(0.01, k * e));
      // the outline beats faster as the moment nears
      const beat = 0.5 + 0.5 * Math.sin((t.max - t.life) * (8 + k * k * 30));
      op(t.ring, 0.5 + beat * 0.4 * k);
      op(t.edge, 0.5 + k * 0.5);
    } else {
      // the strike: the whole disc flashes and fades out
      const f = Math.max(0, 1 + t.life / TELE_FLASH);
      t.fill.scale.setScalar(1);
      t.edge.visible = false;
      op(t.fill, 0.3 * f);
      op(t.base, 0.12 * f);
      op(t.ring, f);
      t.g.scale.setScalar(t.radius * (1 + (1 - f) * 0.08));
    }
    if (t.life <= -TELE_FLASH) {
      scene.remove(t.g);
      t.g.traverse((o) => {
        if ((o as THREE.Mesh).isMesh) ((o as THREE.Mesh).material as THREE.Material).dispose();
      });
      teles.splice(i, 1);
    }
  }
}

// ---------- Glints: a star flare on a weapon or eyes, a beat before the blow lands ----------
function starTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 64, 0, 64, 64, 26);
  grd.addColorStop(0, 'rgba(255,255,255,1)');
  grd.addColorStop(0.35, 'rgba(255,255,255,0.5)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  // four long thin rays, two short diagonal ones
  g.globalCompositeOperation = 'lighter';
  const ray = (ang: number, len: number, w: number) => {
    g.save();
    g.translate(64, 64);
    g.rotate(ang);
    const lg = g.createLinearGradient(0, -len, 0, len);
    lg.addColorStop(0, 'rgba(255,255,255,0)');
    lg.addColorStop(0.5, 'rgba(255,255,255,1)');
    lg.addColorStop(1, 'rgba(255,255,255,0)');
    g.fillStyle = lg;
    g.beginPath();
    g.moveTo(0, -len);
    g.lineTo(w, 0);
    g.lineTo(0, len);
    g.lineTo(-w, 0);
    g.closePath();
    g.fill();
    g.restore();
  };
  ray(0, 62, 4);
  ray(Math.PI / 2, 62, 4);
  ray(Math.PI / 4, 30, 3);
  ray(-Math.PI / 4, 30, 3);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
const starTex = starTexture();
/** Colour-blind palette shape cue for "get away": a bold warning triangle with a bang, so it never reads as the parry star. */
function warnTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const g = c.getContext('2d')!;
  const grd = g.createRadialGradient(64, 70, 0, 64, 70, 40);
  grd.addColorStop(0, 'rgba(255,255,255,0.55)');
  grd.addColorStop(1, 'rgba(255,255,255,0)');
  g.fillStyle = grd;
  g.fillRect(0, 0, 128, 128);
  g.strokeStyle = 'white';
  g.fillStyle = 'white';
  g.lineJoin = 'round';
  g.lineWidth = 10;
  g.beginPath();
  g.moveTo(64, 14);
  g.lineTo(116, 106);
  g.lineTo(12, 106);
  g.closePath();
  g.stroke();
  g.fillRect(58, 44, 12, 36);
  g.beginPath();
  g.arc(64, 92, 7, 0, Math.PI * 2);
  g.fill();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}
let warnTex: THREE.CanvasTexture | null = null;
const glints = Array.from({ length: 12 }, () => {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: starTex,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
      toneMapped: false,
      transparent: true,
    }),
  );
  s.renderOrder = 20;
  s.visible = false;
  scene.add(s);
  return { s, life: 0, max: 1, size: 1, follow: null as THREE.Object3D | null, spin: 1 };
});
export const GLINT = new THREE.Color(3.2, 2.6, 1.6);
export const GLINT_RED = new THREE.Color(4, 0.5, 0.25);
/**
 * Accessibility: the enemy cue colours. 'classic' is gold (parry it) / red (get away); 'blueorange' is
 * blue / orange, safe for red-green colour blindness, and the unblockable cue becomes a warning triangle.
 * enemies.ts reads feel.glintParry / feel.glintDanger.
 */
export type GlintPalette = 'classic' | 'blueorange';
let glintPalette: GlintPalette = 'classic';
export function setGlintPalette(p: GlintPalette) {
  glintPalette = p;
  if (p === 'blueorange') {
    feel.glintParry.setRGB(0.22, 0.75, 2.8);
    feel.glintDanger.setRGB(2.8, 0.85, 0.04);
  } else {
    feel.glintParry.copy(GLINT);
    feel.glintDanger.copy(GLINT_RED);
  }
}
/** Flare a star at `pos` (or riding on `follow`): the parry cue before an enemy blow. */
export function glint(
  pos: THREE.Vector3,
  color = GLINT,
  size = 1.1,
  life = 0.32,
  follow: THREE.Object3D | null = null,
) {
  const g = glints.reduce((a, b) => (a.life < b.life ? a : b));
  g.s.position.copy(pos);
  g.s.material.color.copy(color);
  const warn = glintPalette === 'blueorange' && color === feel.glintDanger;
  g.s.material.map = warn ? (warnTex ??= warnTexture()) : starTex;
  g.s.visible = true;
  g.life = g.max = life;
  g.size = size;
  g.follow = follow;
  g.spin = warn ? 0 : rng() < 0.5 ? 1 : -1;
}
function updateGlints(dt: number) {
  for (const g of glints) {
    if (g.life <= 0) continue;
    g.life -= dt;
    if (g.life <= 0) {
      g.s.visible = false;
      g.follow = null;
      continue;
    }
    const u = 1 - g.life / g.max;
    // snap open, hang, shrink away
    const k = u < 0.2 ? u / 0.2 : 1 - ((u - 0.2) / 0.8) ** 2;
    g.s.scale.setScalar(g.size * (0.2 + k * (1 + (u < 0.3 ? (0.3 - u) * 1.5 : 0))));
    g.s.material.rotation = u * 1.2 * g.spin;
    g.s.material.opacity = Math.min(1, k * 1.4) * (0.4 + 0.6 * feel.flashScale);
    if (g.follow) g.follow.getWorldPosition(g.s.position);
  }
}

// ---------- Glow sprites (fireball halos) ----------
export function glowSprite(color: THREE.Color, size: number) {
  const s = new THREE.Sprite(
    new THREE.SpriteMaterial({
      map: glowTexture,
      color,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      toneMapped: false,
      transparent: true,
    }),
  );
  s.scale.setScalar(size);
  return s;
}

// ---------- Shockwave rings ----------
const rings: { mesh: THREE.Mesh; life: number; max: number; radius: number }[] = [];
export function shockwave(pos: THREE.Vector3, radius: number, color = new THREE.Color(3, 1.6, 0.6)) {
  const mesh = new THREE.Mesh(
    new THREE.RingGeometry(0.85, 1, 48),
    new THREE.MeshBasicMaterial({
      color,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      side: THREE.DoubleSide,
      toneMapped: false,
    }),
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
      const a = i * 2,
        b = a + 1,
        c = a + 2,
        d = a + 3;
      idx.push(a, b, c, b, d, c);
    }
    this.geo.setIndex(idx);
    this.mesh = new THREE.Mesh(
      this.geo,
      new THREE.MeshBasicMaterial({
        vertexColors: true,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
        side: THREE.DoubleSide,
        toneMapped: false,
      }),
    );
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
      if (!p) {
        pos.setXYZ(i * 2, 0, -999, 0);
        pos.setXYZ(i * 2 + 1, 0, -999, 0);
        continue;
      }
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
// Pop in with an overshoot, drift up and sideways, fade. Crits are larger, gold and shake.
// Numbers spawned on top of each other stack upward instead of overlapping.
type NumKind = 'hit' | 'crit' | 'hurt' | 'heal' | 'info' | 'gold' | 'xp' | 'alert';
interface Num {
  el: HTMLDivElement;
  pos: THREE.Vector3;
  life: number;
  max: number;
  vy: number;
  dx: number;
  ox: number;
  big: number;
  kind: NumKind;
  born: number;
  key: unknown;
  sum: number;
}
const numbers: Num[] = [];
const numPool: HTMLDivElement[] = [];
const layer = document.getElementById('numbers')!;
let numClock = 0,
  fanSide = 1;
const NUM_LIFE: Record<NumKind, number> = {
  hit: 0.9,
  crit: 1.2,
  hurt: 1,
  heal: 1.1,
  info: 1.1,
  gold: 1.3,
  xp: 1.3,
  alert: 0.8,
};
/**
 * Pop a floating number or word. Pass `key` (the creature hit) to merge rapid hits on the
 * same target into one growing number instead of a pile.
 */
export function damageNumber(pos: THREE.Vector3, text: string, kind: NumKind = 'hit', key: unknown = null) {
  const val = parseInt(text, 10);
  // big words ("LEVEL UP", "Emberblade acquired!", a boss's name) get their own screen lane
  // under the banner instead of floating into the compass, the banner or a prompt
  if (kind === 'crit' && Number.isNaN(val)) {
    ui.callout(text);
    return;
  }
  if (key && (kind === 'hit' || kind === 'crit') && !Number.isNaN(val)) {
    for (const n of numbers) {
      if (n.key !== key || numClock - n.born > 0.45 || n.life < n.max - 0.45) continue;
      n.sum += val;
      if (kind === 'crit' && n.kind !== 'crit') {
        n.kind = 'crit';
        n.big = 1;
        n.el.className = 'dmg crit';
      }
      n.el.textContent = n.kind === 'crit' ? `${n.sum}!` : `${n.sum}`;
      n.born = numClock; // re-pop
      n.life = n.max;
      n.vy = Math.max(n.vy, 1.2);
      return;
    }
  }
  const el = numPool.pop() ?? document.createElement('div');
  el.className = `dmg ${kind}`;
  el.textContent = text;
  el.style.display = 'none';
  if (!el.parentNode) layer.appendChild(el);
  const p = pos.clone();
  const number = kind === 'hit' || kind === 'crit' || kind === 'hurt';
  if (number) p.add(_v.set(range(-0.3, 0.3), 0, range(-0.3, 0.3)));
  // stack above any fresh number in the same spot
  for (const n of numbers) {
    if (
      numClock - n.born < 0.4 &&
      Math.abs(n.pos.x - p.x) < 0.9 &&
      Math.abs(n.pos.z - p.z) < 0.9 &&
      Math.abs(n.pos.y - p.y) < 0.4
    )
      p.y = n.pos.y + 0.42;
  }
  const life = NUM_LIFE[kind];
  // hits fan out to alternating sides so a flurry reads as a spray, not a stack
  fanSide = -fanSide;
  const big = kind === 'crit' || kind === 'alert' ? 1 : 0;
  numbers.push({
    el,
    pos: p,
    life,
    max: life,
    vy: number ? 1.9 : kind === 'alert' ? 0.5 : 1.2,
    dx: number ? fanSide * range(25, 60) : 0,
    ox: 0,
    big,
    kind,
    born: numClock,
    key,
    sum: Number.isNaN(val) ? 0 : val,
  });
}
const proj = new THREE.Vector3();
function updateNumbers(dt: number) {
  numClock += dt;
  for (let i = numbers.length - 1; i >= 0; i--) {
    const n = numbers[i];
    n.life -= dt;
    n.pos.y += n.vy * dt;
    n.vy *= Math.max(0, 1 - 3.2 * dt);
    n.ox += n.dx * dt;
    n.dx *= Math.max(0, 1 - 4 * dt);
    if (n.life <= 0) {
      n.el.style.display = 'none';
      numPool.push(n.el);
      numbers.splice(i, 1);
      continue;
    }
    proj.copy(n.pos).project(camera);
    if (proj.z > 1) {
      n.el.style.display = 'none';
      continue;
    }
    n.el.style.display = 'block';
    const age = Math.min(n.max - n.life, numClock - n.born);
    // overshoot pop: 0 -> 1.45 -> 1 within ~0.18 s (crits punch harder and wobble)
    const a = Math.min(1, age / 0.18);
    let sc = a < 0.45 ? (a / 0.45) * (1.45 + n.big * 0.5) : 1 + (1 - (a - 0.45) / 0.55) * (0.45 + n.big * 0.5);
    if (n.life < 0.25) sc *= 0.75 + n.life;
    const shake = n.big && age < 0.3 ? Math.sin(age * 90) * 4 * (1 - age / 0.3) : 0;
    const x = (proj.x * 0.5 + 0.5) * innerWidth + n.ox + shake;
    const y = (-proj.y * 0.5 + 0.5) * innerHeight;
    n.el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${sc.toFixed(3)})`;
    n.el.style.opacity = String(Math.min(1, n.life * 3.5).toFixed(2));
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
    if (x - c.x > 20) x -= 40;
    if (x - c.x < -20) x += 40;
    if (z - c.z > 20) z -= 40;
    if (z - c.z < -20) z += 40;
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
  /** Accessibility: scales every screen shake and camera kick (0 = off). */
  shakeScale: 1,
  /** Accessibility: scales flash lights and hit flashes (0 = off). */
  flashScale: 1,
  addShake(a: number) {
    this.shake = Math.min(1.2, this.shake + a * this.shakeScale);
  },
  freeze(sec: number) {
    this.hitStop = Math.max(this.hitStop, sec);
  },
  /** Slow motion (time scale) for a moment: the last foe of a fight falling. */
  slowT: 0,
  slowmo(sec: number) {
    this.slowT = Math.max(this.slowT, sec);
  },
  /** Directional camera impulse: a short spring offset (metres) along `dir`. Read `kickOffset` in the camera. */
  kickOffset: new THREE.Vector3(),
  kickVel: new THREE.Vector3(),
  kick(dir: THREE.Vector3, amount: number) {
    this.kickVel.addScaledVector(dir, amount * 3.2 * this.shakeScale);
  },
  /** Enemy attack cues (see setGlintPalette): a blow you can block or parry, and one you must dodge. */
  glintParry: GLINT.clone(),
  glintDanger: GLINT_RED.clone(),
};
/** Underdamped spring back to rest: punches out along the hit, settles in ~0.25 s. */
function updateKick(dt: number) {
  const o = feel.kickOffset,
    v = feel.kickVel;
  const h = Math.min(dt, 1 / 30);
  v.addScaledVector(o, -260 * h).multiplyScalar(Math.max(0, 1 - 22 * h));
  o.addScaledVector(v, h);
  if (o.lengthSq() < 1e-8 && v.lengthSq() < 1e-6) {
    o.set(0, 0, 0);
    v.set(0, 0, 0);
  }
}
