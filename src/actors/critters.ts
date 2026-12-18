import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { scene } from '../core/engine';
import { RAPIER, world } from '../core/physics';
import { angleDelta, damp, range, rng } from '../core/math';
import { game } from '../game/state';
import { heightAt } from '../world/layout';

// Shared materials keep animals cheap.
const mat = (color: number, rough = 0.8) => new THREE.MeshStandardMaterial({ color, roughness: rough });
const M = {
  white: mat(0xf4f1ea), wool: mat(0xf1ece0, 1), dark: mat(0x2b2622), brown: mat(0x8a5a35), tan: mat(0xb58a5a),
  orange: mat(0xe8952c), red: mat(0xd2392b), pink: mat(0xe8a8a0), black: mat(0x1a1a1a, 0.4), deer: mat(0x9a6a40), cream: mat(0xeadcc0),
  grey: mat(0x55504a), beak: mat(0xf2b134),
  ginger: mat(0xd9822b), stripe: mat(0x9a5218), pigPink: mat(0xf0a8a0), pigDark: mat(0xc87870),
  goat: mat(0xe8e0d0), horn: mat(0x8a7a60), horse: mat(0x6a4028), mane: mat(0x2a1a10), saddle: mat(0x8e1f2b),
  fox: mat(0xd8692a), squirrel: mat(0xa8582a), sqBelly: mat(0xe8d0a8),
  rabbit: mat(0xb8a088), duckG: mat(0x2f7a4a, 0.4), duckB: mat(0x8a6a4a), pigeon: mat(0x8a8f9a), pigeonN: mat(0x4a7a7a, 0.4),
};

function part(parent: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number, sx = 1, sy = 1, sz = 1, rx = 0) {
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.set(x, y, z);
  mesh.scale.set(sx, sy, sz);
  mesh.rotation.x = rx;
  mesh.castShadow = true;
  parent.add(mesh);
  return mesh;
}
const sph = (r: number) => new THREE.SphereGeometry(r, 12, 10);
const cap = (r: number, l: number) => new THREE.CapsuleGeometry(r, l, 3, 8);

type Species = 'chicken' | 'sheep' | 'cow' | 'dog' | 'deer' | 'cat' | 'pig' | 'goat' | 'horse' | 'rabbit' | 'duck' | 'pigeon' | 'squirrel' | 'fox';
interface Spec { speed: number; run: number; flee: number; legLen: number; graze: boolean }
const SPECS: Record<Species, Spec> = {
  chicken: { speed: 0.9, run: 4.5, flee: 3, legLen: 0.18, graze: true },
  sheep: { speed: 0.8, run: 3.5, flee: 3.5, legLen: 0.3, graze: true },
  cow: { speed: 0.7, run: 2.5, flee: 0, legLen: 0.45, graze: true },
  dog: { speed: 2.2, run: 6.5, flee: 0, legLen: 0.25, graze: false },
  deer: { speed: 1.2, run: 9, flee: 13, legLen: 0.55, graze: true },
  cat: { speed: 0.8, run: 4.5, flee: 2.2, legLen: 0.15, graze: false },
  pig: { speed: 0.6, run: 2.6, flee: 0, legLen: 0.2, graze: true },
  goat: { speed: 0.8, run: 3.5, flee: 3, legLen: 0.35, graze: true },
  horse: { speed: 1.1, run: 5, flee: 0, legLen: 0.8, graze: true },
  rabbit: { speed: 1.2, run: 7, flee: 7, legLen: 0.1, graze: true },
  duck: { speed: 0.5, run: 1.8, flee: 4, legLen: 0.1, graze: false },
  pigeon: { speed: 0.5, run: 7, flee: 3.5, legLen: 0.08, graze: true },
  squirrel: { speed: 3.2, run: 7.5, flee: 5, legLen: 0.06, graze: true },
  fox: { speed: 1.6, run: 8.5, flee: 9, legLen: 0.22, graze: false },
};

/** Solid body (half extents x, y, z) for animals big enough to bump into. */
const BODY: Partial<Record<Species, [number, number, number]>> = {
  sheep: [0.3, 0.42, 0.5], cow: [0.42, 0.72, 0.85], deer: [0.25, 0.65, 0.6], pig: [0.3, 0.32, 0.45], goat: [0.22, 0.45, 0.45], horse: [0.34, 0.95, 1.0],
};

class Critter {
  root = new THREE.Group();
  body = new THREE.Group();
  head = new THREE.Group();
  legs: THREE.Object3D[] = [];
  tail: THREE.Object3D | null = null;
  pos: THREE.Vector3;
  yaw = rng() * Math.PI * 2;
  private target: THREE.Vector3 | null = null;
  private wait = range(0, 3);
  private phase = rng() * 10;
  private graze = 0;
  private spec: Spec;
  private t = rng() * 10;
  wings: THREE.Object3D[] = [];
  private flight = 0; // pigeons: 0 on the ground, >0 airborne
  private landAt: THREE.Vector3 | null = null;

  private rb: RAPIER.RigidBody | null = null;
  private hy = 0;

  constructor(public kind: Species, x: number, z: number, private home: { x: number; z: number; r: number }) {
    this.spec = SPECS[kind];
    this.pos = new THREE.Vector3(x, heightAt(x, z), z);
    this.root.add(this.body);
    this.build();
    scene.add(this.root);
    // tiny animals don't need to cast shadows (they double the draw calls)
    if (['chicken', 'cat', 'rabbit', 'duck', 'pigeon', 'squirrel'].includes(kind)) this.root.traverse((o) => { o.castShadow = false; });
    const b = BODY[kind];
    if (b) {
      this.hy = b[1];
      this.rb = world.createRigidBody(RAPIER.RigidBodyDesc.kinematicPositionBased().setTranslation(x, this.pos.y + b[1], z));
      world.createCollider(RAPIER.ColliderDesc.cuboid(b[0], b[1], b[2]), this.rb);
    }
  }

