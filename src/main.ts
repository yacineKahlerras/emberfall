import * as THREE from 'three';
import {
  camera,
  composer,
  followSun,
  grade,
  timeUniform,
  bloom,
  scene,
  renderer,
  sun,
  updateSunSprite,
} from './core/engine';
import { world } from './core/physics';
import { batch } from './core/batch';
import { input } from './core/input';
import { initAudio, sfx, music, ambience, setListener, stepSound, installUiSounds, type Biome } from './core/audio';
import { footEvents } from './actors/humanoid';
import { range, rng } from './core/math';
import { addSmokeSource, updateSmoke } from './game/smoke';
import { buildTerrain, buildGrass, updateGrass } from './world/terrain';
import { buildNature, updateNature, isFree, focusView } from './world/nature';
import { updateInteriors, indoor } from './world/interiors';
import { updateCulling } from './core/cull';
import { buildCamp, buildCastle, updateFlames, fireSpots } from './world/structures';
import { buildTrial, updateTrial } from './game/trials';
import { updateTips } from './game/tips';
import { buildShards, updateShards, shards } from './game/shards';
import { buildWayside } from './world/wayside';
import { updatePurse } from './game/purse';
import { updatePause } from './game/pause';
import { buildHuntBoard, updateHunts, restoreHunt } from './game/hunts';
import { buildFen, updateFen, graveSpots, chapelAltar } from './world/fen';
import { buildFrontier, updateFrontier, frontierSpots as FS } from './world/frontier';
import { buildTown, updateTown, smokeSpots, fountainSpout, fountainSplash } from './world/town';
import { spawnCritters, updateCritters } from './actors/critters';
import { spawnDog, updateDog, dog } from './actors/dog';
import { buildHorse, updateHorse, horseDebug } from './actors/horse';
import { buildCrypt, updateCrypt, inCrypt } from './world/crypt';
import { buildWeather, updateWeather, forceWeather, weather } from './world/weather';
import { daylight, setTimeOfDay, GOLDEN_HOUR } from './world/atmosphere';
import { buildFishing, updateFishing } from './game/fishing';
import { buildSecrets, updateSecrets, secrets } from './game/secrets';
import { buildLandmarks, updateLandmarks } from './world/landmarks';
import { buildRest } from './game/rest';
import { buildLife, updateLife } from './world/life';
import { mausoleumDoor } from './world/fen/graveyard';
import {
  CASTLE,
  CITY,
  FOREST_E,
  FOREST_W,
  FOREST_S,
  PINES_W,
  POI,
  ZONE_NAMES,
  zoneAt,
  heightAt,
  type Zone,
  RUINS,
  STONES,
  GRAVEYARD,
  CAMP,
  MARSH,
} from './world/layout';
import { Player, ABILITIES } from './actors/player';
import { spawnEnemy, updateSpikes } from './actors/enemies';
import { updateProjectiles } from './game/projectiles';
import { chest, herb, shrine, signpost, updateInteractables, rewards } from './game/interact';
import { fx, feel } from './game/fx';
import { spawnBreakable, updateOrbs } from './game/combat';
import { buildBreakables, propsDebug } from './game/breakables';
import { updateReactive, reactiveDebug } from './world/reactive';
import { game } from './game/state';
import { ui } from './game/ui';
import { buildPeople, updateStory, quest } from './game/story';
import { updateCamera, snapCamera, cam } from './game/camera';
import { progress, xpToNext, MAX_LEVEL, HP_PER_LEVEL } from './game/progress';
import { updateMenus, setTravelHandler, lairs } from './game/menus';
import { hasSave, loadGame, saveGame, clearSave, updateSave } from './game/save';
import { shrines } from './game/interact';
import { bootStep, bootDone } from './core/boot';

// ---------- Build the world ----------
await bootStep('Shaping the valley');
buildTerrain();
await bootStep('Raising Emberfall');
buildTown();
for (const s of smokeSpots) addSmokeSource(s, s.y < 6);
await bootStep('Building Ravenhold Keep');
buildCamp();
buildCastle();
await bootStep('Mapping the frontier');
buildFrontier();
buildFen();
buildWayside();
buildFishing();
await bootStep('Hiding old secrets');
buildSecrets(); // before nature: trees keep clear of the spirits' stones
buildLandmarks(); // after secrets (keeps emberling spots stable), before nature (trees keep clear)
await bootStep('Planting the forests');
buildNature();
await bootStep('Growing the meadows');
buildGrass();
buildLife(); // wind, cloud shadows, leaves, pollen, dragonflies, songbirds, lake life (needs the grass ground map)
batch.build();

