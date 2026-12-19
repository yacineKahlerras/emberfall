/** The trap corridor: pressure plates that arm bands of floor spikes, hurting the player and enemies alike. */
import * as THREE from 'three';
import { hdr } from '../../core/batch';
import { sfx } from '../../core/audio';
import { eruptSpikes } from '../../actors/enemies';
import { fx, telegraph, feel } from '../../game/fx';
import { game } from '../../game/state';
import { rand, rr, skull, bonePile, sconce } from './kit';
import { TRAP } from './plan';
import { S, B, root } from './shared';
import { vaultedCorridor } from './masonry';
import { fire } from './light-pool';

/** Pressure plates in the trap corridor: each arms a band of spikes across the whole floor. */
interface Band {
  z: number;
  state: 'idle' | 'armed' | 'cool';
  t: number;
  plates: THREE.Mesh[];
}
const bands: Band[] = [];
const plateMat = new THREE.MeshStandardMaterial({ color: 0x6e675c, roughness: 0.85 });
const plateGlyph = new THREE.MeshBasicMaterial({ color: hdr(0xff5a20, 0.35), toneMapped: false });

export function buildTraps() {
  const R = TRAP;
  vaultedCorridor(R);
  // blind arcading along the walls
  for (const s of [-1, 1]) {
    const x = s < 0 ? R.x0 : R.x1;
    for (let z = R.z1 - 1.5; z > R.z0 + 1; z -= 3) {
      S.box(0.12, 2.4, 2.2, 0x6a645a, x + s * 0.04, 1.6, z - 1.5);
      S.add(new THREE.CylinderGeometry(1.1, 1.1, 0.12, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2), 0x6a645a, {
        x: x + s * 0.04,
        y: 2.8,
        z: z - 1.5,
      });
    }
  }
  const layout: [number, number[]][] = [
    [-450.5, [-1.25, 1.25]],
    [-454.3, [0.1]],
    [-458.1, [-1.5, 0.9]],
    [-461.8, [1.4, -0.5]],
  ];
  for (const [z, xs] of layout) {
    const band: Band = { z, state: 'idle', t: 0, plates: [] };
    // rows of spike holes across the floor: the hint
    for (let x = -2.2; x <= 2.21; x += 0.44)
      for (const dz of [-0.62, 0, 0.62]) {
        B.box(0.13, 0.012, 0.13, 0x0b0908, x + (dz === 0 ? 0.22 : 0), 0.004, z + dz);
      }
    for (const px of xs) {
      const g = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.07, 1.0), plateMat);
      g.position.set(px, 0.035, z);
      g.receiveShadow = true;
      const glyph = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.018, 3, 6), plateGlyph);
      glyph.rotation.x = Math.PI / 2;
      glyph.position.y = 0.04;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.005, 0.03), plateGlyph);
      bar.position.y = 0.04;
      bar.rotation.y = 0.7;
      g.add(glyph, bar);
      root.add(g);
      band.plates.push(g);
    }
    bands.push(band);
  }
  // the last one who tried: a skeleton run through, his shield and sword dropped
  bonePile(B, 0.7, 0, -450.9, 0.5, 9);
  skull(B, 0.9, 0, -450.2, 2.4, 1, 1.2);
  B.add(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 12), 0x5a4030, { x: -0.3, y: 0.08, z: -449.9 }, [
    Math.PI / 2 - 0.15,
    0.3,
    0,
  ]);
  B.add(new THREE.BoxGeometry(0.06, 0.02, 0.85), 0x8a8a90, { x: 1.4, y: 0.02, z: -449.6 }, [0, 0.4, 0]);
  B.box(0.24, 0.04, 0.05, 0x4a4030, 1.55, 0.03, -449.25, 0.4);
  for (let i = 0; i < 4; i++)
    B.box(rr(0.3, 0.8), 0.006, rr(0.3, 0.7), 0x2a0e0a, rr(-1.6, 1.6), 0.003, -450.5 + rr(-0.6, 0.6), rand() * 3);
  for (const s of [-1, 1]) fire(sconce(B, s * (R.x1 - 0.02), 2.4, s < 0 ? -452.4 : -460.2, -s, 0), 0.5, 7, 10);
}

export function updateTraps(dt: number) {
  const p = game.player.position;
  const onPlate = (x: number, z: number, y: number, pl: THREE.Mesh) =>
    Math.abs(x - pl.position.x) < 0.55 && Math.abs(z - pl.position.z) < 0.55 && y < 0.6;
  for (const b of bands) {
    if (b.state === 'idle') {
      let hit = game.player.alive && b.plates.some((pl) => onPlate(p.x, p.z, p.y, pl));
      if (!hit)
        for (const e of game.enemies)
          if (
            e.alive &&
            Math.abs(e.position.z - b.z) < 1 &&
            b.plates.some((pl) => onPlate(e.position.x, e.position.z, e.position.y, pl))
          ) {
            hit = true;
            break;
          }
      if (hit) {
        b.state = 'armed';
        b.t = 0.85;
        sfx.clang();
        for (const x of [-1.65, 0, 1.65]) {
          telegraph(new THREE.Vector3(x, 0, b.z), 1.08, 0.85, new THREE.Color(2.4, 0.4, 0.15));
          fx.dust(new THREE.Vector3(x, 0.05, b.z), 4);
        }
        plateGlyph.color.copy(hdr(0xff5a20, 2.5));
      }
    } else if (b.state === 'armed') {
      b.t -= dt;
      for (const pl of b.plates) pl.position.y = 0.0;
      if (b.t <= 0) {
        b.state = 'cool';
        b.t = 2.2;
        for (const x of [-1.65, 0, 1.65]) eruptSpikes(new THREE.Vector3(x, 0, b.z), 1.0, 'stone');
        sfx.slam();
        feel.addShake(0.35);
        if (game.player.alive && Math.abs(p.z - b.z) < 1.0 && Math.abs(p.x) < 2.7 && p.y < 1.3) {
          game.player.takeDamage(24, new THREE.Vector3(p.x, p.y, b.z + (p.z > b.z ? -1 : 1)), { unblockable: true });
        }
        for (const e of game.enemies) {
          if (!e.alive || e.state === 'dormant' || Math.abs(e.position.z - b.z) > 1.0 || Math.abs(e.position.x) > 2.7)
            continue;
          e.onHit({
            damage: 40,
            dir: new THREE.Vector3(0, 0, Math.sign(e.position.z - b.z) || 1),
            knock: 3,
            crit: false,
            heavy: true,
          });
        }
      }
    } else {
      b.t -= dt;
      if (b.t < 1.2) for (const pl of b.plates) pl.position.y = Math.min(0.035, pl.position.y + dt * 0.1);
      if (b.t <= 0) b.state = 'idle';
    }
  }
  const armed = bands.some((b) => b.state === 'armed');
  plateGlyph.color.lerp(hdr(0xff5a20, armed ? 2.5 : 0.35), Math.min(1, dt * 3));
}
