// Floating damage numbers and words over the world (hits, crits, heals, gold, XP, alerts), drawn as HTML.
import * as THREE from 'three';
import { camera } from '../../core/engine';
import { range } from '../../core/math';
import { ui } from '../ui';

// ---------- Floating damage numbers ----------
// Pop in with an overshoot, drift up and sideways, fade. Crits are larger, gold and shake.
// Numbers spawned on top of each other stack upward instead of overlapping.
type NumberKind = 'hit' | 'crit' | 'hurt' | 'heal' | 'info' | 'gold' | 'xp' | 'alert';
interface FloatingNumber {
  el: HTMLDivElement;
  pos: THREE.Vector3;
  life: number;
  max: number;
  /** rise speed (m/s), slowing down */
  riseSpeed: number;
  /** sideways drift speed (px/s), slowing down */
  driftSpeed: number;
  /** sideways offset so far (px) */
  driftOffset: number;
  /** 1 for crits and alerts (bigger pop, shake), else 0 */
  emphasis: number;
  kind: NumberKind;
  born: number;
  key: unknown;
  sum: number;
}
const numbers: FloatingNumber[] = [];
const numberElementPool: HTMLDivElement[] = [];
const numberLayer = document.getElementById('numbers')!;
let numberClock = 0,
  fanSide = 1;
const NUMBER_LIFE: Record<NumberKind, number> = {
  hit: 0.9,
  crit: 1.2,
  hurt: 1,
  heal: 1.1,
  info: 1.1,
  gold: 1.3,
  xp: 1.3,
  alert: 0.8,
};
const jitter = new THREE.Vector3();
/**
 * Pop a floating number or word. Pass `key` (the creature hit) to merge rapid hits on the
 * same target into one growing number instead of a pile.
 */
export function damageNumber(pos: THREE.Vector3, text: string, kind: NumberKind = 'hit', key: unknown = null) {
  const value = parseInt(text, 10);
  // big words ("LEVEL UP", "Emberblade acquired!", a boss's name) get their own screen lane
  // under the banner instead of floating into the compass, the banner or a prompt
  if (kind === 'crit' && Number.isNaN(value)) {
    ui.callout(text);
    return;
  }
  if (key && (kind === 'hit' || kind === 'crit') && !Number.isNaN(value)) {
    for (const n of numbers) {
      if (n.key !== key || numberClock - n.born > 0.45 || n.life < n.max - 0.45) continue;
      n.sum += value;
      if (kind === 'crit' && n.kind !== 'crit') {
        n.kind = 'crit';
        n.emphasis = 1;
        n.el.className = 'dmg crit';
      }
      n.el.textContent = n.kind === 'crit' ? `${n.sum}!` : `${n.sum}`;
      n.born = numberClock; // re-pop
      n.life = n.max;
      n.riseSpeed = Math.max(n.riseSpeed, 1.2);
      return;
    }
  }
  const el = numberElementPool.pop() ?? document.createElement('div');
  el.className = `dmg ${kind}`;
  el.textContent = text;
  el.style.display = 'none';
  if (!el.parentNode) numberLayer.appendChild(el);
  const position = pos.clone();
  const isNumeric = kind === 'hit' || kind === 'crit' || kind === 'hurt';
  if (isNumeric) position.add(jitter.set(range(-0.3, 0.3), 0, range(-0.3, 0.3)));
  // stack above any fresh number in the same spot
  for (const n of numbers) {
    if (
      numberClock - n.born < 0.4 &&
      Math.abs(n.pos.x - position.x) < 0.9 &&
      Math.abs(n.pos.z - position.z) < 0.9 &&
      Math.abs(n.pos.y - position.y) < 0.4
    )
      position.y = n.pos.y + 0.42;
  }
  const life = NUMBER_LIFE[kind];
  // hits fan out to alternating sides so a flurry reads as a spray, not a stack
  fanSide = -fanSide;
  const emphasis = kind === 'crit' || kind === 'alert' ? 1 : 0;
  numbers.push({
    el,
    pos: position,
    life,
    max: life,
    riseSpeed: isNumeric ? 1.9 : kind === 'alert' ? 0.5 : 1.2,
    driftSpeed: isNumeric ? fanSide * range(25, 60) : 0,
    driftOffset: 0,
    emphasis,
    kind,
    born: numberClock,
    key,
    sum: Number.isNaN(value) ? 0 : value,
  });
}
const screenPos = new THREE.Vector3();
export function updateNumbers(dt: number) {
  numberClock += dt;
  for (let i = numbers.length - 1; i >= 0; i--) {
    const n = numbers[i];
    n.life -= dt;
    n.pos.y += n.riseSpeed * dt;
    n.riseSpeed *= Math.max(0, 1 - 3.2 * dt);
    n.driftOffset += n.driftSpeed * dt;
    n.driftSpeed *= Math.max(0, 1 - 4 * dt);
    if (n.life <= 0) {
      n.el.style.display = 'none';
      numberElementPool.push(n.el);
      numbers.splice(i, 1);
      continue;
    }
    screenPos.copy(n.pos).project(camera);
    if (screenPos.z > 1) {
      n.el.style.display = 'none';
      continue;
    }
    n.el.style.display = 'block';
    const age = Math.min(n.max - n.life, numberClock - n.born);
    // overshoot pop: 0 -> 1.45 -> 1 within ~0.18 s (crits punch harder and wobble)
    const popProgress = Math.min(1, age / 0.18);
    let scale =
      popProgress < 0.45
        ? (popProgress / 0.45) * (1.45 + n.emphasis * 0.5)
        : 1 + (1 - (popProgress - 0.45) / 0.55) * (0.45 + n.emphasis * 0.5);
    if (n.life < 0.25) scale *= 0.75 + n.life;
    const shake = n.emphasis && age < 0.3 ? Math.sin(age * 90) * 4 * (1 - age / 0.3) : 0;
    const x = (screenPos.x * 0.5 + 0.5) * innerWidth + n.driftOffset + shake;
    const y = (-screenPos.y * 0.5 + 0.5) * innerHeight;
    n.el.style.transform = `translate(-50%, -50%) translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${scale.toFixed(3)})`;
    n.el.style.opacity = String(Math.min(1, n.life * 3.5).toFixed(2));
  }
}
