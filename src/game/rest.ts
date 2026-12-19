import * as THREE from 'three';
import { RAPIER, world, isScenery } from '../core/physics';
import { scene } from '../core/engine';
import { input, keyGlyph } from '../core/input';
import { sfx, sfx3d, music, setCampfires } from '../core/audio';
import { clamp, damp, lerp, range, rng } from '../core/math';
import { fx, glowSprite, damageNumber, flashLight } from './fx';
import { game } from './state';
import { ui } from './ui';
import { cam, camOverride } from './camera';
import { lock } from './lockon';
import { interactables, everyFrame, type Interactable } from './interact';
import { refillPotions, progress } from './progress';
import { saveGame } from './save';
import { resetCamps } from '../actors/enemies';
import { isMounted } from '../actors/horse';
import { daylight, setTimeOfDay, GOLDEN_HOUR } from '../world/atmosphere';
import { fireSpots } from '../world/structures';
import { CAMP, heightAt } from '../world/layout';
import { WAYSIDE } from '../world/wayside';
import { LANDMARKS } from '../world/landmarks';

/**
 * Resting by a campfire. At a friendly fire with nobody hostile about, E sits the knight down
 * facing the flames, lays the sword beside him, and the camera drifts low around the fire while
 * the HUD fades away. A small card asks how long to rest; the sky then runs through the hours,
 * the fire flares and sparks, and he wakes healed, flask full, game saved.
 *
 * Wiring (main.ts): `buildRest()` once, after the world and the enemies are built.
 */

// The friendly fires. Each anchor snaps to the real flame (fireSpots) within `snap` metres.
const FIRES: { name: string; x: number; z: number; snap: number }[] = [
  { name: "Captain Brann's camp", x: CAMP.x, z: CAMP.z + 3, snap: 2 },
  { name: "the hermit's fire", x: WAYSIDE.hermit.x, z: WAYSIDE.hermit.z, snap: 2 },
  { name: 'the waystation', x: WAYSIDE.waystation.x + 2.5, z: WAYSIDE.waystation.z + 3.5, snap: 2 },
  { name: "the Sellsword's Tower", x: LANDMARKS.tower.x, z: LANDMARKS.tower.z, snap: 12 },
];
const SAFE_R = 24; // no living, awake foe this close to the fire
const CAMP_R = 18; // a fire with an enemy band's home this close belongs to them

const CHOICES: { label: string; word: string; t: number }[] = [
  { label: 'Until morning', word: 'morning', t: 0.3 },
  { label: 'Until noon', word: 'noon', t: 0.5 },
  { label: 'Until evening', word: 'evening', t: GOLDEN_HOUR },
  { label: 'Until night', word: 'nightfall', t: 0.9 },
];

interface Fire {
  name: string;
  pos: THREE.Vector3;
  ground: number;
  it: Interactable;
}
const fires: Fire[] = [];
export const restFires = fires; // debug / tests

type Phase = 'off' | 'settle' | 'menu' | 'pass' | 'wake' | 'rise';
const S = {
  phase: 'off' as Phase,
  t: 0, // seconds in this phase
  fire: null as Fire | null,
  from: new THREE.Vector3(), // where the knight stood
  spot: new THREE.Vector3(), // where he sits
  yaw: 0,
  orbit: 0, // camera sway around orbitC
  orbitC: 0, // centre of the camera's arc around the fire
  orbitV: 0.12,
  camW: 0,
  sel: 0,
  navHeld: false,
  choice: 0,
  t0: 0, // clock at the start of the pass
  span: 0, // how far the clock runs
  boost: 0, // the fire flaring
  emberT: 0,
  crackleT: 0,
  swordDown: false,
  hpBefore: 0,
  flaskBefore: 0,
};

let menuEl: HTMLDivElement | null = null;
let veilEl: HTMLDivElement | null = null;
let glow: THREE.Sprite | null = null;
let checked = false;