  private quadLegs(x: number, z: number, y: number, r: number, len: number, m: THREE.Material, hoof?: THREE.Material) {
    for (const [sx, sz] of [[-1, 1], [1, 1], [-1, -1], [1, -1]]) {
      const pivot = new THREE.Group();
      pivot.position.set(sx * x, y, sz * z);
      part(pivot, cap(r, len), m, 0, -len / 2 - r * 0.5, 0);
      if (hoof) part(pivot, sph(r * 1.1), hoof, 0, -len - r * 0.6, 0.02, 1, 0.6, 1.2);
      this.body.add(pivot);
      this.legs.push(pivot);
    }
  }

  private build() {
    const b = this.body, h = this.head;
    switch (this.kind) {
      case 'chicken': {
        part(b, sph(0.16), M.white, 0, 0.3, 0, 1, 0.95, 1.25);
        part(b, new THREE.ConeGeometry(0.1, 0.2, 6), M.white, 0, 0.42, -0.2, 1, 1, 1, -0.6);
        for (const sx of [-1, 1]) part(b, sph(0.09), M.cream, sx * 0.14, 0.32, 0, 0.4, 0.8, 1.3);
        h.position.set(0, 0.45, 0.15);
        part(h, sph(0.09), M.white, 0, 0, 0);
        part(h, new THREE.ConeGeometry(0.035, 0.09, 5), M.beak, 0, -0.01, 0.1, 1, 1, 1, Math.PI / 2);
        part(h, sph(0.04), M.red, 0, 0.09, 0.02, 0.6, 1, 1.4);
        part(h, sph(0.025), M.red, 0, -0.06, 0.07);
        for (const sx of [-1, 1]) part(h, sph(0.015), M.black, sx * 0.06, 0.02, 0.06);
        b.add(h);
        for (const sx of [-1, 1]) {
          const leg = new THREE.Group();
          leg.position.set(sx * 0.06, 0.2, 0);
          part(leg, new THREE.CylinderGeometry(0.015, 0.015, 0.2, 4), M.orange, 0, -0.1, 0);
          part(leg, new THREE.BoxGeometry(0.06, 0.015, 0.08), M.orange, 0, -0.2, 0.02);
          b.add(leg);
          this.legs.push(leg);
        }
        break;
      }
      case 'sheep': {
        // fluffy body from overlapping puffs
        for (const [x, y, z, r] of [[0, 0.62, 0, 0.32], [0, 0.66, 0.22, 0.26], [0, 0.66, -0.22, 0.27], [0.15, 0.72, 0, 0.22], [-0.15, 0.72, 0, 0.22], [0, 0.82, 0.05, 0.2]]) {
          part(b, sph(r), M.wool, x, y, z);
        }
        h.position.set(0, 0.75, 0.45);
        part(h, sph(0.13), M.dark, 0, 0, 0.05, 0.85, 0.9, 1.25);
        part(h, sph(0.12), M.wool, 0, 0.1, -0.02, 1, 0.7, 1);
        for (const sx of [-1, 1]) {
          part(h, sph(0.06), M.dark, sx * 0.14, 0.03, -0.02, 1.4, 0.5, 0.8);
          part(h, sph(0.02), M.white, sx * 0.07, 0.04, 0.17);
        }
        b.add(h);
        this.quadLegs(0.13, 0.2, 0.42, 0.05, 0.3, M.dark);
        break;
      }
      case 'cow': {
        part(b, cap(0.38, 0.7), M.white, 0, 1.05, 0, 1, 1, 1, Math.PI / 2);
        for (const [x, y, z, s] of [[0.25, 1.2, 0.2, 0.22], [-0.3, 1.05, -0.25, 0.25], [0.2, 0.95, -0.4, 0.18], [-0.1, 1.35, 0.35, 0.16]]) {
          part(b, sph(s), M.black, x, y, z, 0.6, 1, 1.2);
        }
        part(b, sph(0.14), M.pink, 0, 0.72, -0.2, 1.2, 0.8, 1);
        h.position.set(0, 1.3, 0.72);
        part(h, sph(0.22), M.white, 0, 0, 0.05, 0.9, 0.95, 1.2);
        part(h, sph(0.15), M.pink, 0, -0.08, 0.27, 1.1, 0.75, 0.8);
        for (const sx of [-1, 1]) {
          part(h, new THREE.ConeGeometry(0.04, 0.22, 6), M.cream, sx * 0.17, 0.18, -0.02, 1, 1, 1, 0).rotation.z = -sx * 0.9;
          part(h, sph(0.07), M.white, sx * 0.24, 0.05, -0.05, 1.5, 0.5, 0.8);
          part(h, sph(0.03), M.black, sx * 0.11, 0.06, 0.22);
        }
        b.add(h);
        this.quadLegs(0.22, 0.4, 0.8, 0.08, 0.45, M.white, M.dark);
        this.tail = new THREE.Group();
        this.tail.position.set(0, 1.15, -0.72);
        part(this.tail, cap(0.025, 0.5), M.white, 0, -0.28, 0);
        b.add(this.tail);
        break;
      }
      case 'dog': {
        part(b, cap(0.16, 0.42), M.tan, 0, 0.5, 0, 1, 1, 1, Math.PI / 2);
        part(b, sph(0.13), M.cream, 0, 0.45, 0.22, 1, 0.9, 1);
        h.position.set(0, 0.72, 0.38);
        part(h, sph(0.15), M.tan, 0, 0, 0);
        part(h, sph(0.09), M.cream, 0, -0.04, 0.14, 0.9, 0.75, 1.2);
        part(h, sph(0.035), M.black, 0, -0.01, 0.25);
        for (const sx of [-1, 1]) {
          part(h, sph(0.07), M.brown, sx * 0.13, 0.04, -0.03, 0.5, 1.3, 0.9).rotation.z = sx * 0.4;
          part(h, sph(0.025), M.black, sx * 0.06, 0.05, 0.13);
        }
        b.add(h);
        this.quadLegs(0.09, 0.18, 0.4, 0.045, 0.28, M.tan, M.cream);
        this.tail = new THREE.Group();
        this.tail.position.set(0, 0.6, -0.36);
        part(this.tail, cap(0.03, 0.22), M.tan, 0, 0.12, 0);
        this.tail.rotation.x = -0.7;
        b.add(this.tail);
        break;
      }
      case 'deer': {
        part(b, cap(0.2, 0.6), M.deer, 0, 1.05, 0, 1, 1.05, 1, Math.PI / 2);
        part(b, sph(0.16), M.cream, 0, 0.96, 0.05, 0.9, 0.7, 2.2);
        part(b, sph(0.08), M.white, 0, 1.15, -0.5);
        const neck = new THREE.Group();
        neck.position.set(0, 1.15, 0.38);
        part(neck, cap(0.09, 0.35), M.deer, 0, 0.2, 0.05, 1, 1, 1, 0.35);
        b.add(neck);
        h.position.set(0, 1.55, 0.55);
        part(h, sph(0.12), M.deer, 0, 0, 0, 0.85, 0.9, 1.3);
        part(h, sph(0.03), M.black, 0, -0.02, 0.17);
        const stag = rng() < 0.6;
        for (const sx of [-1, 1]) {
          part(h, sph(0.06), M.deer, sx * 0.12, 0.1, -0.04, 0.5, 1.4, 0.7).rotation.z = sx * 0.5;
          part(h, sph(0.022), M.black, sx * 0.07, 0.04, 0.09);
          if (stag) {
            const antler = part(h, cap(0.015, 0.3), M.cream, sx * 0.06, 0.25, -0.02);
            antler.rotation.z = -sx * 0.4;
            const tine = part(h, cap(0.012, 0.14), M.cream, sx * 0.13, 0.33, 0.04);
            tine.rotation.set(0.6, 0, -sx * 0.9);
          }
        }
        b.add(h);
        this.quadLegs(0.12, 0.3, 0.92, 0.035, 0.58, M.deer, M.dark);
        break;
      }
      case 'squirrel': {
        // compact body, big curled bushy tail, ear tufts
        part(b, sph(0.075), M.squirrel, 0, 0.11, 0, 0.9, 0.95, 1.35);
        part(b, sph(0.05), M.sqBelly, 0, 0.09, 0.04, 0.8, 0.8, 1.2);
        h.position.set(0, 0.17, 0.09);
        part(h, sph(0.05), M.squirrel, 0, 0, 0, 0.95, 0.9, 1.1);
        part(h, sph(0.025), M.sqBelly, 0, -0.015, 0.04);
        part(h, sph(0.009), M.black, 0, 0.0, 0.065);
        for (const sx of [-1, 1]) {
          part(h, sph(0.011), M.black, sx * 0.03, 0.015, 0.035);
          part(h, new THREE.ConeGeometry(0.014, 0.04, 4), M.squirrel, sx * 0.025, 0.05, -0.01);
        }
        b.add(h);
        this.quadLegs(0.035, 0.05, 0.07, 0.014, 0.04, M.squirrel);
        this.tail = new THREE.Group();
        this.tail.position.set(0, 0.12, -0.09);
        for (let i = 0; i < 5; i++) {
          const a = (i / 4) * 2.4;
          part(this.tail, sph(0.045 + i * 0.006), M.squirrel, 0, Math.sin(a) * 0.12 + 0.02, -Math.cos(a) * 0.06 + 0.03 * i * 0.2 - 0.02, 0.8, 1.1, 0.9);
        }
        b.add(this.tail);
        break;
      }
      case 'fox': {
        part(b, cap(0.1, 0.32), M.fox, 0, 0.34, 0, 1, 1, 1, Math.PI / 2);
        part(b, sph(0.09), M.white, 0, 0.29, 0.16, 0.9, 0.9, 1);
        h.position.set(0, 0.47, 0.28);
        part(h, sph(0.095), M.fox, 0, 0, 0, 1.05, 0.9, 1);
        part(h, new THREE.ConeGeometry(0.05, 0.14, 6), M.fox, 0, -0.02, 0.12, 1, 1, 1, Math.PI / 2);
        part(h, sph(0.045), M.white, 0, -0.04, 0.08, 1.2, 0.6, 1.4);
        part(h, sph(0.018), M.black, 0, -0.015, 0.19);
        for (const sx of [-1, 1]) {
          part(h, new THREE.ConeGeometry(0.04, 0.1, 4), M.fox, sx * 0.055, 0.1, -0.02);
          part(h, new THREE.ConeGeometry(0.02, 0.05, 4), M.black, sx * 0.055, 0.14, -0.015);
          part(h, sph(0.014), M.black, sx * 0.045, 0.025, 0.07);
        }
        b.add(h);
        // black socks
        this.quadLegs(0.06, 0.15, 0.27, 0.03, 0.2, M.fox, M.black);
        this.tail = new THREE.Group();
        this.tail.position.set(0, 0.36, -0.24);
        part(this.tail, cap(0.07, 0.24), M.fox, 0, -0.05, -0.14, 1, 1, 1, -1.1);
        part(this.tail, sph(0.06), M.white, 0, -0.14, -0.3, 1, 1, 1.2);
        b.add(this.tail);
        break;
      }
      case 'cat': {
        const fur = rng() < 0.5 ? M.ginger : M.dark;
        part(b, cap(0.09, 0.26), fur, 0, 0.26, 0, 1, 1, 1, Math.PI / 2);
        h.position.set(0, 0.38, 0.22);
        part(h, sph(0.09), fur, 0, 0, 0, 1, 0.9, 0.95);
        part(h, sph(0.04), M.cream, 0, -0.03, 0.07, 1.2, 0.8, 0.8);
        for (const sx of [-1, 1]) {
          part(h, new THREE.ConeGeometry(0.035, 0.08, 4), fur, sx * 0.05, 0.08, -0.01);
          part(h, sph(0.016), M.beak, sx * 0.035, 0.015, 0.075);
        }
        b.add(h);
        this.quadLegs(0.05, 0.11, 0.2, 0.025, 0.15, fur);
        this.tail = new THREE.Group();
        this.tail.position.set(0, 0.3, -0.2);
        part(this.tail, cap(0.02, 0.28), fur, 0, 0.15, -0.05, 1, 1, 1, -0.4);
        b.add(this.tail);
        break;
      }
      case 'pig': {
        part(b, sph(0.32), M.pigPink, 0, 0.42, 0, 0.9, 0.85, 1.35);
        h.position.set(0, 0.48, 0.42);
        part(h, sph(0.18), M.pigPink, 0, 0, 0);
        part(h, new THREE.CylinderGeometry(0.08, 0.09, 0.08, 10), M.pigDark, 0, -0.03, 0.17, 1, 1, 1, Math.PI / 2);
        for (const sx of [-1, 1]) {
          part(h, sph(0.06), M.pigPink, sx * 0.12, 0.14, 0, 0.9, 0.4, 1.2).rotation.z = sx * 0.5;
          part(h, sph(0.02), M.black, sx * 0.07, 0.05, 0.15);
        }
        b.add(h);
        this.quadLegs(0.14, 0.22, 0.26, 0.05, 0.14, M.pigPink, M.pigDark);
        this.tail = new THREE.Group();
        this.tail.position.set(0, 0.5, -0.42);
        part(this.tail, new THREE.TorusGeometry(0.04, 0.012, 5, 10), M.pigPink, 0, 0, -0.03);
        b.add(this.tail);
        break;
      }
      case 'goat': {
        part(b, cap(0.17, 0.4), M.goat, 0, 0.62, 0, 1, 1, 1, Math.PI / 2);
        h.position.set(0, 0.88, 0.36);
        part(h, sph(0.12), M.goat, 0, 0, 0.04, 0.8, 0.9, 1.3);
        part(h, cap(0.03, 0.08), M.goat, 0, -0.14, 0.08); // beard
        for (const sx of [-1, 1]) {
          part(h, cap(0.022, 0.18), M.horn, sx * 0.05, 0.14, -0.06, 1, 1, 1, -0.6);
          part(h, sph(0.05), M.goat, sx * 0.12, 0.02, -0.02, 1.4, 0.4, 0.8);
          part(h, sph(0.02), M.black, sx * 0.07, 0.04, 0.1);
        }
        b.add(h);
        this.quadLegs(0.1, 0.2, 0.5, 0.035, 0.38, M.goat, M.dark);
        break;
      }
      case 'horse': {
        const coat = rng() < 0.5 ? M.horse : M.tan;
        part(b, cap(0.3, 0.9), coat, 0, 1.25, 0, 1, 1.05, 1, Math.PI / 2);
        part(b, new THREE.BoxGeometry(0.5, 0.08, 0.5), M.saddle, 0, 1.55, 0.02);
        const neck = new THREE.Group();
        neck.position.set(0, 1.35, 0.55);
        part(neck, cap(0.14, 0.55), coat, 0, 0.3, 0.12, 1, 1, 0.8, 0.55);
        part(neck, new THREE.BoxGeometry(0.05, 0.6, 0.12), M.mane, 0, 0.38, -0.02, 1, 1, 1, 0.55);
        b.add(neck);
        h.position.set(0, 1.95, 0.88);
        part(h, cap(0.11, 0.32), coat, 0, -0.05, 0.08, 1, 1, 1, Math.PI / 2 + 0.6);
        part(h, sph(0.09), M.dark, 0, -0.18, 0.25);
        for (const sx of [-1, 1]) {
          part(h, new THREE.ConeGeometry(0.035, 0.12, 5), coat, sx * 0.07, 0.12, -0.06);
          part(h, sph(0.025), M.black, sx * 0.09, 0.0, 0.05);
        }
        b.add(h);
        this.quadLegs(0.18, 0.5, 1.0, 0.06, 0.82, coat, M.dark);
        this.tail = new THREE.Group();
        this.tail.position.set(0, 1.4, -0.78);
        part(this.tail, cap(0.06, 0.55), M.mane, 0, -0.3, -0.06, 1, 1, 1, 0.25);
        b.add(this.tail);
        break;
      }
      case 'rabbit': {
        part(b, sph(0.13), M.rabbit, 0, 0.15, 0, 0.9, 0.85, 1.2);
        part(b, sph(0.05), M.white, 0, 0.18, -0.15);
        h.position.set(0, 0.25, 0.12);
        part(h, sph(0.08), M.rabbit, 0, 0, 0.02);
        for (const sx of [-1, 1]) {
          part(h, cap(0.025, 0.14), M.rabbit, sx * 0.035, 0.14, -0.03, 1, 1, 0.5, -0.2);
          part(h, sph(0.015), M.black, sx * 0.05, 0.02, 0.07);
        }
        b.add(h);
        this.quadLegs(0.06, 0.08, 0.1, 0.025, 0.05, M.rabbit);
        break;
      }
      case 'duck': {
        part(b, sph(0.14), M.duckB, 0, 0.1, 0, 0.9, 0.7, 1.3);
        part(b, sph(0.08), M.duckB, 0, 0.16, -0.15, 0.7, 0.6, 1);
        h.position.set(0, 0.26, 0.13);
        part(h, sph(0.07), rng() < 0.5 ? M.duckG : M.duckB, 0, 0, 0);
        part(h, new THREE.BoxGeometry(0.06, 0.02, 0.08), M.beak, 0, -0.01, 0.08);
        for (const sx of [-1, 1]) part(h, sph(0.012), M.black, sx * 0.045, 0.02, 0.04);
        b.add(h);
        break;
      }
      case 'pigeon': {
        part(b, sph(0.07), M.pigeon, 0, 0.1, 0, 0.85, 0.85, 1.4);
        part(b, sph(0.045), M.pigeonN, 0, 0.15, 0.06);
        part(b, new THREE.BoxGeometry(0.06, 0.015, 0.1), M.dark, 0, 0.11, -0.1, 1, 1, 1, -0.3);
        h.position.set(0, 0.19, 0.08);
        part(h, sph(0.035), M.pigeon, 0, 0, 0);
        part(h, new THREE.ConeGeometry(0.01, 0.03, 4), M.beak, 0, -0.005, 0.04, 1, 1, 1, Math.PI / 2);
        b.add(h);
        for (const sx of [-1, 1]) {
          const wing = new THREE.Group();
          wing.position.set(sx * 0.05, 0.13, 0);
          part(wing, new THREE.BoxGeometry(0.16, 0.01, 0.09), M.pigeon, sx * 0.08, 0, 0);
          wing.visible = false;
          b.add(wing);
          this.wings.push(wing);
        }
        for (const sx of [-1, 1]) {
          const leg = new THREE.Group();
          leg.position.set(sx * 0.025, 0.06, 0);
          part(leg, new THREE.CylinderGeometry(0.006, 0.006, 0.06, 4), M.pigDark, 0, -0.03, 0);
          b.add(leg);
          this.legs.push(leg);
        }
        break;
      }
    }
    this.root.traverse((o) => { o.castShadow = true; });
    mergeParts(this.root);
  }