await bootStep('Waking the townsfolk');
game.player = new Player();
buildPeople();
spawnCritters();
spawnDog(4, 60);
buildHorse();

await bootStep('Rousing the dead');
// Slimes in the woods
const scatter = (cx: number, cz: number, r: number, n: number, fn: (x: number, z: number) => void) => {
  let placed = 0;
  for (let i = 0; i < n * 30 && placed < n; i++) {
    const a = rng() * Math.PI * 2,
      d = Math.sqrt(rng()) * r;
    const x = cx + Math.cos(a) * d,
      z = cz + Math.sin(a) * d;
    if (!isFree(x, z, 1.5) || heightAt(x, z) > 8) continue;
    fn(x, z);
    placed++;
  }
};
const lair = (e: ReturnType<typeof spawnEnemy>) =>
  lairs.push({ name: e.def.boss![0], pos: e.home, alive: () => e.alive });
// Encounters are small camps (2-4) with quiet stretches between them; the fields near town stay peaceful.
const camp = (kind: Parameters<typeof spawnEnemy>[0], cx: number, cz: number, r: number, n: number) =>
  scatter(cx, cz, r, n, (x, z) => spawnEnemy(kind, x, z));
// The Whispering Woods: slimes in the glades, a wolf den, spiders in the deep shade
camp('slime', FOREST_W.x + 30, FOREST_W.z + 14, 9, 3);
camp('slime', FOREST_W.x - 8, FOREST_W.z + 34, 8, 3);
for (let i = 0; i < 3; i++) spawnEnemy('wolf', POI.wolfDen.x + rng() * 5 - 2.5, POI.wolfDen.z + rng() * 5 - 2.5);
camp('spider', FOREST_W.x - 28, FOREST_W.z - 6, 8, 2);
// Thornwood: a wolf pack and spiders
camp('wolf', FOREST_E.x - 18, FOREST_E.z + 10, 8, 3);
camp('spider', FOREST_E.x + 18, FOREST_E.z - 4, 9, 3);
camp('spider', FOREST_E.x - 6, FOREST_E.z - 26, 7, 2);
camp('slime', FOREST_E.x - 30, FOREST_E.z + 30, 7, 2);
// Bramblewood and the dark pines of the western moor
camp('wolf', FOREST_S.x - 6, FOREST_S.z + 6, 7, 3);
camp('slime', FOREST_S.x + 18, FOREST_S.z - 14, 6, 2);
camp('spider', PINES_W.x + 8, PINES_W.z - 12, 9, 3);
camp('wolf', PINES_W.x - 14, PINES_W.z + 20, 8, 3);
// A wolf pack hunting on the eastern heath
camp('wolf', STONES.x - 40, STONES.z + 34, 9, 3);
// Patrols walk the roads between places: a bandit gang, a skeleton squad near the keep
const patrol = (kind: Parameters<typeof spawnEnemy>[0], pts: [number, number][], n: number) => {
  const route = [...pts, ...pts.slice(1, -1).reverse()].map(([x, z]) => new THREE.Vector3(x, 0, z));
  for (let i = 0; i < n; i++) {
    const off = new THREE.Vector3((i - (n - 1) / 2) * 1.8, 0, -i * 1.2);
    spawnEnemy(kind, route[0].x + off.x, route[0].z + off.z, { patrol: route.map((p) => p.clone().add(off)) });
  }
};
patrol(
  'bandit',
  [
    [-36, 184],
    [-72, 172],
    [-112, 160],
    [-130, 140],
  ],
  3,
);
patrol(
  'skeleton',
  [
    [-34, -58],
    [-10, -66],
    [26, -62],
    [44, -50],
  ],
  3,
);
patrol(
  'wolf',
  [
    [150, 30],
    [190, 10],
    [200, -30],
    [170, -40],
  ],
  3,
);
// Redcap Hollow: the bandits' stockade, archers on the platforms, the chief by his tent
for (const p of FS.banditPosts.slice(0, 5)) spawnEnemy('bandit', p.x, p.z);
for (const p of FS.banditPlatforms) spawnEnemy('banditArcher', p.x, p.z, { y: p.y, sentry: true });
spawnEnemy('banditArcher', FS.banditFire.x + 3, FS.banditFire.z - 2);
lair(spawnEnemy('chief', FS.chiefSpot.x, FS.chiefSpot.z, { dormant: true }));
chest(
  FS.banditChest.x,
  FS.banditChest.z,
  FS.banditChestYaw,
  rewards.loot(FS.banditChest, 120, 2),
  "Open the chief's strongbox",
);
// A bandit lookout camp by the road
camp('bandit', -96, 120, 5, 2);
// The Old Watch: the dead still hold the tower; an archer on the ledge
for (const p of FS.ruinsPosts.slice(0, 4)) spawnEnemy(rng() < 0.3 ? 'shieldSkel' : 'skeleton', p.x, p.z);
spawnEnemy('mage', FS.ruinsPosts[4].x, FS.ruinsPosts[4].z);
if (FS.ruinsLedge) spawnEnemy('archer', FS.ruinsLedge.x, FS.ruinsLedge.z, { y: FS.ruinsLedge.y, sentry: true });
chest(FS.ruinsPosts[4].x + 1.5, FS.ruinsPosts[4].z + 1.5, 0, rewards.vitality(15), 'Open the old armory chest');
// The Ninefold Stones: spirits drift around the altar, an offering waits
spawnEnemy('wraith', STONES.x + 8, STONES.z + 4);
spawnEnemy('wraith', STONES.x - 6, STONES.z - 8);
chest(FS.stonesCenter.x + 2.4, FS.stonesCenter.z + 1.5, 1.2, rewards.might(1.08), 'Take the offering');
buildTrial(FS.stonesAltar, FS.stonesCenter);
buildShards();
// Hollow Rest: the dead claw out of the open graves as you pass; a wraith keeps watch
for (const p of graveSpots.slice(0, 4)) spawnEnemy('ghoul', p.x, p.z, { buried: true });
spawnEnemy('wraith', GRAVEYARD.x + 4, GRAVEYARD.z - 2);
buildCrypt();
buildWeather();
// Gloamfen: ghouls on the boardwalk approach, slimes in the shallows, wraiths over the black water
camp('ghoul', MARSH.x - 26, MARSH.z - 6, 5, 2);
camp('slime', MARSH.x - 8, MARSH.z + 26, 6, 3);
camp('wraith', MARSH.x + 6, MARSH.z - 24, 6, 2);
// The Drowned Chapel: the Hollow King waits before the altar
lair(spawnEnemy('lich', chapelAltar.x - 3.5, chapelAltar.z, { dormant: true, y: chapelAltar.y }));
chest(chapelAltar.x + 0.5, chapelAltar.z + 3.2, -Math.PI / 2, rewards.loot(chapelAltar, 200, 3), 'Open the reliquary');
// Skeleton stragglers on the moor road to the Old Watch
camp('skeleton', RUINS.x + 62, RUINS.z + 22, 5, 2);
// The undead garrison of Ravenhold: swordsmen, shield-bearers, archers on the walls, fire mages
const C = CASTLE,
  gateZ = CASTLE.z + CASTLE.half;
