import * as THREE from 'three';
import { camera } from '../core/engine';
import { input } from '../core/input';
import { sfx } from '../core/audio';
import { game } from './state';
import { ride } from '../actors/horse';
import { hudWake, promptState, ui } from './ui';

/**
 * The HUD's quiet life, ticked once a frame from updateMenus:
 * - it breathes: after a calm spell the quest card and ability bar sink to a whisper and come
 *   back the moment anything happens (a fight, a hit, an ability key, a new objective, a menu);
 * - ability slots count down their last seconds and ring when ready;
 * - the interact prompt floats over whatever it is about.
 */
const $ = (id: string) => document.getElementById(id)!;
const hud = $('hud');
const promptEl = $('prompt');
const slots = [...$('abilities').children] as HTMLElement[];

/** Seconds of calm before the HUD fades. Pause menu can set 0 to keep it always on. */
export const hudFade = { after: 6, enabled: true };

const WAKE_KEYS = [
  'Digit1',
  'Digit2',
  'Digit3',
  'Digit4',
  'KeyR',
  'KeyX',
  'KeyV',
  'KeyH',
  'KeyQ',
  'Tab',
  'KeyM',
  'Escape',
  'KeyT',
];
let calmT = 0;
let calm = false;
let lastWake = 0;

function fighting() {
  const p = game.player.position;
  for (const e of game.enemies) if (e.engaged && e.alive && e.position.distanceToSquared(p) < 40 * 40) return true;
  return false;
}

function updateCalm(raw: number) {
  let wake = game.mode !== 'play' || !game.player.alive || game.player.charge > 0 || game.player.blocking;
  if (!wake)
    for (const k of WAKE_KEYS)
      if (input.pressed(k)) {
        wake = true;
        break;
      }
  if (hudWake.t !== lastWake) {
    lastWake = hudWake.t;
    wake = true;
  }
  if (!wake && fighting()) wake = true;
  calmT = wake ? 0 : calmT + raw;
  const c = hudFade.enabled && hudFade.after > 0 && calmT > hudFade.after;
  if (c !== calm) {
    calm = c;
    hud.classList.toggle('calm', c);
  }
}

// ---------- ability cooldowns: seconds left, a ring when ready ----------
const nums = slots.slice(1, 4).map((s) => {
  const n = document.createElement('em');
  n.className = 'cd-n';
  s.appendChild(n);
  return n;
});
const numTxt = ['', '', ''];
const prevCd = [0, 0, 0];
let locked: boolean | null = null;

function updateCooldowns() {
  const p = game.player;
  const lock = !p.alive || p.held || ride.on;
  if (lock !== locked) {
    locked = lock;
    for (const s of slots) if (!s.classList.contains('potion-slot')) s.classList.toggle('locked', lock);
  }
  for (let i = 0; i < 3; i++) {
    const c = p.cooldowns[i];
    const t = c <= 0 ? '' : c < 1 ? c.toFixed(1) : String(Math.ceil(c));
    if (t !== numTxt[i]) {
      numTxt[i] = t;
      nums[i].textContent = t;
    }
    // only a cooldown that ran out on its own rings (not a respawn reset)
    if (prevCd[i] > 0 && prevCd[i] < 0.3 && c <= 0 && game.mode === 'play') {
      const s = slots[i + 1];
      s.classList.remove('ding');
      void s.offsetWidth;
      s.classList.add('ding');
      sfx.ready(i);
    }
    prevCd[i] = c;
  }
}

// ---------- the interact prompt, floating over its target ----------
const _v = new THREE.Vector3();
let px = -1,
  py = -1,
  anchored = false;
const LIFT: Record<string, number> = { talk: 2.35, horse: 2.4, pray: 1.6, read: 1.5, stairs: 1.6 };

function updatePrompt(raw: number) {
  const pos = promptState.text ? promptState.pos : null;
  let on = false;
  if (pos) {
    _v.set(pos.x, pos.y + (LIFT[promptState.kind] ?? 1.1), pos.z).project(camera);
    if (_v.z < 1 && Math.abs(_v.x) < 1.1 && Math.abs(_v.y) < 1.1) {
      on = true;
      const W = innerWidth,
        H = innerHeight;
      const tx = Math.min(W - 140, Math.max(140, (_v.x * 0.5 + 0.5) * W));
      // stay out of the banner's lane: the prompt (anchored by its bottom edge) sits below it
      const lanes = ui.lanes();
      const top = Math.max(110, lanes.banner != null ? lanes.banner + 52 : 0);
      const ty = Math.min(H - 150, Math.max(top, (-_v.y * 0.5 + 0.5) * H));
      // ease toward the target so a bobbing head or a walking villager doesn't make it jitter
      const k = !anchored || px < 0 ? 1 : 1 - Math.exp(-raw * 18);
      px += (tx - px) * k;
      py += (ty - py) * k;
      promptEl.style.transform = `translate3d(${px.toFixed(1)}px, ${py.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  }
  // a callout ("Emberblade acquired!") briefly owns the middle: the prompt steps back for it
  promptEl.classList.toggle('yield', ui.lanes().callout);
  if (on !== anchored) {
    anchored = on;
    promptEl.classList.toggle('world', on);
    if (!on) {
      promptEl.style.transform = '';
      px = py = -1;
    }
  }
}

export function updateHud(raw: number) {
  if (game.mode === 'start' || !game.player) return;
  updateCalm(raw);
  updateCooldowns();
  updatePrompt(raw);
  // the riding hint means nothing once you're back on your feet
  if (!ride.on) ui.clearToast('Shift: gallop');
}
