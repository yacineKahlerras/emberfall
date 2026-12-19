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
const SHARE = 0.3;
let purse: { pos: THREE.Vector3; gold: number } | null = null;
let wasAlive = true;

const g = new THREE.Group();
const bag = new THREE.Mesh(
  new THREE.SphereGeometry(0.28, 12, 10).scale(1, 0.85, 1),
  new THREE.MeshStandardMaterial({ color: 0x8a5a2a, roughness: 0.8 }),
);
const coins = new THREE.Mesh(
  new THREE.CylinderGeometry(0.13, 0.13, 0.05, 12),
  new THREE.MeshBasicMaterial({ color: new THREE.Color(3.2, 2.2, 0.6), toneMapped: false }),
);
// beam fades out towards the sky
const fadeTex = (() => {
  const c = document.createElement('canvas');
  c.width = 4;
  c.height = 128;
  const x = c.getContext('2d')!;
  const grd = x.createLinearGradient(0, 0, 0, 128);
  grd.addColorStop(0, '#000');
  grd.addColorStop(0.55, '#555');
  grd.addColorStop(0.92, '#fff');
  grd.addColorStop(1, '#888');
  x.fillStyle = grd;
  x.fillRect(0, 0, 4, 128);
  return new THREE.CanvasTexture(c);
})();
const beam = new THREE.Mesh(
  new THREE.CylinderGeometry(0.35, 0.6, 22, 16, 1, true).translate(0, 11, 0),
  new THREE.MeshBasicMaterial({
    color: new THREE.Color(1.6, 1.1, 0.35),
    alphaMap: fadeTex,
    transparent: true,
    opacity: 0.3,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
  }),
);
bag.position.y = 0.25;
coins.position.set(0.32, 0.03, 0.12);
g.add(bag, coins, beam);
g.visible = false;
scene.add(g);

export function updatePurse(dt: number) {
  const p = game.player;
  if (!p) return;
  if (wasAlive && !p.alive) {
    // fell: anything still lying out there is lost, and a new share spills here
    const lost = Math.floor(progress.gold * SHARE);
    if (purse) ui.toast(`Your old purse is lost (${purse.gold} gold)`);
    purse = null;
    if (lost > 0 && spendGold(lost)) {
      purse = { pos: p.position.clone(), gold: lost };
      ui.toast(`You dropped ${lost} gold where you fell`);
      g.position.copy(purse.pos);
      g.visible = true;
    } else g.visible = false;
  }
  wasAlive = p.alive;
  if (!purse || !p.alive) return;
  beam.rotation.y += dt * 0.4;
  (beam.material as THREE.MeshBasicMaterial).opacity = 0.26 + Math.sin(game.time * 2.2) * 0.06;
  if (Math.random() < dt * 4) fx.ember(purse.pos.clone().add(new THREE.Vector3(0, 0.4, 0)));
  if (p.position.distanceTo(purse.pos) < 1.8) {
    addGold(purse.gold);
    sfx.coin();
    ui.toast(`Recovered your purse: ${purse.gold} gold`);
    purse = null;
    g.visible = false;
  }
}

/** Where the purse lies, for the compass. */
export const pursePos = () => purse?.pos ?? null;

/** For the save: a purse still lying where you fell survives a reload. */
export const purseSave = () =>
  purse ? { x: purse.pos.x, y: purse.pos.y, z: purse.pos.z, gold: purse.gold } : undefined;
export function purseLoad(d: { x: number; y: number; z: number; gold: number } | undefined) {
  purse =
    d && d.gold > 0 && [d.x, d.y, d.z].every(Number.isFinite)
      ? { pos: new THREE.Vector3(d.x, d.y, d.z), gold: d.gold }
      : null;
  g.visible = !!purse;
  if (purse) g.position.copy(purse.pos);
  wasAlive = true;
}
