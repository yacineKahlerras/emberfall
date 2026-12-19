// The compass bar at the top of the screen: bearing ticks, plus pins (with distance captions)
// for the quest, lairs, shrines, places, your dropped purse and your horse.
import { angleDelta, smoothstep } from '../../core/math';
import { game } from '../state';
import { pursePos } from '../purse';
import { horse, ride, HORSE_NAME } from '../../actors/horse';
import { shrines } from '../interact';
import { byId } from '../ui';
import { places, lairs, questTarget, navOrigin } from './places';

// ======================================================================
// Compass bar
// ======================================================================
export const compass = byId('compass');
const strip = byId('compass-strip');
const HALF_FOV = Math.PI * 0.55;
const STRIP_WIDTH = 520;
// bearings are atan2(dx, dz), the camera's convention: S = +z = 0, E = +x = pi/2, N = -z = pi
const ticks: { el: HTMLElement; bearing: number }[] = [];
for (const [label, bearing] of [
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
  ticks.push({ el, bearing });
}
for (let i = 0; i < 24; i++) {
  const el = document.createElement('div');
  el.className = 'ctick minor';
  strip.appendChild(el);
  ticks.push({ el, bearing: (i / 24) * Math.PI * 2 + Math.PI / 24 });
}
type Pin = { el: HTMLElement; label: HTMLElement };
const pinPool: Pin[] = [];
/** The i-th pin element on the strip, created on first use. */
function compassPin(i: number): Pin {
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
 * Screen x (0..STRIP_WIDTH) of a bearing on the strip, or null when it's out of view.
 * The camera looks along (sin yaw, cos yaw) and its right is (-cos yaw, sin yaw), so a
 * bearing b lies to the right by sin(yaw - b) = -sin(angleDelta(yaw, b)): right is -d.
 */
function stripX(bearing: number, yaw: number): number | null {
  const d = angleDelta(yaw, bearing);
  return Math.abs(d) < HALF_FOV ? (-d / HALF_FOV) * (STRIP_WIDTH / 2) + STRIP_WIDTH / 2 : null;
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
const captionWidth = (text: string) => text.length * 5.6 + 6;

export function updateCompass() {
  const origin = navOrigin();
  const yaw = game.cameraYaw;
  for (const tick of ticks) placeOnStrip(tick.el, tick.bearing, yaw);
  let pinCount = 0;
  // captions: the quest's and the contract's always, plus the one other marker closest to the middle
  // (each only if it doesn't run into a caption already placed)
  const captions: { i: number; x: number; text: string; priority: number }[] = [];
  const show = (x: number, z: number, cls: string, text: string, priority = 0) => {
    const pin = compassPin(pinCount++);
    pin.el.className = `cpin ${cls}`;
    pin.label.textContent = '';
    const distance = Math.hypot(x - origin.x, z - origin.z);
    const bearing = Math.atan2(x - origin.x, z - origin.z);
    const stripPos = stripX(bearing, yaw);
    placeOnStrip(pin.el, bearing, yaw);
    if (stripPos != null)
      captions.push({
        i: pinCount - 1,
        x: stripPos,
        text: text ? `${text} · ${Math.round(distance)}m` : `${Math.round(distance)}m`,
        priority: priority || -Math.abs(stripPos - STRIP_WIDTH / 2),
      });
  };
  if (questTarget.pos) show(questTarget.pos.x, questTarget.pos.z, 'quest', '', 2000);
  for (const lair of lairs) {
    if (!lair.alive()) continue;
    const distance = Math.hypot(lair.pos.x - origin.x, lair.pos.z - origin.z);
    if (lair.hunt) show(lair.pos.x, lair.pos.z, 'boss hunt', lair.name, 1000);
    else if (distance < 120) show(lair.pos.x, lair.pos.z, 'boss', lair.name);
  }
  for (const shrine of shrines) {
    const distance = Math.hypot(shrine.pos.x - origin.x, shrine.pos.z - origin.z);
    if (shrine.found ? distance < 160 && distance > 6 : distance < 70)
      show(shrine.pos.x, shrine.pos.z, shrine.found ? 'shrine' : 'shrine unknown', shrine.found ? shrine.name : '');
  }
  for (const place of places) {
    const distance = Math.hypot(place.x - origin.x, place.z - origin.z);
    if (distance < 240 && distance > 30) show(place.x, place.z, place.kind, place.name);
  }
  const purse = pursePos();
  if (purse) show(purse.x, purse.z, 'purse', 'Your purse', 1500);
  if (horse && !ride.isRiding) {
    const distance = Math.hypot(horse.position.x - origin.x, horse.position.z - origin.z);
    if (distance > 12 && distance < 220) show(horse.position.x, horse.position.z, 'horse', HORSE_NAME);
  }
  for (let i = pinCount; i < pinPool.length; i++) pinPool[i].el.style.display = 'none';
  // the pinned targets get their captions first; then the single marker nearest the middle,
  // if it's near enough (about 0.22 rad) and has room
  captions.sort((a, b) => b.priority - a.priority);
  const placed: { x: number; width: number }[] = [];
  let extraCount = 0;
  for (const caption of captions) {
    if (caption.priority < 500 && (extraCount >= 1 || -caption.priority > (0.22 * (STRIP_WIDTH / 2)) / HALF_FOV))
      continue;
    const width = captionWidth(caption.text);
    // slide the caption in from the strip's ends, which fade out under the mask
    const minX = STRIP_WIDTH * 0.12 + width / 2,
      maxX = STRIP_WIDTH * 0.88 - width / 2;
    const x = minX > maxX ? STRIP_WIDTH / 2 : Math.min(maxX, Math.max(minX, caption.x));
    if (placed.some((other) => Math.abs(other.x - x) < (other.width + width) / 2 + 6)) continue;
    placed.push({ x, width });
    if (caption.priority < 500) extraCount++;
    const label = pinPool[caption.i].label;
    label.textContent = caption.text;
    label.style.transform = Math.abs(x - caption.x) > 0.5 ? `translateX(${(x - caption.x).toFixed(1)}px)` : '';
  }
}
