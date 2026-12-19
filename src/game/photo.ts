import * as THREE from 'three';
import { BokehPass } from 'three/examples/jsm/postprocessing/BokehPass.js';
import { camera, composer, grade, renderer, scene } from '../core/engine';
import { input } from '../core/input';
import { padState, BTN } from '../core/gamepad';
import { sfx } from '../core/audio';
import { clamp, damp } from '../core/math';
import { IDLE_POSE, SWINGS, samplePose, type AnimState } from '../actors/humanoid';
import { daylight, setTimeOfDay } from '../world/atmosphere';
import { heightAt } from '../world/layout';
import { camTakeover } from './camera';
import { game, type Mode } from './state';

/**
 * Photo mode: the world holds still (game.mode 'menu', like the pause card; wind and water keep
 * breathing), the HUD hides, and a free camera orbits and flies around the knight within 15 m.
 * A small side panel sets the lens, a filter, vignette, time of day, the knight's pose and
 * visibility; "Take photo" renders a clean frame and downloads it as a PNG. Leaving restores the
 * camera, grade, time of day and the knight exactly as they were.
 *
 * Mouse: drag to orbit · wheel FOV · WASD fly · Q/E down/up · Z/C roll · Shift faster · Space photo ·
 * H hide panel · R reset view · Esc leave.
 * Pad: left stick fly · right stick orbit · LT/RT down/up · LB/RB roll · D-pad ↑↓ FOV, ←→ filter ·
 * A photo · X hide the knight · Y hide panel · B / Menu leave.
 */

const RANGE = 15; // metres from the knight
const FILTERS = ['none', 'warm', 'cool', 'sepia', 'vivid', 'noir'] as const;
type Filter = (typeof FILTERS)[number];
/** saturation multiplier (or absolute when `abs`), tint multiplier, extra exposure */
const LOOK: Record<Filter, { sat: number; abs?: boolean; tint: [number, number, number]; exp: number }> = {
  none: { sat: 1, tint: [1, 1, 1], exp: 1 },
  warm: { sat: 1.06, tint: [1.08, 1.0, 0.84], exp: 1.02 },
  cool: { sat: 0.94, tint: [0.88, 0.98, 1.12], exp: 1 },
  sepia: { sat: 0, abs: true, tint: [1.14, 0.96, 0.72], exp: 1.04 },
  vivid: { sat: 1.38, tint: [1.02, 1.0, 0.98], exp: 1.04 },
  noir: { sat: 0, abs: true, tint: [1.02, 1.02, 1.04], exp: 0.94 },
};
const POSES = ['as is', 'stand', 'ready', 'wave', 'sit', 'victory'] as const;
type PoseName = (typeof POSES)[number];

const ps = {
  active: false,
  pivot: new THREE.Vector3(),
  yaw: 0,
  pitch: 0.2,
  dist: 4,
  roll: 0,
  fov: 62,
  filter: 'none' as Filter,
  vignette: 0.12,
  dof: false,
  focus: 5,
  hidePlayer: false,
  pose: 'as is' as PoseName,
  panel: true,
  frames: 0,
  shoot: false,
};

// ---------------------------------------------------------------- what we restore on the way out
const saved = {
  mode: 'play' as Mode,
  camPos: new THREE.Vector3(),
  camQuat: new THREE.Quaternion(),
  fov: 62,
  vignette: 0.12,
  sat: 1.12,
  tint: new THREE.Color(),
  exposure: 1,
  time: 0,
  daySpeed: 1,
  playerVisible: true,
  bones: [] as { o: THREE.Object3D; p: THREE.Vector3; q: THREE.Quaternion; s: THREE.Vector3; v: boolean }[],
  modelState: null as Record<string, unknown> | null,
  posed: false,
};
let onExit: (() => void) | null = null;

