import * as THREE from 'three';
import { scene } from '../core/engine';
import { sfx } from '../core/audio';
import { progress, addGold, spendGold } from './progress';
import { game } from './state';
import { ui } from './ui';
import { fx } from './fx';

/**
 * Death costs a share of your purse: it spills where you fell, under a pillar
 * of golden light. Walk back and it's yours again; fall a second time first and
 * it's gone for good.
 */
const DEATH_SHARE = 0.3;
let purse: { pos: THREE.Vector3; gold: number } | null = null;
let wasAlive = true;

const purseGroup = new THREE.Group();
const bag = new THREE.Mesh(
  new THREE.SphereGeometry(0.28, 12, 10).scale(1, 0.85, 1),
  new THREE.MeshStandardMaterial({ color: 0x8a5a2a, roughness: 0.8 }),
);
const coinPile = new THREE.Mesh(
  new THREE.CylinderGeometry(0.13, 0.13, 0.05, 12),
  new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.2, 0.6), toneMapped: false }),
);
// beam fades out towards the sky
const beamFadeTexture = (() => {
  const canvas = document.createElement('canvas');
  canvas.width = 4;
  canvas.height = 128;
  const ctx = canvas.getContext('2d')!;
  const gradient = ctx.createLinearGradient(0, 0, 0, 128);
  gradient.addColorStop(0, '#000');
  gradient.addColorStop(0.55, '#555');
  gradient.addColorStop(0.92, '#fff');
  gradient.addColorStop(1, '#888');
  ctx.fillStyle = gradient;
  ctx.fillRect(0, 0, 4, 128);
  return new THREE.CanvasTexture(canvas);
})();
const beam = new THREE.Mesh(
  new THREE.CylinderGeometry(0.35, 0.6, 22, 16, 1, true).translate(0, 11, 0),
  new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.6, 1.1, 0.35),
    alphaMap: beamFadeTexture,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  }),
);
bag.position.y = 0.25;
coinPile.position.set(0.32, 0.03, 0.12);
purseGroup.add(bag, coinPile, beam);
purseGroup.visible = false;
scene.add(purseGroup);

export function updatePurse(dt: number) {
  const player = game.player;
  if (!player) return;
  if (wasAlive && !player.alive) {
    // fell: anything still lying out there is lost, and a new share spills here
    const lostGold = Math.floor(progress.gold * DEATH_SHARE);
    if (purse) ui.toast(`Your old purse is lost (${purse.gold} gold)`);
    purse = null;
    if (lostGold > 0 && spendGold(lostGold)) {
      purse = { pos: player.position.clone(), gold: lostGold };
      ui.toast(`You dropped ${lostGold} gold where you fell`);
      purseGroup.position.copy(purse.pos);
      purseGroup.visible = true;
    } else purseGroup.visible = false;
  }
  wasAlive = player.alive;
  if (!purse || !player.alive) return;
  beam.rotation.y += dt * 0.4;
  (beam.material as THREE.MeshBasicMaterial).opacity = 0.26 + Math.sin(game.time * 2.2) * 0.06;
  if (Math.random() < dt * 4) fx.ember(purse.pos.clone().add(new THREE.Vector3(0, 0.4, 0)));
  if (player.position.distanceTo(purse.pos) < 1.8) {
    addGold(purse.gold);
    sfx.coin();
    ui.toast(`Recovered your purse: ${purse.gold} gold`);
    purse = null;
    purseGroup.visible = false;
  }
}

/** Where the purse lies, for the compass. */
export const pursePos = () => purse?.pos ?? null;

/** For the save: a purse still lying where you fell survives a reload. */
export const purseSave = () =>
  purse ? { x: purse.pos.x, y: purse.pos.y, z: purse.pos.z, gold: purse.gold } : undefined;
export function purseLoad(saved: { x: number; y: number; z: number; gold: number } | undefined) {
  purse =
    saved && saved.gold > 0 && [saved.x, saved.y, saved.z].every(Number.isFinite)
      ? { pos: new THREE.Vector3(saved.x, saved.y, saved.z), gold: saved.gold }
      : null;
  purseGroup.visible = !!purse;
  if (purse) purseGroup.position.copy(purse.pos);
  wasAlive = true;
}