  update(dt: number) {
    this.t += dt;
    const p = game.player.position;
    const toP = new THREE.Vector3(p.x - this.pos.x, 0, p.z - this.pos.z);
    const dist = toP.length();
    let speed = 0;
    let dir: THREE.Vector3 | null = null;

    if (this.kind === 'pigeon' && (this.flight > 0 || (dist < this.spec.flee && game.player.vel.length() > 2.5))) {
      // take off, circle over to a new spot in the square, and land
      if (!this.landAt) {
        const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * this.home.r;
        this.landAt = new THREE.Vector3(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
        this.flight = 0.01;
      }
      const d = this.landAt.clone().sub(this.pos).setY(0);
      const far = d.length();
      this.flight = far > 1 ? Math.min(1, this.flight + dt * 2) : Math.max(0, this.flight - dt * 1.5);
      if (far > 0.2) { dir = d.normalize(); speed = Math.min(this.spec.run, far * 2 + 1); }
      if (this.flight <= 0) { this.landAt = null; this.wait = range(1, 4); }
    } else if (this.spec.flee && dist < this.spec.flee) {
      dir = toP.clone().normalize().negate();
      speed = this.spec.run;
      this.graze = 0;
      this.target = null;
      this.wait = range(1, 3);
    } else if (this.kind === 'dog' && dist < 22 && dist > 2.5) {
      // the dog follows you around town
      dir = toP.clone().normalize();
      speed = dist > 6 ? this.spec.run : this.spec.speed;
    } else {
      if (this.wait > 0) {
        this.wait -= dt;
        if (this.spec.graze) this.graze = Math.min(1, this.graze + dt * 2);
      } else {
        this.graze = Math.max(0, this.graze - dt * 3);
        if (!this.target) {
          const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * this.home.r;
          this.target = new THREE.Vector3(this.home.x + Math.cos(a) * r, 0, this.home.z + Math.sin(a) * r);
        }
        const d = this.target.clone().sub(this.pos).setY(0);
        if (d.length() < 0.4) { this.target = null; this.wait = range(2, 6); }
        else { dir = d.normalize(); speed = this.spec.speed; }
      }
    }
    if (this.kind === 'dog' && dist <= 2.5) {
      this.yaw += angleDelta(this.yaw, Math.atan2(toP.x, toP.z)) * damp(5, dt);
    }

    if (dir && speed > 0 && this.rb && dist < 2.2 && toP.clone().normalize().dot(dir) > 0.3) { speed = 0; this.wait = range(1, 2); this.target = null; }
    if (dir && speed > 0) {
      this.yaw += angleDelta(this.yaw, Math.atan2(dir.x, dir.z)) * damp(speed > 3 ? 10 : 4, dt);
      const fwd = new THREE.Vector3(Math.sin(this.yaw), 0, Math.cos(this.yaw));
      this.pos.addScaledVector(fwd, speed * dt);
      // stay roughly in the home area
      const off = Math.hypot(this.pos.x - this.home.x, this.pos.z - this.home.z);
      if (off > this.home.r * 1.6) this.target = new THREE.Vector3(this.home.x, 0, this.home.z);
    }
    this.pos.y = heightAt(this.pos.x, this.pos.z);
    if (this.kind === 'duck') this.pos.y = Math.max(this.pos.y, -0.6) + Math.sin(this.t * 1.5) * 0.015; // floating
    if (this.kind === 'pigeon') this.pos.y += Math.sin(Math.min(1, this.flight) * Math.PI / 2) * 3.5;
    if (this.kind === 'rabbit' && speed > 0) this.pos.y += Math.abs(Math.sin(this.phase * 0.5)) * (speed > 3 ? 0.35 : 0.15);
    if (this.kind === 'squirrel' && speed > 0) this.pos.y += Math.abs(Math.sin(this.phase * 0.5)) * 0.12;

    // --- animation ---
    this.phase += dt * (speed > 0 ? 4 + speed * 2.2 : 0);
    const amp = speed > 0 ? Math.min(0.9, 0.35 + speed * 0.08) : 0;
    this.legs.forEach((leg, i) => {
      const off = this.legs.length === 2 ? i * Math.PI : [0, Math.PI, Math.PI, 0][i];
      leg.rotation.x = Math.sin(this.phase + off) * amp;
    });
    const bob = speed > 0 ? Math.abs(Math.sin(this.phase)) * 0.04 * (speed > 3 ? 2 : 1) : 0;
    this.body.position.y = bob;
    if (this.kind === 'chicken') {
      // peck peck
      const peck = this.graze > 0.5 ? Math.max(0, Math.sin(this.t * 9)) * 0.7 : 0;
      this.head.rotation.x = peck + (speed > 0 ? Math.sin(this.phase * 2) * 0.15 : 0);
      this.body.rotation.z = speed > 3 ? Math.sin(this.t * 30) * 0.1 : 0;
    } else {
      this.head.rotation.x = this.graze * 0.9 + Math.sin(this.t * 1.3) * 0.05;
    }
    if (this.wings.length) {
      const fly = this.flight > 0.02;
      for (const [i, w] of this.wings.entries()) {
        w.visible = fly;
        w.rotation.z = (i ? -1 : 1) * Math.sin(this.t * 28) * 0.9;
      }
      for (const l of this.legs) l.visible = !fly;
    }
    if (this.kind === 'cat' && speed === 0 && this.wait > 0) this.body.rotation.x = 0; // sitting still
    if (this.kind === 'squirrel') {
      // freeze and sit up on the haunches to look around, nibble between dashes
      const sitUp = speed === 0 && this.graze < 0.5 ? 1 : 0;
      this.body.rotation.x += (-0.95 * sitUp - this.body.rotation.x) * damp(10, dt);
      this.head.rotation.y = sitUp ? Math.sin(this.t * 2.3) * 0.7 * (Math.sin(this.t * 0.9) > 0 ? 1 : 0) : 0;
    }
    if (this.tail) {
      if (this.kind === 'dog') this.tail.rotation.z = Math.sin(this.t * (dist < 6 ? 18 : 6)) * 0.6;
      else if (this.kind === 'cat') this.tail.rotation.z = Math.sin(this.t * 1.7) * 0.5;
      else if (this.kind === 'squirrel') { this.tail.rotation.z = Math.sin(this.t * 3) * 0.12; this.tail.rotation.x = Math.sin(this.t * 7) * 0.08; }
      else if (this.kind === 'fox') { this.tail.rotation.z = Math.sin(this.t * 2.2) * 0.3; this.tail.rotation.x = speed > 3 ? 0.6 : 0; }
      else this.tail.rotation.z = Math.sin(this.t * (this.kind === 'horse' ? 3 : 2)) * 0.25;
    }
    this.root.position.copy(this.pos);
    this.root.rotation.y = this.yaw;
    if (this.rb) {
      this.rb.setNextKinematicTranslation({ x: this.pos.x, y: this.pos.y + this.hy, z: this.pos.z });
      const q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), this.yaw);
      this.rb.setNextKinematicRotation({ x: q.x, y: q.y, z: q.z, w: q.w });
    }
  }
}

