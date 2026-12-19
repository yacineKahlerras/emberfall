/** The trap corridor: pressure plates that arm bands of floor spikes, hurting the player and enemies alike. */
import * as THREE from 'three';
import { hdrColor } from '../../core/batch';
import { sfx } from '../../core/audio';
import { eruptSpikes } from '../../actors/enemies';
import { fx, telegraph, feel } from '../../game/fx';
import { game } from '../../game/state';
import { random, randomRange, skull, bonePile, sconce } from './kit';
import { TRAP_CORRIDOR } from './plan';
import { masonryBatch, propBatch, cryptRoot } from './shared';
import { addVaultedCorridor } from './masonry';
import { addFire } from './light-pool';

/** Pressure plates in the trap corridor: each arms a band of spikes across the whole floor. */
interface SpikeBand {
  z: number;
  state: 'idle' | 'armed' | 'cool';
  timer: number;
  plates: THREE.Mesh[];
}
const spikeBands: SpikeBand[] = [];
const plateMaterial = new THREE.MeshStandardMaterial({ color: 0x6e675c, roughness: 0.85 });
const plateGlyphMaterial = new THREE.MeshBasicMaterial({ color: hdrColor(0xff5a20, 0.35), toneMapped: false });

export function buildTraps() {
  const bounds = TRAP_CORRIDOR;
  addVaultedCorridor(bounds);
  // blind arcading along the walls
  for (const side of [-1, 1]) {
    const x = side < 0 ? bounds.x0 : bounds.x1;
    for (let z = bounds.z1 - 1.5; z > bounds.z0 + 1; z -= 3) {
      masonryBatch.box(0.12, 2.4, 2.2, 0x6a645a, x + side * 0.04, 1.6, z - 1.5);
      masonryBatch.add(
        new THREE.CylinderGeometry(1.1, 1.1, 0.12, 14, 1, false, 0, Math.PI).rotateZ(Math.PI / 2),
        0x6a645a,
        {
          x: x + side * 0.04,
          y: 2.8,
          z: z - 1.5,
        },
      );
    }
  }
  const plateLayout: [number, number[]][] = [
    [-450.5, [-1.25, 1.25]],
    [-454.3, [0.1]],
    [-458.1, [-1.5, 0.9]],
    [-461.8, [1.4, -0.5]],
  ];
  for (const [z, plateXs] of plateLayout) {
    const band: SpikeBand = { z, state: 'idle', timer: 0, plates: [] };
    // rows of spike holes across the floor: the hint
    for (let x = -2.2; x <= 2.21; x += 0.44)
      for (const rowOffset of [-0.62, 0, 0.62]) {
        propBatch.box(0.13, 0.012, 0.13, 0x0b0908, x + (rowOffset === 0 ? 0.22 : 0), 0.004, z + rowOffset);
      }
    for (const plateX of plateXs) {
      const plate = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.07, 1.0), plateMaterial);
      plate.position.set(plateX, 0.035, z);
      plate.receiveShadow = true;
      const glyph = new THREE.Mesh(new THREE.TorusGeometry(0.28, 0.018, 3, 6), plateGlyphMaterial);
      glyph.rotation.x = Math.PI / 2;
      glyph.position.y = 0.04;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.005, 0.03), plateGlyphMaterial);
      bar.position.y = 0.04;
      bar.rotation.y = 0.7;
      plate.add(glyph, bar);
      cryptRoot.add(plate);
      band.plates.push(plate);
    }
    spikeBands.push(band);
  }
  // the last one who tried: a skeleton run through, his shield and sword dropped
  bonePile(propBatch, 0.7, 0, -450.9, 0.5, 9);
  skull(propBatch, 0.9, 0, -450.2, 2.4, 1, 1.2);
  propBatch.add(new THREE.CylinderGeometry(0.42, 0.42, 0.05, 12), 0x5a4030, { x: -0.3, y: 0.08, z: -449.9 }, [
    Math.PI / 2 - 0.15,
    0.3,
    0,
  ]);
  propBatch.add(new THREE.BoxGeometry(0.06, 0.02, 0.85), 0x8a8a90, { x: 1.4, y: 0.02, z: -449.6 }, [0, 0.4, 0]);
  propBatch.box(0.24, 0.04, 0.05, 0x4a4030, 1.55, 0.03, -449.25, 0.4);
  for (let i = 0; i < 4; i++)
    propBatch.box(
      randomRange(0.3, 0.8),
      0.006,
      randomRange(0.3, 0.7),
      0x2a0e0a,
      randomRange(-1.6, 1.6),
      0.003,
      -450.5 + randomRange(-0.6, 0.6),
      random() * 3,
    );
  for (const side of [-1, 1])
    addFire(sconce(propBatch, side * (bounds.x1 - 0.02), 2.4, side < 0 ? -452.4 : -460.2, -side, 0), 0.5, 7, 10);
}

