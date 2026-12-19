import * as THREE from 'three';
import { input } from '../core/input';
import { sfx, music, installUiSounds } from '../core/audio';
import { angleDelta, smoothstep } from '../core/math';
import { game } from './state';
import { quest } from './story';
import { pursePos } from './purse';
import { fishing, sellCatch } from './fishing';
import { horse, ride, HORSE_NAME } from '../actors/horse';
import { inCrypt } from '../world/layout';
import { mausoleumDoor } from '../world/fen/graveyard';
import { ui } from './ui';
import { bought, gearHooks } from './gearState';
import { shrines } from './interact';
import { fx, damageNumber } from './fx';
import { progress, spendGold, addPotion, upgradeFlask } from './progress';
import { MAP_SPAN, FOG_N, revealed, paintMask, fogVersion, updateFog } from './fog';
import { updateHud } from './hud';
import {
  heightAt,
  roadDistance,
  edgeRadius,
  ZONE_NAMES,
  type Zone,
  CITY,
  CASTLE,
  LAKE,
  FOREST_W,
  FOREST_E,
  FOREST_S,
  PINES_W,
  MARSH,
  MARSH_WATER,
  HAMLET,
  BANDITS,
  GRAVEYARD,
  RUINS,
  STONES,
  distCastle,
} from '../world/layout';

const $ = (id: string) => document.getElementById(id)!;

// ======================================================================
// Places: what the compass and the map know about
// ======================================================================
export interface Place {
  name: string;
  zone?: Zone;
  x: number;
  z: number;
  kind: 'town' | 'danger' | 'boss' | 'shop' | 'quest' | 'poi';
}
export const places: Place[] = [
  { name: 'Emberfall', zone: 'city', x: CITY.x, z: CITY.z, kind: 'town' },
  { name: 'Millbrook', zone: 'hamlet', x: HAMLET.x, z: HAMLET.z, kind: 'town' },
  { name: 'Ravenhold Keep', zone: 'castle', x: CASTLE.x, z: CASTLE.z, kind: 'danger' },
  { name: 'Redcap Hollow', zone: 'bandits', x: BANDITS.x, z: BANDITS.z, kind: 'danger' },
  { name: 'Hollow Rest', zone: 'graveyard', x: GRAVEYARD.x, z: GRAVEYARD.z, kind: 'danger' },
  { name: 'The Old Watch', zone: 'ruins', x: RUINS.x, z: RUINS.z, kind: 'danger' },
  { name: 'Ninefold Stones', zone: 'stones', x: STONES.x, z: STONES.z, kind: 'poi' },
  { name: 'Mirrormere', zone: 'lake', x: LAKE.x, z: LAKE.z, kind: 'poi' },
  { name: 'Waystation', x: 128, z: -2, kind: 'shop' },
  { name: 'The Emberheart', x: 170, z: 85, kind: 'poi' },
  { name: 'Kingsfall', x: 58, z: 118, kind: 'poi' },
  { name: 'The Broken Aqueduct', x: -75, z: -77, kind: 'poi' },
  { name: "Sellsword's Tower", x: 74, z: -119, kind: 'poi' },
  { name: 'The Lone Oak', x: -16, z: -29, kind: 'poi' },
];
/**
 * Bosses register here so the map can mark their lairs. `hunt` marks an accepted
 * hunt-board contract: the compass shows it at any distance, like the quest.
 */
export const lairs: { name: string; pos: THREE.Vector3; alive: () => boolean; hunt?: boolean }[] = [];
/** Where the current quest wants you to go (set by the story every frame). */
export const questTarget = { pos: null as THREE.Vector3 | null };
/**
 * Where distances and bearings to overworld places are measured from: the player, or
 * the mausoleum door while underground in the barrow (which lies far off the map).
 */
export function navOrigin(): { x: number; z: number } {
  const p = game.player.position;
  return inCrypt(p.x, p.z) ? mausoleumDoor.pos : p;
}