for (const [x, z] of [
  [-8, 12],
  [8, 14],
  [-16, 21],
  [16, 22],
])
  spawnEnemy('skeleton', C.x + x, gateZ + z);
for (const [x, z] of [[0, 8]]) spawnEnemy('shieldSkel', C.x + x, gateZ + z);
spawnEnemy('mage', C.x, gateZ + 24);
for (const x of [-15, 15, 24]) spawnEnemy('archer', C.x + x, gateZ - 0.6, { y: 9.05, sentry: true });
for (const [x, z] of [
  [-22, -10],
  [22, -10],
])
  spawnEnemy('skeleton', C.x + x, C.z + z);
for (const [x, z] of [
  [-20, 20],
  [20, 20],
])
  spawnEnemy('shieldSkel', C.x + x, C.z + z);
for (const [x, z] of [
  [-24, 4],
  [24, 4],
])
  spawnEnemy('mage', C.x + x, C.z + z);
// Bosses: the Warden sleeps in the courtyard, Mossroot in its grove, the Broodmother in her web
lair(spawnEnemy('golem', C.x, C.z + 4, { dormant: true }));
lair(spawnEnemy('treant', POI.treant.x, POI.treant.z, { dormant: true }));
lair(spawnEnemy('brood', POI.brood.x, POI.brood.z, { dormant: true }));