export function buildRest() {
  for (const f of FIRES) {
    let best: THREE.Vector3 | null = null,
      bd = f.snap;
    for (const s of fireSpots) {
      const g = heightAt(s.x, s.z);
      if (s.y - g > 1.0) continue; // torches and lamps, not campfires
      const d = Math.hypot(s.x - f.x, s.z - f.z);
      if (d < bd) {
        bd = d;
        best = s;
      }
    }
    if (!best) continue;
    const ground = heightAt(best.x, best.z);
    const fire: Fire = {
      name: f.name,
      pos: best.clone(),
      ground,
      it: {
        pos: new THREE.Vector3(best.x, ground, best.z),
        radius: 3.4,
        label: 'Rest by the fire',
        enabled: true,
        use: () => tryRest(fire),
      },
    };
    fires.push(fire);
    interactables.push(fire.it);
  }
  everyFrame((_t, dt) => update(dt));
  // every lit campfire (not torches or lamps) crackles quietly when you are near it
  setCampfires(fireSpots.filter((s) => s.y - heightAt(s.x, s.z) < 1.0));
}

/** Fires an enemy band calls home are theirs (checked once, when every enemy has been placed). */
function excludeEnemyCamps() {
  checked = true;
  for (const f of fires) {
    if (game.enemies.some((e) => !e.isBoss && Math.hypot(e.home.x - f.pos.x, e.home.z - f.pos.z) < CAMP_R)) {
      f.it.enabled = false;
      const i = interactables.indexOf(f.it);
      if (i >= 0) interactables.splice(i, 1);
    }
  }
}

function threatened(f: Fire) {
  const p = game.player.position;
  if (lock.target) return true;
  return game.enemies.some(
    (e) =>
      e.alive &&
      ((e.engaged && e.position.distanceToSquared(p) < 45 * 45) ||
        (e.state !== 'dormant' && Math.hypot(e.position.x - f.pos.x, e.position.z - f.pos.z) < SAFE_R)),
  );
}

const ray = new RAPIER.Ray({ x: 0, y: 0, z: 0 }, { x: 0, y: 0, z: 1 });
function clearAt(f: Fire, a: number, d: number) {
  // a low ray from just outside the fire ring out to the seat: logs, crates and tents block it
  ray.origin = { x: f.pos.x + Math.sin(a) * 0.75, y: f.ground + 0.35, z: f.pos.z + Math.cos(a) * 0.75 };
  ray.dir = { x: Math.sin(a), y: 0, z: Math.cos(a) };
  return !world.castRay(ray, d - 0.75 + 0.45, true, undefined, undefined, undefined, undefined, isScenery);
}

function tryRest(f: Fire) {
  const p = game.player;
  if (S.phase !== 'off' || game.mode !== 'play' || !p.alive || isMounted()) return;
  if (threatened(f)) {
    ui.toast("You can't rest with enemies nearby.");
    sfx.error();
    return;
  }
  // sit where you stand, a comfortable reach from the flames, on a side that's clear
  const a0 = Math.atan2(p.position.x - f.pos.x, p.position.z - f.pos.z);
  const d = clamp(Math.hypot(p.position.x - f.pos.x, p.position.z - f.pos.z), 1.35, 1.8);
  let a = a0;
  for (const off of [0, 0.45, -0.45, 0.9, -0.9, 1.4, -1.4, 2, -2, Math.PI])
    if (clearAt(f, a0 + off, d)) {
      a = a0 + off;
      break;
    }
  S.fire = f;
  S.from.copy(p.position);
  S.spot.set(f.pos.x + Math.sin(a) * d, 0, f.pos.z + Math.cos(a) * d);
  S.spot.y = heightAt(S.spot.x, S.spot.z);
  S.yaw = Math.atan2(f.pos.x - S.spot.x, f.pos.z - S.spot.z);
  // frame the shot across the fire at a three-quarter angle, so we see his face lit by it,
  // on whichever side of the fire has the most open ground (carts, crates and walls in the way otherwise)
  S.orbitC = pickOrbit(f, a + Math.PI - 0.95);
  S.orbit = 0;
  S.orbitV = 0.12;
  S.sel = 0;
  S.swordDown = false;
  game.mode = 'dialog'; // holds the player still; enemies and story treat it like a conversation
  ui.prompt(null);
  document.body.classList.add('resting');
  setPhase('settle');
  sfx3d('crackle', f.pos, true);
}