/** Every transform under the knight's model, plus the Humanoid's own smoothing state. */
function snapshotModel() {
  const m = game.player.model;
  saved.bones = [];
  m.root.traverse((o) =>
    saved.bones.push({ o, p: o.position.clone(), q: o.quaternion.clone(), s: o.scale.clone(), v: o.visible }),
  );
  const st: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(m)) {
    if (typeof v === 'number') st[k] = v;
    else if (k === 'pose' && v && typeof v === 'object') st[k] = { ...(v as object) };
  }
  saved.modelState = st;
  saved.posed = false;
}
function restoreModel() {
  for (const b of saved.bones) {
    b.o.position.copy(b.p);
    b.o.quaternion.copy(b.q);
    b.o.scale.copy(b.s);
    b.o.visible = b.v;
  }
  const m = game.player.model as unknown as Record<string, unknown>;
  if (saved.modelState)
    for (const [k, v] of Object.entries(saved.modelState)) {
      if (k === 'pose') Object.assign(m[k] as object, v as object);
      else m[k] = v;
    }
  saved.posed = false;
}

// ---------------------------------------------------------------- depth of field (built on first use)
/** Bokeh that leaves sprites, particles and see-through effects out of the depth pass (they would print squares). */
class PhotoBokeh extends BokehPass {
  private hidden: THREE.Object3D[] = [];
  render(r: THREE.WebGLRenderer, w: THREE.WebGLRenderTarget, rb: THREE.WebGLRenderTarget, dt: number, mask: boolean) {
    this.hidden.length = 0;
    scene.traverseVisible((o) => {
      const mat = (o as THREE.Mesh).material as THREE.Material | undefined;
      if (
        (o as THREE.Sprite).isSprite ||
        (o as THREE.Points).isPoints ||
        (o as THREE.Line).isLine ||
        (mat && !Array.isArray(mat) && mat.transparent && !mat.depthWrite)
      )
        this.hidden.push(o);
    });
    for (const o of this.hidden) o.visible = false;
    super.render(r, w, rb, dt, mask);
    for (const o of this.hidden) o.visible = true;
  }
}
let bokeh: PhotoBokeh | null = null;
function useDof(on: boolean) {
  if (on && !bokeh) {
    bokeh = new PhotoBokeh(scene, camera, { focus: ps.focus, aperture: 0.0009, maxblur: 0.009 });
    composer.insertPass(bokeh, 1); // right after the scene: blur before shafts, bloom and grade
  }
  if (bokeh) bokeh.enabled = on;
}

// ---------------------------------------------------------------- input of our own (physical keys)
const keys = new Set<string>();
const hit = new Set<string>();
let drag: { x: number; y: number } | null = null;
let dragDX = 0,
  dragDY = 0,
  wheel = 0;
const FLY_KEYS = [
  'KeyW',
  'KeyA',
  'KeyS',
  'KeyD',
  'KeyQ',
  'KeyE',
  'KeyZ',
  'KeyC',
  'ShiftLeft',
  'ShiftRight',
  'Space',
  'KeyH',
  'KeyR',
  'Escape',
];
addEventListener(
  'keydown',
  (e) => {
    if (!ps.active) return;
    const t = e.target as HTMLElement;
    if (t && t.tagName === 'SELECT') return;
    if (!e.repeat) hit.add(e.code);
    keys.add(e.code);
    if (FLY_KEYS.includes(e.code)) e.preventDefault();
  },
  true,
);
addEventListener(
  'keyup',
  (e) => {
    keys.delete(e.code);
  },
  true,
);
addEventListener('blur', () => {
  keys.clear();
  drag = null;
});
// the canvas: drag to orbit. Captured before input.ts so a click never grabs the pointer here.
addEventListener(
  'mousedown',
  (e) => {
    if (!ps.active || (e.target as HTMLElement).tagName !== 'CANVAS') return;
    e.stopPropagation();
    drag = { x: e.clientX, y: e.clientY };
    (document.activeElement as HTMLElement | null)?.blur?.();
  },
  true,
);
addEventListener('mousemove', (e) => {
  if (!ps.active || !drag) return;
  dragDX += e.clientX - drag.x;
  dragDY += e.clientY - drag.y;
  drag.x = e.clientX;
  drag.y = e.clientY;
});
addEventListener('mouseup', () => {
  drag = null;
});
addEventListener(
  'wheel',
  (e) => {
    if (!ps.active || (e.target as HTMLElement).tagName !== 'CANVAS') return;
    wheel += Math.sign(e.deltaY);
  },
  { passive: true },
);

// ---------------------------------------------------------------- the panel
const ui = document.createElement('div');
ui.id = 'photo-ui';
ui.className = 'hidden';
const flash = document.createElement('div');
flash.id = 'photo-flash';
document.body.append(ui, flash);