// Treasure, herbs, shrines and signs out in the wilds
chest(
  POI.treant.x + 3,
  POI.treant.z - 9,
  0.4,
  rewards.orbs(new THREE.Vector3(POI.treant.x + 3, 0, POI.treant.z - 9), 5),
);
chest(POI.wolfDen.x + 4, POI.wolfDen.z + 3, 2.2, rewards.vitality(10));
chest(POI.brood.x - 6, POI.brood.z + 9, 3.6, rewards.might(1.1));
chest(
  POI.hunter.x - 3,
  POI.hunter.z + 3,
  1.2,
  rewards.orbs(new THREE.Vector3(POI.hunter.x - 3, 0, POI.hunter.z + 3), 3),
);
chest(C.x + 26, C.z - 22, -0.6, rewards.vitality(15));
chest(C.x - 8, C.z - 26, 0.2, rewards.might(1.1));
shrine(POI.glade.x, POI.glade.z, 'Glade of Whispers');
shrine(POI.thornShrine.x, POI.thornShrine.z, 'Thorn Altar');
shrine(CITY.x + 9, CITY.z + 46, 'Emberfall South Gate');
buildHuntBoard(CITY.x - 13, CITY.z - 13, Math.PI / 4);
shrine(FS.hamletShrine.x, FS.hamletShrine.z, 'Millbrook Green');
shrine(CAMP.x - 10, CAMP.z - 14, 'Keep Road');
shrine(RUINS.x + 34, RUINS.z + 22, "Watchman's Rest");
shrine(STONES.x - 24, STONES.z + 12, 'Ninefold Heath');
shrine(GRAVEYARD.x - 30, GRAVEYARD.z - 8, 'Fenwatch');
shrine(FOREST_S.x + 34, FOREST_S.z + 20, 'Bramble Crossing');
scatter(FOREST_W.x + 5, FOREST_W.z, 50, 16, (x, z) => herb(x, z, 'herb'));
scatter(FOREST_E.x, FOREST_E.z, 38, 10, (x, z) => herb(x, z, 'mushroom'));
scatter(FOREST_W.x + 35, FOREST_W.z + 20, 22, 8, (x, z) => herb(x, z, 'berries'));
scatter(FOREST_E.x - 25, FOREST_E.z + 25, 16, 6, (x, z) => herb(x, z, 'berries'));
signpost(-38, 38, 0.9, 'WEST → The Whispering Woods.  Mind the wolves. Old Mossroot sleeps at its heart.');
signpost(6, -60, -Math.PI / 2, 'NORTH → Ravenhold Keep.  Turn back, traveler: the dead keep watch.');
signpost(48, 14, 2.4, 'EAST → Mirrormere.  NORTH-EAST → Thornwood. Beware the webs.');

// Barrels and crates to smash
for (const [x, z, k] of [
  [-6, 11, 'barrel'],
  [-7, 12, 'crate'],
  [7, 11.5, 'barrel'],
  [8.5, 12, 'barrel'],
  [12, -4, 'crate'],
  [13, -5.5, 'crate'],
  [16, 1, 'barrel'],
  [-13, 4, 'crate'],
  [-4, -14, 'barrel'],
  [5, -15, 'crate'],
] as const)
  spawnBreakable(CITY.x + x, CITY.z + z, k);
for (const [x, z, k] of [
  [-10, 30, 'crate'],
  [10, 30, 'barrel'],
  [-28, 25, 'barrel'],
  [27, 26, 'crate'],
  [-26, -20, 'barrel'],
  [26, -22, 'crate'],
] as const) {
  spawnBreakable(CASTLE.x + x, CASTLE.z + z, k);
}
buildBreakables();