function setPhase(ph: Phase) {
  S.phase = ph;
  S.t = 0;
}

export const isResting = () => S.phase !== 'off';

// ---------------------------------------------------------------- the menu card
function describe(t: number) {
  if (t < 0.2) return 'It is deep in the night.';
  if (t < 0.28) return 'Dawn is breaking.';
  if (t < 0.45) return 'It is morning.';
  if (t < 0.56) return 'It is midday.';
  if (t < 0.66) return 'It is afternoon.';
  if (t < 0.74) return 'The evening light is long.';
  if (t < 0.8) return 'Dusk is falling.';
  return 'It is night.';
}

function buildMenu() {
  menuEl = document.createElement('div');
  menuEl.id = 'rest-menu';
  menuEl.className = 'hidden';
  menuEl.innerHTML = `<div class="rest-card">
    <div class="rest-title">Rest by the fire</div>
    <div class="rest-sub"></div>
    <div class="rest-list">${CHOICES.map((c, i) => `<button data-i="${i}">${c.label}</button>`).join('')}<button data-i="-1" class="rest-cancel">Cancel</button></div>
    <div class="rest-hint"></div>
  </div>`;
  document.body.appendChild(menuEl);
  for (const b of menuEl.querySelectorAll('button')) {
    const i = Number(b.dataset.i);
    b.addEventListener('mouseenter', () => {
      if (S.phase === 'menu') {
        S.sel = i < 0 ? CHOICES.length : i;
        drawSel();
      }
    });
    b.addEventListener('click', () => {
      if (S.phase === 'menu') i < 0 ? cancel() : choose(i);
    });
  }
  veilEl = document.createElement('div');
  veilEl.id = 'rest-veil';
  document.body.appendChild(veilEl);
}

function drawSel() {
  menuEl?.querySelectorAll('button').forEach((b, i) => b.classList.toggle('sel', i === S.sel));
}

function openMenu() {
  if (!menuEl) buildMenu();
  const m = menuEl!;
  (m.querySelector('.rest-sub') as HTMLElement).textContent = describe(daylight.time);
  const pad = keyGlyph('KeyE') !== 'E';
  (m.querySelector('.rest-hint') as HTMLElement).innerHTML = pad
    ? `<kbd>${keyGlyph('Space')}</kbd> rest · <kbd>${keyGlyph('KeyQ')}</kbd> leave`
    : '<kbd>W</kbd><kbd>S</kbd> choose · <kbd>E</kbd> rest · <kbd>Esc</kbd> leave';
  drawSel();
  m.classList.remove('hidden', 'out');
  void m.offsetWidth;
  m.classList.add('in');
  document.exitPointerLock?.(); // let the mouse pick too
  sfx.open();
}
function closeMenu() {
  if (!menuEl) return;
  menuEl.classList.remove('in');
  menuEl.classList.add('out');
  setTimeout(() => {
    if (S.phase !== 'menu') menuEl?.classList.add('hidden');
  }, 450);
}

function choose(i: number) {
  S.choice = i;
  const c = CHOICES[i];
  S.t0 = daylight.time;
  let span = (((c.t - S.t0) % 1) + 1) % 1;
  if (span < 0.03) span += 1; // already that time: the next one
  S.span = span;
  S.hpBefore = game.player.hp;
  S.flaskBefore = progress.potions;
  closeMenu();
  sfx.close();
  setPhase('pass');
}
function cancel() {
  closeMenu();
  sfx.close();
  setPhase('rise');
}