/**
 * Merge the meshes hanging directly off each joint (body, head, a leg...) into
 * one mesh per material. An animal goes from ~25 draw calls to ~8.
 */
export function mergeParts(root: THREE.Object3D) {
  const groups: THREE.Object3D[] = [];
  root.traverse((o) => { if (!(o as THREE.Mesh).isMesh) groups.push(o); });
  for (const g of groups) {
    const byMat = new Map<THREE.Material, THREE.Mesh[]>();
    for (const c of g.children) {
      const m = c as THREE.Mesh;
      if (!m.isMesh || m.children.length) continue;
      const mat = m.material as THREE.Material;
      if (!byMat.has(mat)) byMat.set(mat, []);
      byMat.get(mat)!.push(m);
    }
    for (const [mat, list] of byMat) {
      if (list.length < 2) continue;
      const geos = list.map((m) => {
        m.updateMatrix();
        let geo = m.geometry.index ? m.geometry.toNonIndexed() : m.geometry.clone();
        for (const k of Object.keys(geo.attributes)) if (k !== 'position' && k !== 'normal') geo.deleteAttribute(k);
        geo = geo.applyMatrix4(m.matrix);
        return geo;
      });
      const merged = new THREE.Mesh(mergeGeometries(geos), mat);
      merged.castShadow = true;
      for (const m of list) g.remove(m);
      g.add(merged);
    }
  }
}