await bootStep('Lighting the campfires');
buildRest(); // campfire rest spots: after enemies, shrines and chests exist
snapCamera();
followSun(game.player.position);
setTravelHandler(() => {
  cam.yaw = game.player.yaw;
  snapCamera();
});

const drawProgress = () =>
  ui.progress(
    progress.level,
    progress.level >= MAX_LEVEL ? 1 : progress.xp / xpToNext(progress.level),
    progress.gold,
    progress.potions,
    progress.maxPotions,
  );
progress.onChange = drawProgress;
const PERKS: Record<number, string> = {
  4: 'Ember Bolt now looses twin seeking bolts',
  7: 'Flame Nova burns wider and hotter',
  10: 'Leap Slam lands with a greater blast',
};
progress.onLevel = (lv) => ui.banner(`Level ${lv}`, PERKS[lv] ?? `+${HP_PER_LEVEL} max health · +5% damage`);
drawProgress();

// ---------- Start screen ----------
const playBtn = document.getElementById('play') as HTMLButtonElement;
const newBtn = document.getElementById('newgame') as HTMLButtonElement;
const saved = hasSave();
playBtn.textContent = saved ? 'Continue' : 'Begin';
newBtn.classList.toggle('hidden', !saved);
newBtn.addEventListener('click', () => {
  clearSave();
  start(false);
});
function start(cont = saved) {
  if (game.mode !== 'start') return;
  if (cont && loadGame()) {
    cam.yaw = game.player.yaw;
    snapCamera();
    restoreHunt();
  }
  initAudio();
  installUiSounds();
  footEvents.onStep = stepSound;
  ui.hideStart();
  ui.showHud(true);
  ui.swordName(game.player.swordName, false);
  input.enabled = true;
  input.requestLock();
  game.mode = 'play';
  const pp0 = game.player.position;
  lastZone = zoneAt(pp0.x, pp0.z);
  if (!inCrypt(pp0.x, pp0.z) && lastZone !== 'fields') ui.banner(...ZONE_NAMES[lastZone]);
}
playBtn.addEventListener('click', () => start());
addEventListener('keydown', (e) => {
  if (e.code === 'Enter' && game.mode === 'start') start();
});
document.getElementById('victory-close')!.addEventListener('click', () => {
  ui.victory(false);
  input.requestLock();
});

// ---------- Main loop ----------
const victoryEl = document.getElementById('victory');
const victoryShown = () => !!victoryEl && !victoryEl.classList.contains('hidden');
let lastZone: Zone = 'city';
let zoneT = 0;
let deathT = 0;
let emberT = 0;
let beatT = 0;
const clock = new THREE.Timer();

/** One bad frame must never stop the game: log it once and carry on. */
const seenErrors = new Set<string>();
/** Test windows (?win=NAME) idle at ~12 fps while unfocused, leaving the shared GPU to the one being looked at. */
const TEST_WIN = new URLSearchParams(location.search).has('win');
let lastTick = 0;
function frame(now = 0) {
  if (TEST_WIN && !document.hasFocus() && now - lastTick < 80) {
    requestAnimationFrame(frame);
    return;
  }
  lastTick = now;
  try {
    tick();
  } catch (err) {
    const key = String((err as Error)?.stack ?? err);
    if (!seenErrors.has(key)) {
      seenErrors.add(key);
      console.error('[frame]', err);
    }
    input.endFrame();
    try {
      composer.render();
    } catch {
      /* keep looping */
    }
  }
  requestAnimationFrame(frame);
}