// ---------------------------------------------------------------- every frame
const ease = (k: number) => k * k * (3 - 2 * k);
const _v = new THREE.Vector3();

function update(dt: number) {
  if (!checked && game.enemies.length) excludeEnemyCamps();
  // the fire flares while resting, and settles again
  const f = S.fire;
  const want = S.phase === 'pass' ? 1.6 : S.phase === 'off' || S.phase === 'rise' ? 0 : 1;
  S.boost += (want - S.boost) * damp(S.phase === 'pass' ? 1.5 : 2.5, dt);
  if (f) fireFx(f, dt);
  if (S.phase === 'off') {
    if (S.camW > 0) {
      S.camW = Math.max(0, S.camW - dt * 0.9);
      camOverride.w = ease(S.camW);
    }
    if (S.boost < 0.01 && glow) glow.visible = false;
    return;
  }
  if (!f) return;
  const p = game.player;
  S.t += dt;

  // the knight: slide the last step to the seat, turn to the fire, sit
  if (S.phase === 'settle') {
    const k = ease(clamp(S.t / 0.55, 0, 1));
    _v.lerpVectors(S.from, S.spot, k);
    p.teleport(_v.x, _v.z, lerpAngle(p.yaw, S.yaw, Math.min(1, dt * 8)));
    p.restSit = ease(clamp((S.t - 0.3) / 0.8, 0, 1));
    if (S.t > 0.85 && !S.swordDown) layDownSword(true);
    if (S.t > 1.3) {
      setPhase('menu');
      openMenu();
    }
  } else if (S.phase === 'rise') {
    if (S.t < dt * 1.5) {
      // first frame: hand the follow camera an angle near the shot
      cam.yaw = Math.atan2(p.position.x - camOverride.pos.x, p.position.z - camOverride.pos.z);
      cam.pitch = 0.22;
    }
    p.restSit = 1 - ease(clamp(S.t / 0.7, 0, 1));
    if (S.t > 0.45 && S.swordDown) layDownSword(false);
    if (S.t > 0.9) finish();
  } else {
    p.restSit = 1;
    p.yaw = S.yaw;
  }

  if (S.phase === 'menu') menuInput();

  if (S.phase === 'pass') {
    const DUR = 3.6;
    const k = clamp(S.t / DUR, 0, 1);
    // ease in and out of the time-lapse; set the clock directly so the sky re-bakes at its own pace
    daylight.time = (S.t0 + S.span * ease(k)) % 1;
    S.orbitV = lerp(0.12, 0.9, Math.sin(k * Math.PI));
    if (veilEl) veilEl.style.opacity = String(Math.sin(k * Math.PI) * 0.75);
    if (k >= 1) wake();
  }
  if (S.phase === 'wake' && S.t > 1.4) setPhase('rise');

  // the camera: a slow, low drift around the fire
  S.orbit += S.orbitV * dt;
  const inW = S.phase === 'rise' ? 1 - ease(clamp(S.t / 0.9, 0, 1)) : ease(clamp(S.camW + dt * 0.75, 0, 1));
  S.camW = S.phase === 'rise' ? inW : clamp(S.camW + dt * 0.75, 0, 1);
  camOverride.w = S.phase === 'rise' ? inW : ease(S.camW);
  orbitShot(f);
}

const ORBIT_R = 5.4,
  ORBIT_H = 2.1,
  SWAY = 0.45;