// ---------- Birds circling overhead ----------
class Flock {
  birds: { g: THREE.Group; wl: THREE.Object3D; wr: THREE.Object3D; off: number; r: number; h: number }[] = [];
  private t = rng() * 100;
  constructor(private cx: number, private cz: number, n: number, private radius: number, private height: number, private speed: number) {
    const body = cap(0.06, 0.2);
    // swept wing: wide at the shoulder, pointed at the tip
    const wing = new THREE.BufferGeometry();
    wing.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.09, 0, 0, -0.06, 0.24, 0.02, 0.02, 0.24, 0.02, 0.02, 0, 0, -0.06, 0.48, -0.01, -0.12], 3));
    wing.computeVertexNormals();
    const tail = new THREE.ConeGeometry(0.06, 0.14, 3).rotateX(-Math.PI / 2).scale(1, 0.2, 1);
    const wingMat = new THREE.MeshStandardMaterial({ color: 0x4a4540, side: THREE.DoubleSide, roughness: 0.8 });
    for (let i = 0; i < n; i++) {
      const g = new THREE.Group();
      part(g, body, M.grey, 0, 0, 0, 1, 1, 1, Math.PI / 2);
      part(g, sph(0.05), M.grey, 0, 0.02, 0.14);
      part(g, tail, M.grey, 0, 0, -0.2);
      const wl = new THREE.Group(), wr = new THREE.Group();
      part(wl, wing, wingMat, 0, 0, 0);
      part(wr, wing, wingMat, 0, 0, 0).scale.x = -1;
      g.add(wl, wr);
      mergeParts(g);
      g.traverse((o) => { o.castShadow = false; });
      scene.add(g);
      this.birds.push({ g, wl, wr, off: (i / n) * 1.2 + rng() * 0.3, r: radius + range(-4, 4), h: Math.max(0, heightAt(cx, cz)) + height + range(-3, 3) });
    }
  }
  private shown = true;
  update(dt: number) {
    this.t += dt;
    const p = game.player.position;
    const near = Math.abs(this.cx - p.x) < 140 && Math.abs(this.cz - p.z) < 140;
    if (near !== this.shown) {
      this.shown = near;
      for (const b of this.birds) { if (near) scene.add(b.g); else b.g.removeFromParent(); }
    }
    if (!near) return;
    for (const b of this.birds) {
      const a = this.t * this.speed + b.off;
      const x = this.cx + Math.cos(a) * b.r, z = this.cz + Math.sin(a) * b.r;
      b.g.position.set(x, b.h + Math.sin(a * 3) * 1.2, z);
      const sg = Math.sign(this.speed);
      b.g.rotation.y = Math.atan2(-Math.sin(a) * sg, Math.cos(a) * sg);
      b.g.rotation.z = -0.25;
      const burst = Math.sin(this.t * 0.6 + b.off * 5) > 0.1 ? 1 : 0.12;
      const flap = Math.sin(this.t * 11 + b.off * 7) * burst + (1 - burst) * 0.1;
      b.wl.rotation.z = flap * 0.6;
      b.wr.rotation.z = -flap * 0.6;
    }
  }
}

