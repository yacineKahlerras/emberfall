import * as THREE from 'three';
import { camera, composer, followSun, grade, timeUniform, bloom, scene, renderer, sun, updateSunSprite } from './core/engine';
import { world } from './core/physics';
import { batch } from './core/batch';
import { input } from './core/input';
import { initAudio } from './core/audio';
import { range, rng } from './core/math';
import { addSmokeSource, updateSmoke } from './game/smoke';
import { buildTerrain, buildGrass, updateGrass } from './world/terrain';
import { buildNature, updateNature, isFree, focusView } from './world/nature';
import { updateInteriors } from './world/interiors';
import { updateCulling } from './core/cull';
import { buildCamp, buildCastle, updateFlames, fireSpots } from './world/structures';
import { buildTown, updateTown, smokeSpots, fountainSpout, fountainSplash } from './world/town';
import { spawnCritters, updateCritters } from './actors/critters';
import { spawnDog, updateDog, dog } from './actors/dog';
import { CASTLE, CITY, FOREST_E, FOREST_W, POI, ZONE_NAMES, zoneAt, heightAt, type Zone } from './world/layout';
import { Player, ABILITIES } from './actors/player';
import { spawnEnemy, updateSpikes } from './actors/enemies';
import { updateProjectiles } from './game/projectiles';
import { chest, herb, shrine, signpost, updateInteractables, rewards } from './game/interact';
import { fx, feel } from './game/fx';
import { spawnBreakable, updateOrbs } from './game/combat';
import { game } from './game/state';
import { ui } from './game/ui';
import { buildPeople, updateStory, quest } from './game/story';
import { updateCamera, snapCamera, cam } from './game/camera';
import { progress, xpToNext, MAX_LEVEL, HP_PER_LEVEL } from './game/progress';

// ---------- Build the world ----------
buildTerrain();
buildTown();
for (const s of smokeSpots) addSmokeSource(s, s.y < 6);
buildCamp();
buildCastle();
buildNature();
buildGrass();
batch.build();

game.player = new Player();
buildPeople();
spawnCritters();
spawnDog(4, 60);

// Slimes in the woods
const scatter = (cx: number, cz: number, r: number, n: number, fn: (x: number, z: number) => void) => {
  let placed = 0;
  for (let i = 0; i < n * 30 && placed < n; i++) {
    const a = rng() * Math.PI * 2, d = Math.sqrt(rng()) * r;
    const x = cx + Math.cos(a) * d, z = cz + Math.sin(a) * d;
    if (!isFree(x, z, 1.5) || heightAt(x, z) > 8) continue;
    fn(x, z);
    placed++;
  }
};
scatter(FOREST_W.x + 25, FOREST_W.z + 8, 30, 10, (x, z) => spawnEnemy('slime', x, z));
scatter(FOREST_E.x - 10, FOREST_E.z + 10, 25, 4, (x, z) => spawnEnemy('slime', x, z));
// Wolves: a den in the Whispering Woods, a pack roaming Thornwood
for (let i = 0; i < 4; i++) spawnEnemy('wolf', POI.wolfDen.x + rng() * 5 - 2.5, POI.wolfDen.z + rng() * 5 - 2.5);
scatter(FOREST_E.x - 15, FOREST_E.z + 5, 14, 4, (x, z) => spawnEnemy('wolf', x, z));
scatter(FOREST_W.x - 20, FOREST_W.z + 30, 10, 2, (x, z) => spawnEnemy('wolf', x, z));
// Spiders lurk in Thornwood
scatter(FOREST_E.x + 5, FOREST_E.z, 30, 8, (x, z) => spawnEnemy('spider', x, z));
scatter(FOREST_W.x - 25, FOREST_W.z - 10, 14, 3, (x, z) => spawnEnemy('spider', x, z));
// The undead garrison of Ravenhold: swordsmen, shield-bearers, archers on the walls, fire mages
const C = CASTLE, gateZ = CASTLE.z + CASTLE.half;
for (const [x, z] of [[-8, 12], [8, 14], [-14, 20], [14, 22], [-20, 4], [20, 6]]) spawnEnemy('skeleton', C.x + x, gateZ + z);
for (const [x, z] of [[-3, 8], [3, 9]]) spawnEnemy('shieldSkel', C.x + x, gateZ + z);
spawnEnemy('mage', C.x, gateZ + 26);
for (const x of [-15, -24, 15, 24]) spawnEnemy('archer', C.x + x, gateZ - 0.6, { y: 9.05, sentry: true });
for (const [x, z] of [[-22, -10], [22, -10]]) spawnEnemy('skeleton', C.x + x, C.z + z);
for (const [x, z] of [[-20, 20], [20, 20], [-6, 24], [6, 24]]) spawnEnemy('shieldSkel', C.x + x, C.z + z);
for (const [x, z] of [[-24, 4], [24, 4]]) spawnEnemy('mage', C.x + x, C.z + z);
// Bosses: the Warden sleeps in the courtyard, Mossroot in its grove, the Broodmother in her web
spawnEnemy('golem', C.x, C.z + 4, { dormant: true });
spawnEnemy('treant', POI.treant.x, POI.treant.z, { dormant: true });
spawnEnemy('brood', POI.brood.x, POI.brood.z, { dormant: true });