const _d = new THREE.Vector3();
/** How far a camera ray from the shot's centre gets toward the orbit at angle a (1 = all the way). */
function openness(f: Fire, look: THREE.Vector3, a: number) {
  _d.set(f.pos.x + Math.sin(a) * ORBIT_R, f.ground + ORBIT_H, f.pos.z + Math.cos(a) * ORBIT_R).sub(look);
  const len = _d.length();
  _d.divideScalar(len);
  ray.origin = { x: look.x, y: look.y, z: look.z };
  ray.dir = { x: _d.x, y: _d.y, z: _d.z };
  const hit = world.castRay(
    ray,
    len + 0.6,
    true,
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    undefined,
    game.player.collider,
    undefined,
    isScenery,
  );
  return hit ? hit.timeOfImpact / (len + 0.6) : 1;
}
function lookPoint(f: Fire, out: THREE.Vector3) {
  return out.set((f.pos.x + S.spot.x) / 2, f.ground + 0.75, (f.pos.z + S.spot.z) / 2);
}
function pickOrbit(f: Fire, want: number) {
  const look = lookPoint(f, new THREE.Vector3());
  let best = want,
    bestS = -Infinity;
  for (let i = 0; i < 24; i++) {
    const a = want + (i / 24) * Math.PI * 2;
    // the whole arc the camera sways through must be open
    let open = 1;
    for (const o of [-SWAY - 0.15, -SWAY / 2, 0, SWAY / 2, SWAY + 0.15])
      open = Math.min(open, openness(f, look, a + o));
    const off = Math.abs(Math.atan2(Math.sin(a - want), Math.cos(a - want)));
    // facing the knight matters too: never from straight behind his back
    const back = Math.abs(Math.atan2(Math.sin(a - (S.yaw + Math.PI)), Math.cos(a - (S.yaw + Math.PI))));
    const score = open * 3 - off * 0.5 - (back < 0.9 ? 2 : 0);
    if (score > bestS) {
      bestS = score;
      best = a;
    }
  }
  return best;
}

function orbitShot(f: Fire) {
  const look = lookPoint(f, _v);
  camOverride.look.copy(look);
  const a = S.orbitC + Math.sin(S.orbit) * SWAY;
  const dir = new THREE.Vector3(
    f.pos.x + Math.sin(a) * ORBIT_R,
    f.ground + ORBIT_H,
    f.pos.z + Math.cos(a) * ORBIT_R,
  ).sub(look);
  let len = dir.length();
  dir.divideScalar(len);
  ray.origin = { x: look.x, y: look.y, z: look.z };
  ray.dir = { x: dir.x, y: dir.y, z: dir.z };
  const hit = world.castRay(
    ray,
    len,
    true,
    RAPIER.QueryFilterFlags.EXCLUDE_SENSORS,
    undefined,
    game.player.collider,
    undefined,
    isScenery,
  );
  if (hit) len = Math.max(1.6, hit.timeOfImpact - 0.4);
  const pos = camOverride.pos.copy(look).addScaledVector(dir, len);
  pos.y = Math.max(pos.y, heightAt(pos.x, pos.z) + 0.5);
}

function menuInput() {
  const n = CHOICES.length + 1;
  const ay = input.moveAxis.y;
  let step = 0;
  if (Math.abs(ay) > 0.5) {
    if (!S.navHeld) step = ay > 0 ? -1 : 1;
    S.navHeld = true;
  } else S.navHeld = false;
  // quick taps can fall between frames for the held-axis check, so take the presses too
  if (input.pressed('Digit3') || input.pressed('ArrowUp') || input.pressed('KeyW')) step = -1; // d-pad up
  if (input.pressed('Digit4') || input.pressed('ArrowDown') || input.pressed('KeyS')) step = 1; // d-pad down
  if (step) {
    S.sel = (S.sel + step + n) % n;
    drawSel();
    sfx.hover();
  }
  if (input.pressed('Escape') || input.pressed('KeyQ') || input.pressed('Backspace')) {
    cancel();
    return;
  }
  if (input.pressed('KeyE') || input.pressed('Enter') || input.pressed('Space')) {
    if (S.sel >= CHOICES.length) cancel();
    else choose(S.sel);
  }
}