/** The plate glyphs' glow while a band is armed, and at rest. */
const ARMED_GLYPH = hdrColor(0xff5a20, 2.5),
  RESTING_GLYPH = hdrColor(0xff5a20, 0.35);

export function updateTraps(dt: number) {
  const playerPosition = game.player.position;
  const isOnPlate = (x: number, z: number, y: number, plate: THREE.Mesh) =>
    Math.abs(x - plate.position.x) < 0.55 && Math.abs(z - plate.position.z) < 0.55 && y < 0.6;
  for (const band of spikeBands) {
    if (band.state === 'idle') {
      let isTriggered =
        game.player.alive &&
        band.plates.some((plate) => isOnPlate(playerPosition.x, playerPosition.z, playerPosition.y, plate));
      if (!isTriggered)
        for (const enemy of game.enemies)
          if (
            enemy.alive &&
            Math.abs(enemy.position.z - band.z) < 1 &&
            band.plates.some((plate) => isOnPlate(enemy.position.x, enemy.position.z, enemy.position.y, plate))
          ) {
            isTriggered = true;
            break;
          }
      if (isTriggered) {
        band.state = 'armed';
        band.timer = 0.85;
        sfx.clang();
        for (const x of [-1.65, 0, 1.65]) {
          telegraph(new THREE.Vector3(x, 0, band.z), 1.08, 0.85, new THREE.Color(2.4, 0.4, 0.15));
          fx.dust(new THREE.Vector3(x, 0.05, band.z), 4);
        }
        plateGlyphMaterial.color.copy(ARMED_GLYPH);
      }
    } else if (band.state === 'armed') {
      band.timer -= dt;
      for (const plate of band.plates) plate.position.y = 0.0;
      if (band.timer <= 0) {
        band.state = 'cool';
        band.timer = 2.2;
        for (const x of [-1.65, 0, 1.65]) eruptSpikes(new THREE.Vector3(x, 0, band.z), 1.0, 'stone');
        sfx.slam();
        feel.addShake(0.35);
        if (
          game.player.alive &&
          Math.abs(playerPosition.z - band.z) < 1.0 &&
          Math.abs(playerPosition.x) < 2.7 &&
          playerPosition.y < 1.3
        ) {
          game.player.takeDamage(
            24,
            new THREE.Vector3(playerPosition.x, playerPosition.y, band.z + (playerPosition.z > band.z ? -1 : 1)),
            { unblockable: true },
          );
        }
        for (const enemy of game.enemies) {
          if (
            !enemy.alive ||
            enemy.state === 'dormant' ||
            Math.abs(enemy.position.z - band.z) > 1.0 ||
            Math.abs(enemy.position.x) > 2.7
          )
            continue;
          enemy.onHit({
            damage: 40,
            dir: new THREE.Vector3(0, 0, Math.sign(enemy.position.z - band.z) || 1),
            knock: 3,
            crit: false,
            heavy: true,
          });
        }
      }
    } else {
      band.timer -= dt;
      if (band.timer < 1.2)
        for (const plate of band.plates) plate.position.y = Math.min(0.035, plate.position.y + dt * 0.1);
      if (band.timer <= 0) band.state = 'idle';
    }
  }
  const isAnyArmed = spikeBands.some((band) => band.state === 'armed');
  plateGlyphMaterial.color.lerp(isAnyArmed ? ARMED_GLYPH : RESTING_GLYPH, Math.min(1, dt * 3));
}