// Treasure, herbs, shrines and signs out in the wilds
chest(POI.treant.x + 3, POI.treant.z - 9, 0.4, rewards.orbs(new THREE.Vector3(POI.treant.x + 3, 0, POI.treant.z - 9), 5));
chest(POI.wolfDen.x + 4, POI.wolfDen.z + 3, 2.2, rewards.vitality(10));
chest(POI.brood.x - 6, POI.brood.z + 9, 3.6, rewards.might(1.1));
chest(POI.hunter.x - 3, POI.hunter.z + 3, 1.2, rewards.orbs(new THREE.Vector3(POI.hunter.x - 3, 0, POI.hunter.z + 3), 3));
chest(C.x + 26, C.z - 22, -0.6, rewards.vitality(15));
chest(C.x - 8, C.z - 26, 0.2, rewards.might(1.1));
shrine(POI.glade.x, POI.glade.z);
shrine(POI.thornShrine.x, POI.thornShrine.z);
scatter(FOREST_W.x + 5, FOREST_W.z, 50, 16, (x, z) => herb(x, z, 'herb'));
scatter(FOREST_E.x, FOREST_E.z, 38, 10, (x, z) => herb(x, z, 'mushroom'));
scatter(FOREST_W.x + 35, FOREST_W.z + 20, 22, 8, (x, z) => herb(x, z, 'berries'));
scatter(FOREST_E.x - 25, FOREST_E.z + 25, 16, 6, (x, z) => herb(x, z, 'berries'));
signpost(-38, 38, 0.9, 'WEST → The Whispering Woods.  Mind the wolves. Old Mossroot sleeps at its heart.');
signpost(6, -60, -Math.PI / 2, 'NORTH → Ravenhold Keep.  Turn back, traveler: the dead keep watch.');
signpost(48, 14, 2.4, 'EAST → Mirrormere.  NORTH-EAST → Thornwood. Beware the webs.');

// Barrels and crates to smash
for (const [x, z, k] of [
  [-6, 11, 'barrel'], [-7, 12, 'crate'], [7, 11.5, 'barrel'], [8.5, 12, 'barrel'], [12, -4, 'crate'], [13, -5.5, 'crate'],
  [16, 1, 'barrel'], [-13, 4, 'crate'], [-4, -14, 'barrel'], [5, -15, 'crate'],
] as const) spawnBreakable(CITY.x + x, CITY.z + z, k);
for (const [x, z, k] of [[-10, 30, 'crate'], [10, 30, 'barrel'], [-28, 25, 'barrel'], [27, 26, 'crate'], [-26, -20, 'barrel'], [26, -22, 'crate']] as const) {
  spawnBreakable(CASTLE.x + x, CASTLE.z + z, k);
}

snapCamera();
followSun(game.player.position);

const drawProgress = () => ui.progress(progress.level, progress.level >= MAX_LEVEL ? 1 : progress.xp / xpToNext(progress.level), progress.gold, progress.potions, progress.maxPotions);
progress.onChange = drawProgress;
progress.onLevel = (lv) => ui.banner(`Level ${lv}`, `+${HP_PER_LEVEL} max health · +5% damage`);
drawProgress();

// ---------- Start screen ----------
const playBtn = document.getElementById('play') as HTMLButtonElement;
playBtn.textContent = 'Begin';
function start() {
  if (game.mode !== 'start') return;
  initAudio();
  ui.hideStart();
  ui.showHud(true);
  ui.swordName(game.player.swordName, false);
  input.enabled = true;
  input.requestLock();
  game.mode = 'play';
  ui.banner(...ZONE_NAMES.city);
  lastZone = 'city';
}
playBtn.addEventListener('click', start);
addEventListener('keydown', (e) => { if (e.code === 'Enter' && game.mode === 'start') start(); });
document.getElementById('victory-close')!.addEventListener('click', () => { ui.victory(false); input.requestLock(); });

// ---------- Main loop ----------
let lastZone: Zone = 'city';
let zoneT = 0;
let deathT = 0;
let emberT = 0;
const clock = new THREE.Timer();