// ======================================================================
// Compass bar
// ======================================================================
const compass = $('compass');
const strip = $('compass-strip');
const HALF_FOV = Math.PI * 0.55;
const W = 520;
// bearings are atan2(dx, dz), the camera's convention: S = +z = 0, E = +x = pi/2, N = -z = pi
const ticks: { el: HTMLElement; a: number }[] = [];
for (const [label, a] of [
  ['N', Math.PI],
  ['NE', Math.PI * 0.75],
  ['E', Math.PI / 2],
  ['SE', Math.PI / 4],
  ['S', 0],
  ['SW', -Math.PI / 4],
  ['W', -Math.PI / 2],
  ['NW', -Math.PI * 0.75],
] as const) {
  const el = document.createElement('div');
  el.className = `ctick${label.length === 1 ? ' major' : ''}`;
  el.textContent = label;
  strip.appendChild(el);
  ticks.push({ el, a });
}
for (let i = 0; i < 24; i++) {
  const el = document.createElement('div');
  el.className = 'ctick minor';
  strip.appendChild(el);
  ticks.push({ el, a: (i / 24) * Math.PI * 2 + Math.PI / 24 });
}
type Pin = { el: HTMLElement; label: HTMLElement };
const pinPool: Pin[] = [];
function pin(i: number): Pin {
  while (pinPool.length <= i) {
    const el = document.createElement('div');
    el.className = 'cpin';
    const label = document.createElement('small');
    el.appendChild(label);
    strip.appendChild(el);
    pinPool.push({ el, label });
  }
  return pinPool[i];
}
/**
 * Screen x (0..W) of a bearing on the strip, or null when it's out of view.
 * The camera looks along (sin yaw, cos yaw) and its right is (-cos yaw, sin yaw), so a
 * bearing b lies to the right by sin(yaw - b) = -sin(angleDelta(yaw, b)): right is -d.
 */
function stripX(bearing: number, yaw: number): number | null {
  const d = angleDelta(yaw, bearing);
  return Math.abs(d) < HALF_FOV ? (-d / HALF_FOV) * (W / 2) + W / 2 : null;
}
function placeOnStrip(el: HTMLElement, bearing: number, yaw: number) {
  const x = stripX(bearing, yaw);
  el.style.display = x == null ? 'none' : '';
  if (x != null) {
    el.style.transform = `translateX(${x}px)`;
    el.style.opacity = String(1 - smoothstep(HALF_FOV * 0.7, HALF_FOV, Math.abs(angleDelta(yaw, bearing))));
  }
  return x != null;
}
// rough caption width at 10px system-ui: enough to keep two captions apart
const capWidth = (t: string) => t.length * 5.6 + 6;

function updateCompass() {
  const p = navOrigin();
  const yaw = game.camYaw;
  for (const t of ticks) placeOnStrip(t.el, t.a, yaw);
  let n = 0;
  // captions: the quest's and the contract's always, plus the one other marker closest to the middle
  // (each only if it doesn't run into a caption already placed)
  const caps: { i: number; x: number; text: string; prio: number }[] = [];
  const show = (x: number, z: number, cls: string, text: string, prio = 0) => {
    const pn = pin(n++);
    pn.el.className = `cpin ${cls}`;
    pn.label.textContent = '';
    const d = Math.hypot(x - p.x, z - p.z);
    const bearing = Math.atan2(x - p.x, z - p.z);
    const sx = stripX(bearing, yaw);
    placeOnStrip(pn.el, bearing, yaw);
    if (sx != null)
      caps.push({
        i: n - 1,
        x: sx,
        text: text ? `${text} · ${Math.round(d)}m` : `${Math.round(d)}m`,
        prio: prio || -Math.abs(sx - W / 2),
      });
  };
  if (questTarget.pos) show(questTarget.pos.x, questTarget.pos.z, 'quest', '', 2000);
  for (const l of lairs) {
    if (!l.alive()) continue;
    const d = Math.hypot(l.pos.x - p.x, l.pos.z - p.z);
    if (l.hunt) show(l.pos.x, l.pos.z, 'boss hunt', l.name, 1000);
    else if (d < 120) show(l.pos.x, l.pos.z, 'boss', l.name);
  }
  for (const s of shrines) {
    const d = Math.hypot(s.pos.x - p.x, s.pos.z - p.z);
    if (s.found ? d < 160 && d > 6 : d < 70)
      show(s.pos.x, s.pos.z, s.found ? 'shrine' : 'shrine unknown', s.found ? s.name : '');
  }
  for (const pl of places) {
    const d = Math.hypot(pl.x - p.x, pl.z - p.z);
    if (d < 240 && d > 30) show(pl.x, pl.z, pl.kind, pl.name);
  }
  const purse = pursePos();
  if (purse) show(purse.x, purse.z, 'purse', 'Your purse', 1500);
  if (horse && !ride.on) {
    const d = Math.hypot(horse.pos.x - p.x, horse.pos.z - p.z);
    if (d > 12 && d < 220) show(horse.pos.x, horse.pos.z, 'horse', HORSE_NAME);
  }
  for (let i = n; i < pinPool.length; i++) pinPool[i].el.style.display = 'none';
  // the pinned targets get their captions first; then the single marker nearest the middle,
  // if it's near enough (about 0.22 rad) and has room
  caps.sort((a, b) => b.prio - a.prio);
  const placed: { x: number; w: number }[] = [];
  let extra = 0;
  for (const c of caps) {
    if (c.prio < 500 && (extra >= 1 || -c.prio > (0.22 * (W / 2)) / HALF_FOV)) continue;
    const w = capWidth(c.text);
    // slide the caption in from the strip's ends, which fade out under the mask
    const lo = W * 0.12 + w / 2,
      hi = W * 0.88 - w / 2;
    const x = lo > hi ? W / 2 : Math.min(hi, Math.max(lo, c.x));
    if (placed.some((q) => Math.abs(q.x - x) < (q.w + w) / 2 + 6)) continue;
    placed.push({ x, w });
    if (c.prio < 500) extra++;
    const lab = pinPool[c.i].label;
    lab.textContent = c.text;
    lab.style.transform = Math.abs(x - c.x) > 0.5 ? `translateX(${(x - c.x).toFixed(1)}px)` : '';
  }
}