const row = (label: string, control: string) => `<label class="prow"><span>${label}</span>${control}</label>`;
function renderPanel() {
  ui.classList.toggle('collapsed', !ps.panel);
  ui.innerHTML = `
    <button class="ph-tab" data-ph="panel" title="Show / hide panel (H · Y)">${ps.panel ? '›' : '‹ Photo'}</button>
    <div class="ph-body">
      <h2>Photo mode</h2>
      <h3>Lens</h3>
      ${row('Field of view', `<input type="range" min="30" max="90" step="1" value="${Math.round(ps.fov)}" data-ph="fov"><em>${Math.round(ps.fov)}°</em>`)}
      ${row('Depth of field', `<input type="checkbox" ${ps.dof ? 'checked' : ''} data-ph="dof">`)}
      ${row('Focus distance', `<input type="range" min="1" max="60" step="0.5" value="${ps.focus}" data-ph="focus" ${ps.dof ? '' : 'disabled'}><em>${ps.focus.toFixed(1)} m</em>`)}
      ${row('Tilt', `<input type="range" min="-35" max="35" step="1" value="${Math.round((ps.roll * 180) / Math.PI)}" data-ph="roll"><em>${Math.round((ps.roll * 180) / Math.PI)}°</em>`)}
      <h3>Look</h3>
      <div class="ph-filters">${FILTERS.map((f) => `<button class="ph-chip${ps.filter === f ? ' on' : ''}" data-ph="filter" data-v="${f}">${f}</button>`).join('')}</div>
      ${row('Vignette', `<input type="range" min="0" max="1.2" step="0.02" value="${ps.vignette}" data-ph="vignette"><em>${Math.round((ps.vignette / 1.2) * 100)}%</em>`)}
      ${row('Time of day', `<input type="range" min="0" max="1" step="0.002" value="${daylight.time.toFixed(3)}" data-ph="time"><em>${clock(daylight.time)}</em>`)}
      <h3>The knight</h3>
      ${row('Pose', `<select data-ph="pose">${POSES.map((p) => `<option value="${p}" ${ps.pose === p ? 'selected' : ''}>${p[0].toUpperCase() + p.slice(1)}</option>`).join('')}</select>`)}
      ${row('Hide player', `<input type="checkbox" ${ps.hidePlayer ? 'checked' : ''} data-ph="hide">`)}
      <button class="pbtn primary" data-ph="shoot">Take photo</button>
      <button class="pbtn" data-ph="exit">Leave photo mode</button>
      <p class="ph-help">Drag to orbit · Wheel zoom · WASD fly · Q/E down/up · Z/C tilt · Shift faster · R reset · Space photo · H panel · Esc leave</p>
    </div>`;
}
function clock(t: number) {
  const m = Math.round(t * 24 * 60) % (24 * 60);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}
function syncRow(key: string) {
  const inp = ui.querySelector<HTMLInputElement>(`[data-ph="${key}"]`);
  if (!inp) return;
  const em = inp.parentElement?.querySelector('em');
  if (key === 'fov') {
    inp.value = String(Math.round(ps.fov));
    if (em) em.textContent = `${Math.round(ps.fov)}°`;
  }
  if (key === 'roll') {
    const d = Math.round((ps.roll * 180) / Math.PI);
    inp.value = String(d);
    if (em) em.textContent = `${d}°`;
  }
}

ui.addEventListener('input', (e) => {
  const t = e.target as HTMLInputElement;
  const k = t.dataset.ph;
  const em = t.parentElement?.querySelector('em');
  if (k === 'fov') {
    ps.fov = +t.value;
    if (em) em.textContent = `${ps.fov}°`;
  }
  if (k === 'focus') {
    ps.focus = +t.value;
    if (em) em.textContent = `${ps.focus.toFixed(1)} m`;
  }
  if (k === 'roll') {
    ps.roll = (+t.value * Math.PI) / 180;
    if (em) em.textContent = `${t.value}°`;
  }
  if (k === 'vignette') {
    ps.vignette = +t.value;
    if (em) em.textContent = `${Math.round((ps.vignette / 1.2) * 100)}%`;
  }
  if (k === 'time') {
    setTimeOfDay(+t.value);
    if (em) em.textContent = clock(+t.value);
  }
  if (k === 'dof') {
    ps.dof = t.checked;
    useDof(ps.dof);
    renderPanel();
  }
  if (k === 'hide') ps.hidePlayer = t.checked;
  if (k === 'pose') setPose(t.value as PoseName);
});
ui.addEventListener('change', (e) => {
  const t = e.target as HTMLElement;
  if (t.tagName !== 'SELECT') t.blur();
});
ui.addEventListener('click', (e) => {
  const b = (e.target as HTMLElement).closest<HTMLElement>('[data-ph]');
  const k = b?.dataset.ph;
  if (!k || b.tagName === 'INPUT' || b.tagName === 'SELECT') return;
  if (k === 'panel') togglePanel();
  if (k === 'filter') setFilter(b.dataset.v as Filter);
  if (k === 'shoot') ps.shoot = true;
  if (k === 'exit') exitPhoto();
  b.blur();
});