const critters: Critter[] = [];
const flocks: Flock[] = [];

export function spawnCritters() {
  const add = (kind: Species, n: number, home: { x: number; z: number; r: number }) => {
    for (let i = 0; i < n; i++) {
      const a = rng() * Math.PI * 2, r = Math.sqrt(rng()) * home.r;
      critters.push(new Critter(kind, home.x + Math.cos(a) * r, home.z + Math.sin(a) * r, home));
    }
  };
  add('chicken', 6, { x: -10, z: 66, r: 5 }); // by the hay cart
  add('chicken', 5, { x: 30, z: 82, r: 6 }); // near the fields
  add('sheep', 9, { x: -42, z: 87, r: 10 }); // pasture
  add('cow', 3, { x: -42, z: 87, r: 8 });
  add('deer', 5, { x: -80, z: 30, r: 14 }); // edge of the western woods
  add('deer', 4, { x: 75, z: -30, r: 14 });
  flocks.push(new Flock(0, 55, 7, 30, 28, 0.12));
  flocks.push(new Flock(-95, -10, 9, 40, 34, -0.09));
  flocks.push(new Flock(0, -122, 6, 22, 38, 0.15));
  flocks.push(new Flock(-10, 62, 9, 18, 18, -0.16)); // swallows low over the town
  flocks.push(new Flock(92, 45, 6, 20, 16, 0.11)); // over the lake
  flocks.push(new Flock(40, 90, 8, 24, 20, 0.13)); // over the fields

  // more life in and around town
  add('cat', 3, { x: 0, z: 55, r: 28 });
  add('pigeon', 14, { x: 2, z: 58, r: 9 }); // pecking around the fountain square
  add('chicken', 4, { x: 22, z: 40, r: 4 });
  add('pig', 4, { x: -48, z: 70, r: 5 });
  add('goat', 4, { x: -34, z: 98, r: 7 });
  add('horse', 2, { x: 30, z: 27, r: 5 }); // grazing east of Brann's camp (Bramble stands by the camp)
  add('horse', 2, { x: -30, z: 80, r: 6 });
  add('rabbit', 6, { x: 45, z: 110, r: 18 });
  add('rabbit', 5, { x: -60, z: 40, r: 15 });
  add('duck', 7, { x: 92, z: 45, r: 14 }); // swimming on the lake
  add('deer', 4, { x: -110, z: -40, r: 16 });
  // the woods: squirrels darting between trunks, foxes on the prowl
  for (const [x, z] of [[-90, -5], [-120, 10], [-75, -35], [-105, -50], [-130, -15], [-85, 25], [95, -60], [120, -85], [85, -90], [115, -50]]) add('squirrel', 3, { x, z, r: 9 });
  add('fox', 2, { x: -95, z: 15, r: 22 });
  add('fox', 2, { x: -120, z: -45, r: 20 });
  add('fox', 2, { x: 100, z: -55, r: 18 });
  // the wider lands: Millbrook's livestock, game in the far woods and on the heath
  add('chicken', 6, { x: 14, z: 182, r: 6 });
  add('sheep', 8, { x: -14, z: 200, r: 10 });
  add('cow', 3, { x: 26, z: 202, r: 8 });
  add('goat', 3, { x: -6, z: 172, r: 5 });
  add('cat', 2, { x: 6, z: 188, r: 14 });
  add('deer', 5, { x: -92, z: 150, r: 16 }); // southern wood
  add('deer', 4, { x: -200, z: 20, r: 18 }); // western pines
  add('deer', 4, { x: 200, z: 40, r: 20 }); // east heath
  add('rabbit', 6, { x: 160, z: -40, r: 20 });
  add('rabbit', 5, { x: -60, z: 170, r: 16 });
  add('fox', 2, { x: -210, z: 70, r: 20 });
  add('squirrel', 3, { x: -100, z: 115, r: 9 });
  add('squirrel', 3, { x: -215, z: 35, r: 9 });
  flocks.push(new Flock(6, 188, 7, 26, 22, 0.12)); // swallows over Millbrook
  flocks.push(new Flock(-230, -40, 5, 30, 40, -0.1)); // crows circling the Old Watch
  flocks.push(new Flock(220, 0, 6, 34, 30, 0.08)); // over the heath
  spawnButterflies();
}