// ======================================================================
// World map (M): painted from the terrain, with fast travel between shrines
// ======================================================================
const mapEl = $('worldmap');
const mapCanvas = $('map-canvas') as HTMLCanvasElement;
const mapPins = $('map-pins');
const mapHint = $('map-hint');
const mapWrap = mapEl.querySelector('.map-wrap') as HTMLElement;
const mapInner = mapEl.querySelector('.map-inner') as HTMLElement;
const fogCanvas = $('map-fog') as HTMLCanvasElement;
const SPAN = MAP_SPAN; // world units from center to the map edge
let mapBaked = false;

function bakeMap() {
  const N = 448;
  mapCanvas.width = mapCanvas.height = N;
  const ctx = mapCanvas.getContext('2d')!;
  const img = ctx.createImageData(N, N);
  const c = new THREE.Color(),
    tmp = new THREE.Color();
  const parchment = new THREE.Color(0xe8d6a8);
  const forests = [FOREST_W, FOREST_E, FOREST_S, PINES_W];
  for (let j = 0; j < N; j++) {
    for (let i = 0; i < N; i++) {
      const x = ((i / (N - 1)) * 2 - 1) * SPAN,
        z = ((j / (N - 1)) * 2 - 1) * SPAN;
      const h = heightAt(x, z);
      // hillshade from the slope toward the north-west light
      const hx = (heightAt(x + 4, z) - heightAt(x - 4, z)) / 2,
        hz = (heightAt(x, z + 4) - heightAt(x, z - 4)) / 2;
      const shade = 1 + (-hx - hz) * 0.06;
      c.setHex(0x9bbf6a);
      const forest = Math.max(
        ...forests.map((f) => 1 - smoothstep(f.r * 0.75, f.r * 1.05, Math.hypot(x - f.x, z - f.z))),
      );
      c.lerp(tmp.setHex(0x4c7a3a), forest * 0.85);
      const fen = 1 - smoothstep(MARSH.r * 0.6, MARSH.r * 1.15, Math.hypot(x - MARSH.x, z - MARSH.z));
      c.lerp(tmp.setHex(0x6f7a46), fen * 0.8);
      c.lerp(tmp.setHex(0xa89a88), smoothstep(8, 16, h));
      c.lerp(tmp.setHex(0xf4f1ea), smoothstep(26, 38, h));
      if (Math.hypot(x - LAKE.x, z - LAKE.z) < LAKE.r || (fen > 0.2 && h < MARSH_WATER + 0.05))
        c.setHex(fen > 0.2 ? 0x4a6a62 : 0x5a9ab8);
      if (roadDistance(x, z) < 2.6) c.setHex(0xb08a5a);
      if (Math.hypot(x - CITY.x, z - CITY.z) < CITY.r * 0.6 || distCastle(x, z) < CASTLE.half)
        c.lerp(tmp.setHex(0x8a7e72), 0.7);
      c.multiplyScalar(shade);
      // age it like an old parchment map, darker past the edge of the world
      c.lerp(parchment, 0.28);
      const r = Math.hypot(x, z),
        edge = edgeRadius(x, z);
      c.multiplyScalar(1 - smoothstep(edge - 30, edge + 10, r) * 0.25);
      const k = (j * N + i) * 4;
      img.data[k] = Math.min(255, c.r * 255);
      img.data[k + 1] = Math.min(255, c.g * 255);
      img.data[k + 2] = Math.min(255, c.b * 255);
      img.data[k + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  mapBaked = true;
}

const toMap = (x: number, z: number) => [((x / SPAN) * 0.5 + 0.5) * 100, ((z / SPAN) * 0.5 + 0.5) * 100];

// ---------- fog of war: unexplored land lies under blank, faintly inked parchment ----------
const FOG_PX = 384;
let fogPaper: HTMLCanvasElement | null = null;
let fogDrawn = -1;
const fogMask = document.createElement('canvas');
fogMask.width = fogMask.height = FOG_N;
function paperTexture() {
  const c = document.createElement('canvas');
  c.width = c.height = FOG_PX;
  const g = c.getContext('2d')!;
  const grad = g.createRadialGradient(FOG_PX / 2, FOG_PX / 2, FOG_PX * 0.1, FOG_PX / 2, FOG_PX / 2, FOG_PX * 0.75);
  grad.addColorStop(0, '#e2cfa2');
  grad.addColorStop(1, '#c8ad78');
  g.fillStyle = grad;
  g.fillRect(0, 0, FOG_PX, FOG_PX);
  // fibres and blotches, seeded so it looks the same every time
  let seed = 7;
  const rnd = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  for (let i = 0; i < 2600; i++) {
    g.fillStyle = rnd() < 0.5 ? 'rgba(120, 84, 40, 0.07)' : 'rgba(255, 246, 220, 0.08)';
    g.fillRect(rnd() * FOG_PX, rnd() * FOG_PX, 1 + rnd() * 3, 1 + rnd() * 1.5);
  }
  for (let i = 0; i < 26; i++) {
    const x = rnd() * FOG_PX,
      y = rnd() * FOG_PX,
      r = 10 + rnd() * 40;
    const b = g.createRadialGradient(x, y, 0, x, y, r);
    b.addColorStop(0, 'rgba(140, 100, 50, 0.08)');
    b.addColorStop(1, 'rgba(140, 100, 50, 0)');
    g.fillStyle = b;
    g.fillRect(x - r, y - r, r * 2, r * 2);
  }
  // faint hatching, as if a cartographer had only sketched the unknown
  g.strokeStyle = 'rgba(110, 76, 36, 0.06)';
  g.lineWidth = 1;
  for (let i = -FOG_PX; i < FOG_PX * 2; i += 7) {
    g.beginPath();
    g.moveTo(i, 0);
    g.lineTo(i + FOG_PX * 0.5, FOG_PX);
    g.stroke();
  }
  return c;
}
function drawFog() {
  if (fogDrawn === fogVersion()) return;
  fogDrawn = fogVersion();
  fogPaper ??= paperTexture();
  fogCanvas.width = fogCanvas.height = FOG_PX;
  const g = fogCanvas.getContext('2d')!;
  g.drawImage(fogPaper, 0, 0);
  paintMask(fogMask.getContext('2d')!);
  g.globalCompositeOperation = 'destination-out';
  g.filter = `blur(${(FOG_PX / FOG_N) * 1.4}px)`;
  g.imageSmoothingEnabled = true;
  g.drawImage(fogMask, 0, 0, FOG_PX, FOG_PX);
  g.filter = 'none';
  g.globalCompositeOperation = 'source-over';
}

// ---------- zoom (wheel, toward the cursor) and drag to pan ----------
const view = { z: 1, x: 0, y: 0 };
const MAX_ZOOM = 2.6;
function applyView() {
  const w = mapWrap.clientWidth;
  view.x = Math.min(0, Math.max(w - w * view.z, view.x));
  view.y = Math.min(0, Math.max(w - w * view.z, view.y));
  mapInner.style.transform = `translate(${view.x}px, ${view.y}px) scale(${view.z})`;
  mapInner.style.setProperty('--iz', String(1 / view.z));
  mapWrap.classList.toggle('zoomed', view.z > 1.01);
}
function zoomAt(mx: number, my: number, z: number) {
  z = Math.min(MAX_ZOOM, Math.max(1, z));
  // keep the point under the cursor fixed
  view.x = mx - ((mx - view.x) / view.z) * z;
  view.y = my - ((my - view.y) / view.z) * z;
  view.z = z;
  applyView();
}
mapWrap.addEventListener(
  'wheel',
  (e) => {
    e.preventDefault();
    const r = mapWrap.getBoundingClientRect();
    zoomAt(e.clientX - r.left, e.clientY - r.top, view.z * Math.pow(1.0018, -e.deltaY));
  },
  { passive: false },
);
let drag: { x: number; y: number; vx: number; vy: number; moved: number } | null = null;
mapWrap.addEventListener('pointerdown', (e) => {
  if (e.button !== 0) return;
  drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y, moved: 0 };
});
addEventListener('pointermove', (e) => {
  if (!drag) return;
  const dx = e.clientX - drag.x,
    dy = e.clientY - drag.y;
  drag.moved = Math.max(drag.moved, Math.hypot(dx, dy));
  if (drag.moved > 4 && view.z > 1.01) {
    mapWrap.classList.add('dragging');
    view.x = drag.vx + dx;
    view.y = drag.vy + dy;
    applyView();
  }
});
addEventListener('pointerup', () => {
  // let the click that ends a drag know it was a drag
  if (drag && drag.moved > 4) {
    dragged = true;
    setTimeout(() => (dragged = false), 0);
  }
  drag = null;
  mapWrap.classList.remove('dragging');
});
let dragged = false;
mapWrap.addEventListener('dblclick', (e) => {
  const r = mapWrap.getBoundingClientRect();
  zoomAt(e.clientX - r.left, e.clientY - r.top, view.z > 1.5 ? 1 : 2.2);
});

function nearEnemies() {
  const p = game.player.position;
  return game.enemies.some((e) => e.engaged && e.position.distanceTo(p) < 35);
}

let mapOpen = false;
function openMap() {
  if (!mapBaked) bakeMap();
  mapOpen = true;
  game.mode = 'menu';
  mapEl.classList.remove('hidden');
  mapEl.classList.remove('opening');
  void mapEl.offsetWidth;
  mapEl.classList.add('opening');
  document.exitPointerLock?.();
  drawFog();
  view.z = 1;
  view.x = view.y = 0;
  applyView();
  drawMapPins();
  sfx.open();
}
function closeMap(quiet = false) {
  mapOpen = false;
  mapEl.classList.add('hidden');
  if (!quiet) sfx.close();
  if (game.mode === 'menu') game.mode = 'play';
}

function drawMapPins() {
  mapPins.innerHTML = '';
  const add = (x: number, z: number, cls: string, html: string, title = '') => {
    const [u, v] = toMap(x, z);
    const el = document.createElement('div');
    el.className = `mpin ${cls}`;
    // labels keep a fixed size on screen while the map zooms
    el.style.left = `${u}%`;
    el.style.top = `${v}%`;
    el.innerHTML = html;
    if (title) el.title = title;
    mapPins.appendChild(el);
    return el;
  };
  // a place with a boss lair on it lifts its name above the lair's marker
  // towns are common knowledge; everything else must be found first
  const known = (x: number, z: number, slack = 2) => revealed(x, z, slack);
  for (const pl of places) {
    if (pl.kind !== 'town' && !known(pl.x, pl.z)) continue;
    const crowded = lairs.some((l) => l.alive() && Math.hypot(l.pos.x - pl.x, l.pos.z - pl.z) < 26);
    add(pl.x, pl.z, `label ${pl.kind}${crowded ? ' above' : ''}`, `<i></i><span>${pl.name}</span>`);
  }
  const region = (x: number, z: number, cls: string, name: string) => {
    if (known(x, z, 4)) add(x, z, `label region${cls}`, `<span>${name}</span>`);
  };
  for (const [zone, at] of [
    ['forestW', FOREST_W],
    ['forestE', FOREST_E],
  ] as const)
    region(at.x, at.z, '', ZONE_NAMES[zone][0]);
  region(MARSH.x + 18, MARSH.z - 22, '', ZONE_NAMES.marsh[0]);
  region(FOREST_S.x + 6, FOREST_S.z + 16, ' small', 'Bramblewood');
  region(PINES_W.x, PINES_W.z, ' small', 'The Dark Pines');
  for (const l of lairs) if (l.alive() && known(l.pos.x, l.pos.z)) add(l.pos.x, l.pos.z, 'boss', '<i></i>', l.name);
  const danger = nearEnemies();
  const found = [...Array(12).keys()].filter((i) => quest.shards & (1 << i)).length;
  mapHint.innerHTML =
    (danger ? '<b class="warn">Enemies are near: you cannot travel now</b>' : 'Click a discovered shrine to travel') +
    ` · Scroll to zoom, drag to pan · <b>M</b> / <b>Esc</b> close · Ember Shards <b>${found}/12</b>`;
  for (const s of shrines) {
    if (!s.found && !known(s.pos.x, s.pos.z)) continue;
    const el = add(
      s.pos.x,
      s.pos.z,
      `shrine${s.found ? '' : ' unknown'}${s.found && danger ? ' blocked' : ''}`,
      `<i></i><span>${s.found ? s.name : '?'}</span>`,
    );
    if (s.found && !danger) {
      el.setAttribute('role', 'button');
      el.addEventListener('click', () => {
        if (!dragged) travel(s);
      });
    }
  }
  if (questTarget.pos) add(questTarget.pos.x, questTarget.pos.z, 'quest', '<i></i>');
  if (horse && !ride.on) add(horse.pos.x, horse.pos.z, 'horse', '<i></i>', `${HORSE_NAME} (G to whistle)`);
  const p = game.player;
  // underground in the barrow: show the player at its door
  const under = inCrypt(p.position.x, p.position.z);
  const me = add(
    under ? mausoleumDoor.pos.x : p.position.x,
    under ? mausoleumDoor.pos.z : p.position.z,
    'me',
    '<b class="cone"></b><em class="ring"></em><i><svg viewBox="0 0 24 24"><path d="M12 2 L20 21 L12 16.5 L4 21 Z"/></svg></i>',
  );
  (me.querySelector('i') as HTMLElement).style.transform = `rotate(${Math.PI - p.yaw}rad)`;
  (me.querySelector('.cone') as HTMLElement).style.transform = `rotate(${Math.PI - game.camYaw}rad)`;
  declutterMap();
}

/**
 * Names must not sit under pins (the player's arrow, a lair's skull, a shrine) or on each other.
 * Each label, most important first, tries its own spot, then a little lower, then above its
 * marker; if every spot is taken it hides until hovered.
 */
function declutterMap() {
  const scale = mapInner.getBoundingClientRect().width / (mapInner.offsetWidth || 1) || 1;
  type Box = { l: number; t: number; r: number; b: number };
  const box = (e: Element, pad = 0): Box => {
    const r = e.getBoundingClientRect();
    return { l: r.left - pad, t: r.top - pad, r: r.right + pad, b: r.bottom + pad };
  };
  const hit = (a: Box, b: Box) => a.l < b.r && b.l < a.r && a.t < b.b && b.t < a.b;
  const pins = [...mapPins.children] as HTMLElement[];
  // the markers themselves are fixed: the player, lairs, shrines, the quest, the horse, place icons
  const taken: { b: Box; owner: HTMLElement | null }[] = [];
  for (const el of pins) {
    // (the player's arrow, not its pulsing ring, whose box breathes with the animation)
    const icon = el.querySelector('i');
    if (icon) taken.push({ b: box(icon, (el.classList.contains('me') ? 4 : 2) * scale), owner: el });
  }
  const rank = (el: HTMLElement) =>
    el.classList.contains('unknown')
      ? 4
      : el.classList.contains('shrine')
        ? 0
        : el.classList.contains('town')
          ? 1
          : el.classList.contains('region')
            ? 3
            : 2;
  const labels = pins.filter((el) => el.querySelector('span')).sort((a, b) => rank(a) - rank(b));
  for (const el of labels) {
    const span = el.querySelector('span') as HTMLElement;
    span.classList.remove('crowded');
    const ownIcon = el.querySelector('i');
    const sr = span.getBoundingClientRect();
    const h = sr.height / scale,
      w = sr.width / scale;
    const up = h + (ownIcon ? 22 : 8);
    // beside the marker (level with its icon) when above and below are both taken
    const side = w / 2 + 16,
      level = ownIcon ? -h - 2 : 0;
    let ok = false;
    for (const [dx, dy] of [
      [0, 0],
      [0, 7],
      [0, h * 0.6],
      [side, level],
      [-side, level],
      [0, h * 1.2],
      [0, -up],
      [side + 12, level],
      [-side - 12, level],
      [0, h * 1.9],
      [0, -up - h * 0.7],
      [0, h * 2.6],
    ]) {
      span.style.transform = dx || dy ? `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)` : '';
      const b = box(span);
      if (!taken.some((t) => t.owner !== el && hit(t.b, b))) {
        taken.push({ b, owner: el });
        ok = true;
        break;
      }
    }
    if (!ok) {
      span.style.transform = '';
      span.classList.add('crowded');
    }
  }
}

let travelT = -1;
let travelTo: THREE.Vector3 | null = null;
function travel(s: { pos: THREE.Vector3; name: string }) {
  closeMap(true);
  game.mode = 'menu';
  sfx.warp();
  ui.fade(true);
  travelT = 0;
  travelTo = s.pos.clone();
  fx.heal(game.player.position);
}

// ======================================================================
// Merchant
// ======================================================================
const shopEl = $('shop');
const shopList = $('shop-list');
const shopGold = $('shop-gold');
let shopOpen = false;
// what has been bought lives in gearState (the knight's model reads it to show the gear)
export { bought };
const popcount = (n: number) => {
  let c = 0;
  for (; n; n &= n - 1) c++;
  return c;
};
gearHooks.shards = () => popcount(quest.shards);
gearHooks.emberlings = () => popcount(quest.secrets);
interface Ware {
  name: string;
  desc: string;
  price: () => number;
  can: () => string | null;
  buy: () => void;
  earn?: () => number;
}
const WARES: Ware[] = [
  {
    name: 'Healing Potion',
    desc: 'Refills one charge of your flask.',
    price: () => 25,
    can: () => (progress.potions >= progress.maxPotions ? 'Flask is full' : null),
    buy: () => {
      addPotion(1);
    },
  },
  {
    name: 'Larger Flask',
    desc: 'One more potion charge, filled to the brim.',
    price: () => 120 + (progress.maxPotions - 3) * 80,
    can: () => (progress.maxPotions >= 7 ? 'Sold out' : null),
    buy: () => upgradeFlask(),
  },
  {
    name: 'Whetstone',
    desc: 'Hone your blade: +12% damage.',
    price: () => [90, 200, 380, 600][bought.edge] ?? 0,
    can: () => (bought.edge >= 4 ? 'Sold out' : null),
    buy: () => {
      bought.edge++;
      game.player.damageMult *= 1.12;
      ui.honed(bought.edge);
    },
  },
  {
    get name() {
      return ['Padded Gambeson', 'Blued Steel Plate', 'Gilded Plate'][Math.min(bought.armor, 2)];
    },
    desc: 'Better armor: +20 max health, and it shows.',
    price: () => [110, 240, 420][bought.armor] ?? 0,
    can: () => (bought.armor >= 3 ? 'Sold out' : null),
    buy: () => {
      bought.armor++;
      game.player.maxHp += 20;
      game.player.heal(20);
      game.player.armorTier(bought.armor);
    },
  },
  {
    name: 'Ember-forged Pauldrons',
    desc: 'Blackened plate quenched in ember-coal: take 10% less damage.',
    price: () => 340,
    can: () => (bought.pauldrons >= 1 ? 'Sold out' : null),
    buy: () => {
      bought.pauldrons = 1;
    },
  },
  {
    name: "Warden's Cloak",
    desc: 'Crimson, gold-hemmed: out of a fight, wounds knit twice as fast.',
    price: () => 220,
    can: () => (bought.cloak >= 1 ? 'Sold out' : null),
    buy: () => {
      bought.cloak = 1;
    },
  },
  {
    name: 'Ember Charm',
    desc: 'Spells recharge 20% faster.',
    price: () => 260,
    can: () => (bought.charm >= 1 ? 'Sold out' : null),
    buy: () => {
      bought.charm++;
      game.player.cdMult *= 0.8;
    },
  },
  {
    name: 'Sell your catch',
    get desc() {
      return fishing.catch.count
        ? `${fishing.catch.count} fish in the creel`
        : 'Bring fish from Mirrormere or Gloamfen.';
    },
    price: () => 0,
    earn: () => fishing.catch.value,
    can: () => (fishing.catch.count ? null : 'No fish'),
    buy: () => {
      sellCatch();
    },
  },
];

let shopName = 'Merchant';
let justOpened = false; // the key that opened a menu must not also close it
export function openShop(name: string) {
  shopName = name;
  shopOpen = true;
  justOpened = true;
  game.mode = 'menu';
  shopEl.classList.remove('hidden');
  shopEl.classList.remove('opening');
  void shopEl.offsetWidth;
  shopEl.classList.add('opening');
  document.exitPointerLock?.();
  drawShop();
  sfx.open();
}
function closeShop() {
  shopOpen = false;
  shopEl.classList.add('hidden');
  sfx.close();
  if (game.mode === 'menu') game.mode = 'play';
}
function drawShop() {
  $('shop-name').textContent = shopName;
  $('shop-keys').textContent = `1–${WARES.length}`; // one number key per row
  shopGold.textContent = String(progress.gold);
  shopList.innerHTML = '';
  WARES.forEach((w, i) => {
    const why = w.can();
    const price = w.price();
    const poor = !why && progress.gold < price;
    const row = document.createElement('button');
    row.className = `ware${why || poor ? ' off' : ''}`;
    row.innerHTML = `<kbd>${i + 1}</kbd><div><b>${w.name}</b><small>${w.desc}</small></div><em>${why ?? (w.earn ? `+${w.earn()}<i></i>` : `${price}<i></i>`)}</em>`;
    row.addEventListener('click', () => buy(i));
    shopList.appendChild(row);
  });
}
function buy(i: number) {
  const w = WARES[i];
  if (!w || w.can()) {
    if (w) sfx.error();
    return;
  }
  if (!spendGold(w.price())) {
    sfx.error();
    shopEl.classList.remove('shake');
    void shopEl.offsetWidth;
    shopEl.classList.add('shake');
    return;
  }
  w.buy();
  sfx.shop();
  damageNumber(game.player.position.clone().add(new THREE.Vector3(0, 2.3, 0)), w.name, 'gold');
  drawShop();
}

// ======================================================================
export function updateMenus(raw: number) {
  const p = game.player;
  updateHud(raw);
  if (game.mode === 'play' && !inCrypt(p.position.x, p.position.z)) updateFog(raw, p.position.x, p.position.z);
  // discover shrines by walking up to them
  for (const s of shrines) {
    if (!s.found && Math.hypot(s.pos.x - p.position.x, s.pos.z - p.position.z) < 14) {
      s.found = true;
      ui.toast(`Shrine discovered: ${s.name}. Travel here from the map (M).`);
      music.stinger('shrine');
    }
  }
  if (game.mode === 'play' || game.mode === 'menu') updateCompass();
  compass.classList.toggle('hidden', game.mode === 'start');

  if (travelT >= 0) {
    travelT += raw;
    if (travelT > 0.7 && travelTo) {
      const a = Math.random() * Math.PI * 2;
      p.teleport(travelTo.x + Math.cos(a) * 3.5, travelTo.z + Math.sin(a) * 3.5, a + Math.PI / 2);
      travelTo = null;
      onTravel?.();
    }
    if (travelT > 1.2) {
      ui.fade(false);
      travelT = -1;
      game.mode = 'play';
      fx.heal(p.position);
    }
    return;
  }
  if (mapOpen) {
    if (input.pressed('KeyM') || input.pressed('Escape') || input.pressed('Tab')) closeMap();
    return;
  }
  if (shopOpen) {
    if (justOpened) {
      justOpened = false;
      return;
    }
    for (let i = 0; i < WARES.length; i++) if (input.pressed(`Digit${i + 1}`)) buy(i);
    if (input.pressed('Escape') || input.pressed('KeyE') || input.pressed('Tab')) closeShop();
    return;
  }
  if (game.mode === 'play' && p.alive && (input.pressed('KeyM') || input.pressed('Tab'))) openMap();
}
let onTravel: (() => void) | null = null;
export function setTravelHandler(fn: () => void) {
  onTravel = fn;
}
export const menuOpen = () => mapOpen || shopOpen;

$('map-close').addEventListener('click', () => closeMap());
installUiSounds(); // hover / click on every button, ware, map shrine and pause row (idempotent)
$('shop-close').addEventListener('click', closeShop);