function togglePanel() {
  ps.panel = !ps.panel;
  renderPanel();
}
function setFilter(f: Filter) {
  ps.filter = f;
  for (const c of ui.querySelectorAll<HTMLElement>('.ph-chip')) c.classList.toggle('on', c.dataset.v === f);
}
function setPose(p: PoseName) {
  ps.pose = p;
  if (p === 'as is' && saved.posed) restoreModel();
  const sel = ui.querySelector<HTMLSelectElement>('[data-ph="pose"]');
  if (sel && sel.value !== p) sel.value = p;
}

// ---------------------------------------------------------------- poses
const VICTORY = {
  ...samplePose(SWINGS.rising, 0.62, IDLE_POSE),
  crouch: 0,
  stance: 0.35,
  tp: -0.12,
  ty: 0.1,
  hy: 0.1,
  lx: 0.15,
  ly: 0,
  lz: 0.55,
  lel: -1.7,
};
function poseState(p: PoseName): AnimState {
  const base: AnimState = { speed: 0, grounded: true, combat: false, look: 0, lookPitch: 0 };
  if (p === 'ready') return { ...base, combat: true };
  if (p === 'wave') return { ...base, wave: 1 };
  if (p === 'sit') return { ...base, sit: 1, sitY: 0.12 };
  if (p === 'victory') return { ...base, combat: true, action: VICTORY, actionWeight: 1, lookPitch: -0.25 };
  return base;
}

// ---------------------------------------------------------------- enter / leave
export const photoActive = () => ps.active;

/** Open photo mode; `exit` runs after everything is restored (reopen the pause card, or resume). */
export function enterPhoto(exit: () => void) {
  if (ps.active || !game.player) return;
  ps.active = true;
  onExit = exit;
  saved.mode = game.mode;
  game.mode = 'menu';
  saved.camPos.copy(camera.position);
  saved.camQuat.copy(camera.quaternion);
  saved.fov = camera.fov;
  const u = grade.uniforms;
  saved.vignette = u.uVignette.value;
  saved.sat = u.uSaturation.value;
  saved.tint.copy(u.uTint.value as THREE.Color);
  saved.exposure = renderer.toneMappingExposure;
  saved.time = daylight.time;
  saved.daySpeed = daylight.speed;
  saved.playerVisible = game.player.model.root.visible;
  snapshotModel();
  if (document.pointerLockElement) document.exitPointerLock?.();

  // start from the current shot: orbit the knight's chest at the camera's distance
  const p = game.player.position;
  ps.pivot.set(p.x, p.y + 1.3, p.z);
  const off = camera.position.clone().sub(ps.pivot);
  ps.dist = clamp(off.length(), 1.2, 10);
  ps.yaw = Math.atan2(off.x, off.z);
  ps.pitch = Math.asin(clamp(off.y / (off.length() || 1), -0.99, 0.99));
  ps.fov = camera.fov;
  ps.roll = 0;
  ps.vignette = saved.vignette;
  ps.focus = +clamp(ps.dist, 1, 60).toFixed(1);
  ps.filter = 'none';
  ps.hidePlayer = false;
  ps.pose = 'as is';
  ps.frames = 0;
  ps.shoot = false;
  keys.clear();
  hit.clear();
  dragDX = dragDY = wheel = 0;
  input.consumeMouse();

  camTakeover.fn = driveCamera;
  document.body.classList.add('photo-mode');
  renderPanel();
  ui.classList.remove('hidden');
  sfx.open();
}

