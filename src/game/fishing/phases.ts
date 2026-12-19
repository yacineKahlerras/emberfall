// The fishing state machine, one step per phase: draw, cast, wait for a bite, strike, reel, landed, ready, stow.
import { input } from '../../core/input';
import { sfx } from '../../core/audio';
import { clamp } from '../../core/math';
import { heightAt } from '../../world/layout';
import { damageNumber, fx } from '../fx';
import { game } from '../state';
import { fishingRecord } from './catch-log';
import { WATER_LEVEL, session, bobberPosition, scratchPoint, sidewaysDir } from './state';
import { bobber, fishingLine } from './line';
import { spawnRipple } from './ripples';
import { fishHolder } from './fish-model';
import { hudText, showReel, tensionMarkEl, reelProgressEl, tensionBarEl } from './hud';
import { stopFishing, endFishing } from './session';
import { rollFish, landCatch, loseFish } from './outcome';

function castLine() {
  const spot = session.spot!;
  session.phase = 'cast';
  session.timeInPhase = 0;
  // land the bobber out ahead, a little to either side, always on the water
  const lateral = (Math.random() - 0.5) * 2.4;
  const reach = spot.reach * (0.85 + Math.random() * 0.2);
  sidewaysDir.set(spot.dir.z, 0, -spot.dir.x);
  session.hookPosition
    .copy(game.player.position)
    .addScaledVector(spot.dir, reach)
    .addScaledVector(sidewaysDir, lateral);
  for (let i = 0; i < 6 && heightAt(session.hookPosition.x, session.hookPosition.z) > WATER_LEVEL - 0.2; i++)
    session.hookPosition.addScaledVector(spot.dir, -1.2);
  session.hookPosition.y = WATER_LEVEL;
  bobber.visible = true;
  fishingLine.visible = true;
  fishHolder.visible = false;
  showReel(false);
  hudText('Casting…', '<kbd>E</kbd> Put the rod away');
}

/**
 * Run one step of the current phase. Returns the line's tension this frame (only the reel phase has any).
 * Afterwards the phase may be 'off' (the rod was put away).
 */
export function stepPhase(dt: number, clicked: boolean, ePress: boolean): number {
  let tension = 0;
  switch (session.phase) {
    case 'draw':
      if (session.timeInPhase > 0.45) castLine();
      break;
    case 'cast':
      stepCast(dt, ePress);
      break;
    case 'wait':
      stepWait(dt, clicked, ePress);
      break;
    case 'bite':
      stepBite(clicked, ePress);
      break;
    case 'reel':
      tension = stepReel(dt, ePress);
      break;
    case 'landed':
      if (session.timeInPhase > 2.6) {
        session.phase = 'ready';
        session.timeInPhase = 0;
      }
      break;
    case 'ready':
      stepReady(clicked, ePress);
      break;
    case 'stow':
      if (session.timeInPhase > 0.35) endFishing();
      break;
  }
  return tension;
}

/** The bobber is in the air; when it lands, start waiting for a bite. */
function stepCast(dt: number, ePress: boolean) {
  if (ePress) {
    stopFishing();
    return;
  }
  if (session.timeInPhase > 0.5 && session.timeInPhase - dt <= 0.5) sfx.cast();
  if (session.timeInPhase > 1.1) {
    session.phase = 'wait';
    session.timeInPhase = 0;
    session.biteAt = 3 + Math.random() * 6;
    session.nibbleTimer = 1 + Math.random() * 2;
    sfx.plop();
    spawnRipple(session.hookPosition.x, session.hookPosition.z, 1.1, 1.4, 0.8);
    spawnRipple(session.hookPosition.x, session.hookPosition.z, 0.6, 1.0, 0.6);
    scratchPoint.copy(session.hookPosition).setY(WATER_LEVEL + 0.05);
    for (let i = 0; i < 6; i++) fx.splash(scratchPoint);
    hudText('Waiting for a bite…', '<kbd>LMB</kbd> Strike when it bites · <kbd>E</kbd> Put the rod away');
  }
}

/** Nibbles until the fish takes the bait; striking too early spooks it. */
function stepWait(dt: number, clicked: boolean, ePress: boolean) {
  if (ePress) {
    stopFishing();
    return;
  }
  if (clicked) {
    // too eager: the bobber jerks, the fish spook and the wait starts over
    session.bobberPlunge = 0.4;
    session.biteAt = session.timeInPhase + 2.5 + Math.random() * 4;
    hudText('Too soon…', '<kbd>LMB</kbd> Strike when it bites · <kbd>E</kbd> Put the rod away');
  }
  if ((session.nibbleTimer -= dt) <= 0 && session.timeInPhase < session.biteAt - 1) {
    session.nibbleTimer = 1.2 + Math.random() * 2.2;
    session.bobberPlunge = 0.25;
    spawnRipple(session.hookPosition.x, session.hookPosition.z, 0.5, 0.9, 0.45);
  }
  if (session.timeInPhase > session.biteAt) {
    session.phase = 'bite';
    session.timeInPhase = 0;
    session.fish = rollFish(session.spot!.water);
    const fish = session.fish;
    session.fishSize = fish.size[0] + (fish.size[1] - fish.size[0]) * Math.pow(Math.random(), 1.6);
    session.bobberPlunge = 1;
    sfx.bite();
    spawnRipple(session.hookPosition.x, session.hookPosition.z, 1.4, 1.1, 0.9);
    scratchPoint.copy(session.hookPosition).setY(WATER_LEVEL + 0.05);
    for (let i = 0; i < 12; i++) fx.splash(scratchPoint);
    damageNumber(scratchPoint.setY(WATER_LEVEL + 0.9), '!', 'crit');
    hudText('!', '<kbd>LMB</kbd> Strike!', 'bite');
  }
}