// ---------- Butterflies fluttering over meadows and gardens ----------
const BUTTERFLIES = 120;
let bfly: THREE.InstancedMesh | null = null;
const bstate: { home: THREE.Vector3; ph: number; sp: number; far: boolean }[] = [];
function spawnButterflies() {
  const wing = new THREE.CircleGeometry(0.07, 6).scale(1, 0.8, 1).translate(0.07, 0, 0).rotateX(-Math.PI / 2);
  bfly = new THREE.InstancedMesh(wing, new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), BUTTERFLIES * 2);
  bfly.frustumCulled = false;
  const colors = [0xffd23a, 0xff7a3a, 0xf4f4ff, 0x7ab8ff, 0xff8ad0];
  const spots: [number, number, number][] = [[0, 55, 30], [40, 95, 25], [-45, 85, 18], [30, 10, 40], [-60, 30, 30], [80, 20, 25], [6, 190, 30], [-60, 165, 25], [190, 20, 30]];
  for (let i = 0; i < BUTTERFLIES; i++) {
    const [x, z, r] = spots[i % spots.length];
    const a = rng() * 6.28, d = Math.sqrt(rng()) * r;
    bstate.push({ home: new THREE.Vector3(x + Math.cos(a) * d, 0, z + Math.sin(a) * d), ph: rng() * 100, sp: range(0.6, 1.2), far: false });
    const c = new THREE.Color(colors[i % colors.length]);
    bfly.setColorAt(i * 2, c);
    bfly.setColorAt(i * 2 + 1, c);
  }
  scene.add(bfly);
}
const _m = new THREE.Matrix4(), _q = new THREE.Quaternion(), _e = new THREE.Euler(), _v = new THREE.Vector3(), _s = new THREE.Vector3(1, 1, 1);
const _zero = new THREE.Matrix4().makeScale(0, 0, 0);
function updateButterflies(t: number, p: THREE.Vector3) {
  if (!bfly) return;
  for (let i = 0; i < bstate.length; i++) {
    const b = bstate[i];
    // only the ones near the player flutter (and cost anything); the rest fold away
    const far = Math.abs(b.home.x - p.x) > 75 || Math.abs(b.home.z - p.z) > 75;
    if (far) {
      if (!b.far) { b.far = true; bfly.setMatrixAt(i * 2, _zero); bfly.setMatrixAt(i * 2 + 1, _zero); }
      continue;
    }
    b.far = false;
    const k = t * b.sp + b.ph;
    const x = b.home.x + Math.sin(k * 0.7) * 2.5 + Math.sin(k * 1.9) * 0.6;
    const z = b.home.z + Math.cos(k * 0.5) * 2.5 + Math.cos(k * 2.3) * 0.6;
    const y = heightAt(x, z) + 0.7 + Math.sin(k * 3.1) * 0.35 + Math.abs(Math.sin(k * 7)) * 0.1;
    const yaw = Math.atan2(Math.cos(k * 0.7) * 0.7, -Math.sin(k * 0.5) * 0.5);
    const flap = Math.sin(t * 22 + b.ph) * 1.1;
    for (const side of [0, 1]) {
      _e.set(0, yaw, side ? Math.PI - flap : flap, 'YXZ');
      _q.setFromEuler(_e);
      _m.compose(_v.set(x, y, z), _q, _s);
      bfly.setMatrixAt(i * 2 + side, _m);
    }
  }
  bfly.instanceMatrix.needsUpdate = true;
}

export function updateCritters(dt: number) {
  const p = game.player.position;
  for (const c of critters) {
    // skip far-away animals: no one is watching
    const far = Math.abs(c.pos.x - p.x) > 58 || Math.abs(c.pos.z - p.z) > 58;
    if (far) { if (c.root.parent) c.root.removeFromParent(); continue; }
    if (!c.root.parent) scene.add(c.root);
    c.update(dt);
  }
  for (const f of flocks) f.update(dt);
  updateButterflies(game.time, p);
}