export function exitPhoto() {
  if (!ps.active) return;
  ps.active = false;
  camTakeover.fn = null;
  useDof(false);
  camera.position.copy(saved.camPos);
  camera.quaternion.copy(saved.camQuat);
  camera.fov = saved.fov;
  camera.updateProjectionMatrix();
  const u = grade.uniforms;
  u.uVignette.value = saved.vignette;
  u.uSaturation.value = saved.sat;
  (u.uTint.value as THREE.Color).copy(saved.tint);
  renderer.toneMappingExposure = saved.exposure;
  if (daylight.time !== saved.time) setTimeOfDay(saved.time);
  daylight.speed = saved.daySpeed;
  restoreModel();
  game.player.model.root.visible = saved.playerVisible;
  ui.classList.add('hidden');
  document.body.classList.remove('photo-mode');
  flash.classList.remove('on');
  input.consumeMouse();
  game.mode = saved.mode;
  const f = onExit;
  onExit = null;
  f?.();
}

// ---------------------------------------------------------------- per frame
const _v = new THREE.Vector3(),
  _fwd = new THREE.Vector3(),
  _right = new THREE.Vector3(),
  _dir = new THREE.Vector3();

/** Replaces the follow camera while photo mode is open (camera.ts calls it). */
function driveCamera(dt: number) {
  ps.frames++;
  input.consumeMouse(); // the game's own look input means nothing here
  const pad = padState();
  const live = ps.frames > 2; // a button that opened photo mode must not also fire in it
  const btn = (i: number) => live && pad.connected && pad.pressed[i];

  // orbit: mouse drag or right stick
  ps.yaw -= dragDX * 0.0042;
  ps.pitch = clamp(ps.pitch + dragDY * 0.0042, -1.2, 1.45);
  dragDX = dragDY = 0;
  if (pad.connected) {
    ps.yaw -= pad.rs.x * 2.2 * dt;
    ps.pitch = clamp(ps.pitch + pad.rs.y * 1.6 * dt, -1.2, 1.45);
  }
  // FOV: wheel or D-pad up/down
  if (wheel) {
    ps.fov = clamp(ps.fov + wheel * 2.5, 30, 90);
    wheel = 0;
    syncRow('fov');
  }
  if (pad.connected && (pad.buttons[BTN.UP] || pad.buttons[BTN.DOWN])) {
    ps.fov = clamp(ps.fov + (pad.buttons[BTN.DOWN] ? 30 : -30) * dt, 30, 90);
    syncRow('fov');
  }
  // roll: Z/C or the bumpers
  const rollIn =
    (keys.has('KeyC') ? 1 : 0) -
    (keys.has('KeyZ') ? 1 : 0) +
    (pad.connected ? (pad.buttons[BTN.RB] ? 1 : 0) - (pad.buttons[BTN.LB] ? 1 : 0) : 0);
  if (rollIn) {
    ps.roll = clamp(ps.roll + rollIn * 0.9 * dt, -0.61, 0.61);
    syncRow('roll');
  }

  // fly the pivot: WASD / left stick along the view, Q/E or the triggers down/up
  const fast = keys.has('ShiftLeft') || keys.has('ShiftRight') ? 2.6 : 1;
  let mx = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  let mz = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  let my = (keys.has('KeyE') ? 1 : 0) - (keys.has('KeyQ') ? 1 : 0);
  if (pad.connected) {
    mx += pad.ls.x;
    mz -= pad.ls.y;
    my += (pad.buttons[BTN.RT] ? 1 : 0) - (pad.buttons[BTN.LT] ? 1 : 0);
  }
  _fwd.set(-Math.sin(ps.yaw), 0, -Math.cos(ps.yaw));
  _right.set(-_fwd.z, 0, _fwd.x);
  const speed = 3.2 * fast * dt;
  ps.pivot.addScaledVector(_fwd, mz * speed).addScaledVector(_right, mx * speed);
  ps.pivot.y += my * speed;
  // the pivot stays near the knight and above ground
  const pp = game.player.position;
  _v.copy(ps.pivot).sub(pp);
  if (_v.length() > RANGE - 1) ps.pivot.copy(pp).add(_v.setLength(RANGE - 1));
  ps.pivot.y = Math.max(ps.pivot.y, heightAt(ps.pivot.x, ps.pivot.z) + 0.25);

  // camera on its orbit, held inside the 15 m bubble and above the terrain
  _dir.set(Math.sin(ps.yaw) * Math.cos(ps.pitch), Math.sin(ps.pitch), Math.cos(ps.yaw) * Math.cos(ps.pitch));
  const pos = _v.copy(ps.pivot).addScaledVector(_dir, ps.dist);
  const toP = pos.clone().sub(pp);
  if (toP.length() > RANGE) pos.copy(pp).add(toP.setLength(RANGE));
  pos.y = Math.max(pos.y, heightAt(pos.x, pos.z) + 0.3);
  camera.position.lerp(pos, ps.frames < 2 ? 1 : damp(18, dt));
  camera.up.set(0, 1, 0);
  camera.lookAt(ps.pivot);
  if (ps.roll) camera.rotateZ(ps.roll);
  camera.fov += (ps.fov - camera.fov) * (ps.frames < 2 ? 1 : damp(14, dt));
  camera.updateProjectionMatrix();

  // pad shortcuts and keys
  if (btn(BTN.LEFT) || btn(BTN.RIGHT)) {
    const i = FILTERS.indexOf(ps.filter) + (btn(BTN.RIGHT) ? 1 : -1);
    setFilter(FILTERS[(i + FILTERS.length) % FILTERS.length]);
  }
  if (btn(BTN.X)) {
    ps.hidePlayer = !ps.hidePlayer;
    const c = ui.querySelector<HTMLInputElement>('[data-ph="hide"]');
    if (c) c.checked = ps.hidePlayer;
  }
  if (btn(BTN.Y) || hit.has('KeyH')) togglePanel();
  if (btn(BTN.A) || hit.has('Space')) ps.shoot = true;
  if (hit.has('KeyR') || (live && pad.connected && pad.pressed[BTN.R3])) {
    ps.pivot.set(pp.x, pp.y + 1.3, pp.z);
    ps.roll = 0;
    ps.fov = saved.fov;
    ps.dist = 4;
    syncRow('roll');
    syncRow('fov');
  }

  // the knight: pose and visibility
  game.player.model.root.visible = !ps.hidePlayer && saved.playerVisible;
  if (ps.pose !== 'as is') {
    saved.posed = true;
    game.player.model.update(dt, poseState(ps.pose));
  }
}