/** The bobber plunges: strike now, or the fish steals the bait. */
function stepBite(clicked: boolean, ePress: boolean) {
  session.bobberPlunge = Math.max(session.bobberPlunge, 0.85);
  if (clicked || ePress) {
    session.phase = 'reel';
    session.timeInPhase = 0;
    session.tension = 0.3;
    session.progress = 0.08;
    session.surge = 0;
    session.surgeTimer = 0.9;
    session.timeInRed = session.timeSlack = 0;
    sfx.swoosh(0.8);
    showReel(true);
    hudText('Reel it in', 'Hold <kbd>LMB</kbd> to reel · let go when the line strains');
  } else if (session.timeInPhase > 0.8) {
    session.phase = 'wait';
    session.timeInPhase = 0;
    session.biteAt = 3 + Math.random() * 5;
    session.fish = null;
    hudText('It stole the bait…', '<kbd>LMB</kbd> Strike when it bites · <kbd>E</kbd> Put the rod away');
  }
}

/** Reel the fish in: hold to pull, ease off in the red. Returns the line's tension. */
function stepReel(dt: number, ePress: boolean): number {
  if (ePress) {
    sfx.snap();
    stopFishing();
    return 0;
  }
  const fish = session.fish!;
  const strength = fish.strength;
  // the fish runs in bursts, harder the bigger and rarer it is
  if ((session.surgeTimer -= dt) <= 0) {
    session.surge = session.surge > 0 ? 0 : 0.55 + strength * 0.6 + Math.random() * 0.25;
    session.surgeTimer =
      session.surge > 0 ? 0.5 + Math.random() * (0.5 + strength * 0.6) : 0.7 + Math.random() * (1.4 - strength * 0.6);
  }
  const pull = 0.15 + strength * 0.15 + session.surge;
  const isReeling = input.isDown('Mouse0') || input.isDown('KeyF');
  if (isReeling) {
    session.tension += (0.2 + pull * 0.38) * dt;
    session.progress += (0.36 - strength * 0.12) * dt * (session.tension > 0.18 ? 1 : 0.4);
    if ((session.reelClickTimer -= dt) <= 0) {
      session.reelClickTimer = 0.07;
      sfx.reel(0.6 + session.tension * 0.6);
    }
  } else {
    session.tension += (pull * 0.3 - 0.62) * dt;
    session.progress -= pull * 0.035 * dt;
  }
  session.tension = clamp(session.tension, 0, 1);
  session.progress = clamp(session.progress, 0, 1);
  session.timeInRed = session.tension > 0.82 ? session.timeInRed + dt : Math.max(0, session.timeInRed - dt * 1.5);
  session.timeSlack = session.tension < 0.06 ? session.timeSlack + dt : 0;
  if (session.surge > 0 && (session.splashTimer -= dt) <= 0) {
    session.splashTimer = 0.1;
    scratchPoint.copy(bobberPosition).setY(WATER_LEVEL + 0.05);
    fx.splash(scratchPoint);
    if (Math.random() < 0.3) spawnRipple(bobberPosition.x, bobberPosition.z, 0.6, 0.8, 0.5);
  }
  const tension = session.tension;
  tensionMarkEl.style.left = `${(session.tension * 100).toFixed(1)}%`;
  reelProgressEl.style.width = `${(session.progress * 100).toFixed(1)}%`;
  tensionBarEl.classList.toggle('hot', session.timeInRed > 0);
  if (session.progress >= 1) landCatch();
  else if (session.timeInRed > 0.75) loseFish('', true);
  else if (session.timeSlack > 2.2)
    loseFish(fish.rarity === 'Common' ? 'It shook the hook' : `The ${fish.name} threw the hook`, false);
  return tension;
}

/** Between catches: show the basket, cast again or put the rod away. */
function stepReady(clicked: boolean, ePress: boolean) {
  showReel(false);
  hudText(
    fishingRecord.catch.count
      ? `Basket: ${fishingRecord.catch.count} fish · ${fishingRecord.catch.value} gold`
      : 'Fishing',
    '<kbd>LMB</kbd> Cast again · <kbd>E</kbd> Put the rod away',
  );
  if (ePress) stopFishing();
  else if (clicked && session.timeInPhase > 0.3) {
    session.isFirstCast = false;
    castLine();
  }
}