function frame() {
  clock.update();
  const raw = Math.min(clock.getDelta(), 1 / 20);
  // Hit-stop: gameplay freezes for a few frames when big hits land.
  feel.hitStop -= raw;
  const dt = feel.hitStop > 0 ? raw * 0.05 : raw;
  game.time += dt;
  timeUniform.value += raw;

  if (game.mode !== 'start') {
    game.player.update(dt);
    for (const e of game.enemies) e.update(dt);
    for (const n of game.npcs) n.update(dt);
    updateStory(dt);
    updateCritters(dt);
    updateDog(dt);
    updateOrbs(dt);
    updateProjectiles(dt);
    updateSpikes(dt);
    updateInteractables(dt);
  }
  world.timestep = Math.max(dt, 1e-4);
  world.step();

  // death → fade → respawn in town
  if (game.mode === 'dead') {
    deathT += raw;
    if (deathT > 1.2) ui.death(true);
    if (deathT > 3.6) ui.fade(true);
    if (deathT > 4.4) {
      game.player.respawn();
      cam.yaw = Math.PI;
      snapCamera();
      ui.death(false);
      ui.fade(false);
      deathT = 0;
    }
  }

  // boss bar for whichever boss is fighting you
  let boss = null, bossD = 45;
  for (const e of game.enemies) {
    if (!e.isBoss || !e.engaged) continue;
    const d = e.position.distanceTo(game.player.position);
    if (d < bossD) { bossD = d; boss = e; }
  }
  if (boss) ui.boss(boss.def.boss![0], Math.max(0, boss.hp / boss.maxHp));
  else ui.boss(null);

  // zone banners
  zoneT -= raw;
  if (zoneT <= 0 && game.mode === 'play') {
    zoneT = 0.5;
    const z = zoneAt(game.player.position.x, game.player.position.z);
    if (z !== lastZone) {
      lastZone = z;
      if (z !== 'fields') ui.banner(...ZONE_NAMES[z]);
    }
  }

  // embers rising from every fire
  emberT -= raw;
  if (emberT <= 0) {
    emberT = 0.05;
    const p = game.player.position;
    for (const s of fireSpots) if (s.distanceToSquared(p) < 3600 && rng() < 0.5) fx.ember(s);
    if (fountainSpout.distanceToSquared(p) < 3600) {
      if (rng() < 0.6) fx.water(fountainSpout);
      for (const [sx, sy, sz, sr] of fountainSplash) for (let i = 0; i < 3; i++) {
        const a = rng() * Math.PI * 2;
        fx.splash(new THREE.Vector3(sx + Math.sin(a) * sr, sy, sz + Math.cos(a) * sr));
      }
    }
  }
  updateTown(dt);
  updateSmoke(dt, game.time);

  fx.update(dt);
  updateFlames(game.time);
  updateNature(game.time, game.player.position);
  updateInteriors(dt, game.player.position);
  updateCulling(raw, game.player.position);
  updateGrass(game.player.position, game.player.position);
  if (!debugView.on) updateCamera(raw);
  updateSunSprite();
  followSun(game.player.position);
  camera.updateMatrixWorld();
  focusView.value.copy(game.player.position).setY(game.player.position.y + 1.1).applyMatrix4(camera.matrixWorldInverse);
  ui.health(game.player.hp, game.player.maxHp);
  ui.abilities(game.player.cooldowns.map((c, i) => c / ABILITIES[i].cd), game.player.charge, game.player.blocking);
  ui.combo(game.player.comboHits);
  ui.update(raw);
  grade.uniforms.uTime.value = game.time % 100;

  input.endFrame();
  composer.render();
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// Debug hook for automated testing.
const debugView = { on: false };
(window as unknown as Record<string, unknown>).game = {
  /** Debug: park the camera at (x,y,z) looking at (tx,ty,tz); call with no args to release. */
  view(x?: number, y?: number, z?: number, tx = 0, ty = 0, tz = 0) {
    debugView.on = x !== undefined;
    if (debugView.on) { camera.position.set(x!, y!, z!); camera.lookAt(tx, ty, tz); }
  },
  game, quest, cam, engine: { bloom, scene, renderer, sun, grade, camera, composer },
  get dog() { return dog; },
  get mode() { return game.mode; },
  get player() { const p = game.player; return { x: p.position.x, y: p.position.y, z: p.position.z, hp: p.hp, alive: p.alive, attacking: p.attacking }; },
  enemies: () => game.enemies.map((e) => ({ kind: e.kind, state: e.state, hp: Math.round(e.hp), x: Math.round(e.position.x), z: Math.round(e.position.z) })),
  teleport(x: number, z: number, yaw = Math.PI) { game.player.teleport(x, z, yaw); cam.yaw = yaw; snapCamera(); },
  setQuest(stage: number) { quest.stage = stage; },
  rand: range,
};