/** After the world's own grade for this frame (pause.ts calls this): filter, vignette, the shot itself, leaving. */
export function updatePhoto() {
  if (!ps.active) return;
  const pad = padState();
  const live = ps.frames > 2;
  if (hit.has('Escape') || (live && pad.connected && (pad.pressed[BTN.B] || pad.pressed[BTN.START]))) {
    hit.clear();
    exitPhoto();
    return;
  }

  const u = grade.uniforms,
    L = LOOK[ps.filter];
  u.uSaturation.value = L.abs ? L.sat : u.uSaturation.value * L.sat;
  const tint = u.uTint.value as THREE.Color;
  if (L.abs) {
    const l = tint.r * 0.3 + tint.g * 0.55 + tint.b * 0.15;
    tint.setScalar(l);
  }
  tint.multiply(_tint.setRGB(...L.tint));
  renderer.toneMappingExposure *= L.exp;
  u.uVignette.value = ps.vignette;
  if (bokeh && ps.dof) (bokeh.uniforms as Record<string, THREE.IUniform>).focus.value = ps.focus;

  if (ps.shoot) {
    ps.shoot = false;
    takePhoto();
  }
  hit.clear();
}
const _tint = new THREE.Color();

function takePhoto() {
  composer.render(); // a fresh frame: the panel is HTML, so the canvas is already clean
  const url = renderer.domElement.toDataURL('image/png');
  const d = new Date(),
    z = (n: number) => String(n).padStart(2, '0');
  const a = document.createElement('a');
  a.href = url;
  a.download = `emberfall-${d.getFullYear()}${z(d.getMonth() + 1)}${z(d.getDate())}-${z(d.getHours())}${z(d.getMinutes())}${z(d.getSeconds())}.png`;
  document.body.appendChild(a);
  a.click();
  a.remove();
  // shutter: a soft white blink and two quick clicks
  flash.classList.remove('on');
  void flash.offsetWidth;
  flash.classList.add('on');
  sfx.click();
  setTimeout(() => sfx.click(), 70);
}
