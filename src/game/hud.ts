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
const byId = (id: string) => document.getElementById(id)!;
const hudEl = byId('hud');
const promptEl = byId('prompt');
const abilitySlots = [...byId('abilities').children] as HTMLElement[];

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
let calmTime = 0;
let isCalm = false;
let lastWakeStamp = 0;

function isFighting() {
  const playerPos = game.player.position;
  for (const enemy of game.enemies)
    if (enemy.engaged && enemy.alive && enemy.position.distanceToSquared(playerPos) < 40 * 40) return true;
  return false;
}

function updateCalm(realDt: number) {
  let shouldWake = game.mode !== 'play' || !game.player.alive || game.player.charge > 0 || game.player.blocking;
  if (!shouldWake)
    for (const key of WAKE_KEYS)
      if (input.pressed(key)) {
        shouldWake = true;
        break;
      }
  if (hudWake.lastPingTime !== lastWakeStamp) {
    lastWakeStamp = hudWake.lastPingTime;
    shouldWake = true;
  }
  if (!shouldWake && isFighting()) shouldWake = true;
  calmTime = shouldWake ? 0 : calmTime + realDt;
  const shouldBeCalm = hudFade.enabled && hudFade.after > 0 && calmTime > hudFade.after;
  if (shouldBeCalm !== isCalm) {
    isCalm = shouldBeCalm;
    hudEl.classList.toggle('calm', shouldBeCalm);
  }
}

// ---------- ability cooldowns: seconds left, a ring when ready ----------
const cooldownLabels = abilitySlots.slice(1, 4).map((slot) => {
  const label = document.createElement('em');
  label.className = 'cd-n';
  slot.appendChild(label);
  return label;
});
const cooldownTexts = ['', '', ''];
const previousCooldowns = [0, 0, 0];
let areSlotsLocked: boolean | null = null;

function updateCooldowns() {
  const player = game.player;
  const shouldLock = !player.alive || player.isHandsBusy || ride.isRiding;
  if (shouldLock !== areSlotsLocked) {
    areSlotsLocked = shouldLock;
    for (const slot of abilitySlots)
      if (!slot.classList.contains('potion-slot')) slot.classList.toggle('locked', shouldLock);
  }
  for (let i = 0; i < 3; i++) {
    const cooldown = player.cooldowns[i];
    const text = cooldown <= 0 ? '' : cooldown < 1 ? cooldown.toFixed(1) : String(Math.ceil(cooldown));
    if (text !== cooldownTexts[i]) {
      cooldownTexts[i] = text;
      cooldownLabels[i].textContent = text;
    }
    // only a cooldown that ran out on its own rings (not a respawn reset)
    if (previousCooldowns[i] > 0 && previousCooldowns[i] < 0.3 && cooldown <= 0 && game.mode === 'play') {
      const slot = abilitySlots[i + 1];
      slot.classList.remove('ding');
      void slot.offsetWidth;
      slot.classList.add('ding');
      sfx.ready(i);
    }
    previousCooldowns[i] = cooldown;
  }
}

// ---------- the interact prompt, floating over its target ----------
const _screenPos = new THREE.Vector3();
let promptX = -1,
  promptY = -1,
  isAnchored = false;
const PROMPT_LIFT: Record<string, number> = { talk: 2.35, horse: 2.4, pray: 1.6, read: 1.5, stairs: 1.6 };

function updatePrompt(realDt: number) {
  const anchorPos = promptState.text ? promptState.pos : null;
  let isOnScreen = false;
  if (anchorPos) {
    _screenPos.set(anchorPos.x, anchorPos.y + (PROMPT_LIFT[promptState.kind] ?? 1.1), anchorPos.z).project(camera);
    if (_screenPos.z < 1 && Math.abs(_screenPos.x) < 1.1 && Math.abs(_screenPos.y) < 1.1) {
      isOnScreen = true;
      const viewW = innerWidth,
        viewH = innerHeight;
      const targetX = Math.min(viewW - 140, Math.max(140, (_screenPos.x * 0.5 + 0.5) * viewW));
      // stay out of the banner's lane: the prompt (anchored by its bottom edge) sits below it
      const lanes = ui.centreLanes();
      const minY = Math.max(110, lanes.banner != null ? lanes.banner + 52 : 0);
      const targetY = Math.min(viewH - 150, Math.max(minY, (-_screenPos.y * 0.5 + 0.5) * viewH));
      // ease toward the target so a bobbing head or a walking villager doesn't make it jitter
      const blend = !isAnchored || promptX < 0 ? 1 : 1 - Math.exp(-realDt * 18);
      promptX += (targetX - promptX) * blend;
      promptY += (targetY - promptY) * blend;
      promptEl.style.transform = `translate3d(${promptX.toFixed(1)}px, ${promptY.toFixed(1)}px, 0) translate(-50%, -100%)`;
    }
  }
  // a callout ("Emberblade acquired!") briefly owns the middle: the prompt steps back for it
  promptEl.classList.toggle('yield', ui.centreLanes().callout);
  if (isOnScreen !== isAnchored) {
    isAnchored = isOnScreen;
    promptEl.classList.toggle('world', isOnScreen);
    if (!isOnScreen) {
      promptEl.style.transform = '';
      promptX = promptY = -1;
    }
  }
}

export function updateHud(realDt: number) {
  if (game.mode === 'start' || !game.player) return;
  updateCalm(realDt);
  updateCooldowns();
  updatePrompt(realDt);
  // the riding hint means nothing once you're back on your feet
  if (!ride.isRiding) ui.clearToast('Shift: gallop');
}