function tick() {
  clock.update();
  const raw = Math.min(clock.getDelta(), 1 / 20);
  // Hit-stop: gameplay freezes for a few frames when big hits land.
  feel.hitStop -= raw;
  feel.slowT -= raw;
  const dt = feel.hitStop > 0 ? raw * 0.05 : feel.slowT > 0 ? raw * 0.4 : raw;
  game.time += dt;
  timeUniform.value += raw;

  if (game.mode !== 'start' && game.mode !== 'menu') {
    // talking or reading holds the fight still (no free hits either way, no free stalling)
    const still = game.mode === 'dialog' || victoryShown();
    const wdt = still ? 0 : dt;
    game.player.update(dt);
    for (const e of game.enemies) e.update(wdt);
    for (const n of game.npcs) n.update(dt);
    updateStory(dt);
    updateCritters(dt);
    updateDog(dt);
    updateHorse(dt);
    updateOrbs(dt);
    updateReactive(dt);
    updateProjectiles(wdt);
    updateSpikes(wdt);
    updateInteractables(dt);
    updateFishing(dt);
  }
  world.timestep = Math.max(dt, 1e-4);
  world.step();

  // death → fade → respawn in town
  if (game.mode === 'dead') {
    deathT += raw;
    if (deathT > 1.2) ui.death(true);
    if (deathT > 3.6) ui.fade(true);
    if (deathT > 4.4) {
      const fell = game.player.position.clone();
      // the barrow lies far off the map: measure from its door instead
      if (inCrypt(fell.x, fell.z)) fell.copy(mausoleumDoor.pos);
      game.player.respawn();
      // wake at the nearest shrine you have found (or in town)
      let best = game.player.position.distanceTo(fell);
      for (const s of shrines) {
        const d = s.pos.distanceTo(fell);
        if (s.found && d < best) {
          best = d;
          game.player.teleport(s.pos.x + 2.5, s.pos.z + 2.5, Math.PI);
        }
      }
      cam.yaw = game.player.yaw;
      snapCamera();
      ui.death(false);
      ui.fade(false);
      deathT = 0;
    }
  }

  // boss bar for whichever boss is fighting you
  let boss = null,
    bossD = 45;
  for (const e of game.enemies) {
    if (!e.isBoss || !e.engaged) continue;
    const d = e.position.distanceTo(game.player.position);
    if (d < bossD) {
      bossD = d;
      boss = e;
    }
  }
  if (boss) ui.boss(boss.def.boss![0], Math.max(0, boss.hp / boss.maxHp));
  else ui.boss(null);
  music.setBoss(!!boss);

  // zone banners
  zoneT -= raw;
  if (zoneT <= 0 && game.mode === 'play') {
    zoneT = 0.5;
    const z = zoneAt(game.player.position.x, game.player.position.z);
    if (z !== lastZone) {
      lastZone = z;
      if (z !== 'fields') ui.banner(...ZONE_NAMES[z]);
      music.discover(z);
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
      for (const [sx, sy, sz, sr] of fountainSplash)
        for (let i = 0; i < 3; i++) {
          const a = rng() * Math.PI * 2;
          fx.splash(new THREE.Vector3(sx + Math.sin(a) * sr, sy, sz + Math.cos(a) * sr));
        }
    }
  }
  updateTown(dt);
  updateFrontier(dt);
  updateFen(dt, game.player.position);
  updateCrypt(dt);
  updateSmoke(dt, game.time);

  fx.update(dt);
  updateFlames(game.time);
  updateLandmarks(raw);
  updateNature(game.time, game.player.position);
  updateInteriors(dt, game.player.position);
  updateCulling(raw, game.player.position);
  updateGrass(game.player.position, game.player.position);
  if (!debugView.on) updateCamera(raw);
  setListener(camera.position, cam.yaw);
  updateSunSprite();
  updateWeather(dt, camera.position, game.player.position);
  updateLife(raw, camera.position, game.player.position);
  followSun(game.player.position);
  camera.updateMatrixWorld();
  focusView.value
    .copy(game.player.position)
    .setY(game.player.position.y + 1.1)
    .applyMatrix4(camera.matrixWorldInverse);
  ui.health(game.player.hp, game.player.maxHp);
  // low health: the edges pulse red with a heartbeat
  const lowK = game.player.alive ? 1 - game.player.hp / (game.player.maxHp * 0.25) : 0;
  if (lowK > 0 && game.mode === 'play') {
    beatT -= raw;
    if (beatT <= 0) {
      beatT = 1.05 - lowK * 0.35;
      sfx.heartbeat();
      grade.uniforms.uHurt.value = Math.max(grade.uniforms.uHurt.value, 0.35 + lowK * 0.35);
    }
  }
  // comfort setting: soften the red damage flash
  if (feel.flashScale < 1)
    grade.uniforms.uHurt.value = Math.min(grade.uniforms.uHurt.value, 0.2 + 0.8 * feel.flashScale);
  ui.abilities(
    game.player.cooldowns.map((c, i) => c / ABILITIES[i].cd),
    game.player.charge,
    game.player.blocking,
  );
  ui.combo(game.player.comboHits);
  ui.update(raw);
  updatePause(); // before menus: Esc that closes the map must not also open the pause card
  updateMenus(raw);
  updateHunts();
  updateTips(raw);
  updatePurse(raw);
  if (game.mode === 'play') updateShards(dt);
  if (game.mode === 'play') updateSecrets(dt);
  if (game.mode === 'play') updateTrial(dt);
  // music: drums when something is fighting you nearby, a darker key in haunted places
  if (game.mode !== 'start') {
    const pp = game.player.position;
    const fighting = game.enemies.some((e) => e.engaged && e.position.distanceToSquared(pp) < 900);
    music.update(raw, fighting && game.player.alive, ['castle', 'marsh', 'graveyard', 'ruins'].includes(lastZone));
    if (input.pressed('KeyN')) ui.toast(music.toggle() ? 'Music on' : 'Music off');
    const BIOME: Record<Zone, Biome> = {
      city: 'town',
      hamlet: 'town',
      castle: 'haunt',
      graveyard: 'haunt',
      ruins: 'haunt',
      forestW: 'forest',
      forestE: 'forest',
      lake: 'field',
      fields: 'field',
      bandits: 'field',
      marsh: 'marsh',
      stones: 'heath',
    };
    const nearWoods = [FOREST_S, PINES_W].some((f) => Math.hypot(pp.x - f.x, pp.z - f.z) < f.r);
    ambience.indoors = indoor.k;
    ambience.update(raw, nearWoods && BIOME[lastZone] === 'field' ? 'forest' : BIOME[lastZone], pp.y);
  }
  updateSave(raw);
  grade.uniforms.uTime.value = game.time % 100;

  input.endFrame();
  composer.render();
}
// Compile every shader now, behind the loading screen, so the first real frame does not hitch.
await bootStep('Kindling the lights');
try {
  await renderer.compileAsync(scene, camera);
  composer.render();
} catch (err) {
  console.warn('[boot] shader warm-up skipped', err);
}
bootDone();
requestAnimationFrame(frame);