function wake() {
  const p = game.player,
    c = CHOICES[S.choice];
  setTimeOfDay(c.t);
  p.heal(999);
  const refilled = progress.potions < progress.maxPotions;
  refillPotions();
  // like a night at a shrine: the fallen stir in their camps while you sleep
  resetCamps();
  fx.heal(p.position);
  sfx.heal();
  music.stinger('rest');
  if (refilled) damageNumber(p.position.clone().add(new THREE.Vector3(0, 2.6, 0)), 'Flask refilled', 'heal');
  const healed = S.hpBefore < p.maxHp - 0.5;
  ui.toast(`You rest until ${c.word}. ${healed ? 'Your wounds have healed.' : 'You feel refreshed.'}`);
  saveGame(true);
  if (S.fire) flashLight(S.fire.pos.clone().setY(S.fire.pos.y + 0.6), new THREE.Color(1, 0.6, 0.25), 8, 0.8);
  setPhase('wake');
}

function finish() {
  const p = game.player;
  p.restSit = 0;
  if (S.swordDown) layDownSword(false);
  document.body.classList.remove('resting');
  if (veilEl) veilEl.style.opacity = '0';
  menuEl?.classList.add('hidden');
  S.phase = 'off';
  S.camW = camOverride.w; // ease out the rest of the way
  if (game.mode === 'dialog') game.mode = 'play';
  input.requestLock();
}

// ---------------------------------------------------------------- the sword beside him
function layDownSword(down: boolean) {
  const m = game.player.model,
    s = m.sword;
  S.swordDown = down;
  if (!s) return;
  if (down) {
    // flat in the grass along his right side, hilt by the knee, the point behind him
    m.root.add(s);
    s.position.set(-0.44, 0.06, 0.32);
    s.rotation.set(0, Math.PI - 0.12, Math.PI / 2);
    sfx.pick();
  } else {
    m.rig.handR.add(s);
    s.position.set(0, -0.055, 0.02);
    s.rotation.set(0, 0, 0);
  }
}

// ---------------------------------------------------------------- the fire
function fireFx(f: Fire, dt: number) {
  const b = S.boost;
  if (b < 0.01) return;
  if (!glow) {
    glow = glowSprite(new THREE.Color(1.0, 0.45, 0.12), 2.4);
    scene.add(glow);
  }
  glow.visible = true;
  glow.position.set(f.pos.x, f.pos.y + 0.25, f.pos.z);
  const flick = 0.85 + Math.sin(performance.now() * 0.013) * 0.08 + rng() * 0.07;
  glow.material.opacity = Math.min(0.6, b * 0.2 * flick);
  glow.scale.setScalar(2.2 + b * 0.7 * flick);
  // embers drifting up, more and higher as the fire flares
  S.emberT -= dt;
  if (S.emberT <= 0) {
    S.emberT = 0.06 / b;
    fx.ember(f.pos);
    if (rng() < 0.5 * b) fx.ember(f.pos.clone().add(new THREE.Vector3(range(-0.3, 0.3), 0.2, range(-0.3, 0.3))));
    if (rng() < 0.35 * b) fx.fire(f.pos.clone().setY(f.pos.y - 0.2), 1, 0.18, 0.14);
  }
  // now and then a log shifts: a crackle and a puff of sparks
  if (S.phase !== 'off') {
    S.crackleT -= dt;
    if (S.crackleT <= 0) {
      S.crackleT = range(1.6, 3.4) / Math.max(0.6, b);
      fx.sparks(f.pos.clone().setY(f.pos.y - 0.1), new THREE.Color(5, 2.4, 0.7), 8, 2.5);
      if (rng() < 0.6) sfx3d('crackle', f.pos, rng() < 0.25);
    }
  }
}

function lerpAngle(a: number, b: number, k: number) {
  return a + Math.atan2(Math.sin(b - a), Math.cos(b - a)) * k;
}