// Debug hook for automated testing.
const debugView = { on: false };
(window as unknown as Record<string, unknown>).game = {
  /** Debug: park the camera at (x,y,z) looking at (tx,ty,tz); call with no args to release. */
  view(x?: number, y?: number, z?: number, tx = 0, ty = 0, tz = 0) {
    debugView.on = x !== undefined;
    if (debugView.on) {
      camera.position.set(x!, y!, z!);
      camera.lookAt(tx, ty, tz);
    }
  },
  game,
  quest,
  cam,
  engine: { bloom, scene, renderer, sun, grade, camera, composer },
  get dog() {
    return dog;
  },
  horse: horseDebug,
  props: propsDebug,
  reactive: reactiveDebug,
  day: daylight,
  setTime: setTimeOfDay,
  golden: () => setTimeOfDay(GOLDEN_HOUR),
  get secrets() {
    return secrets.map((s) => [Math.round(s.pos.x), Math.round(s.pos.z), s.kind, s.found]);
  },
  weather,
  forceWeather,
  progress,
  save: saveGame,
  get mode() {
    return game.mode;
  },
  get player() {
    const p = game.player;
    return { x: p.position.x, y: p.position.y, z: p.position.z, hp: p.hp, alive: p.alive, attacking: p.attacking };
  },
  shards: () => shards.map((s) => [+s.pos.x.toFixed(1), +s.pos.y.toFixed(1), +s.pos.z.toFixed(1), s.taken]),
  enemies: () =>
    game.enemies.map((e) => ({
      kind: e.kind,
      state: e.state,
      hp: Math.round(e.hp),
      x: Math.round(e.position.x),
      z: Math.round(e.position.z),
    })),
  teleport(x: number, z: number, yaw = Math.PI) {
    game.player.teleport(x, z, yaw);
    cam.yaw = yaw;
    snapCamera();
  },
  setQuest(stage: number) {
    quest.stage = stage;
  },
  spawn: (kind: Parameters<typeof spawnEnemy>[0], x: number, z: number, opts = {}) => spawnEnemy(kind, x, z, opts),
  rand: range,
};
