// The "new gear" moment: glints sweep across each newly fitted piece, a toast names it, and a chime plays.
import * as THREE from 'three';
import { sfx } from '../../core/audio';
import type { KnightGear } from './knight-gear';
import type { GearState } from './types';
import { ARMOR_NAMES, HONE_LINES, countTiersReached } from './constants';

/** Start a glint that rides from `from` to `to` on `parent` (after `delay` seconds). */
function addGlintSweep(
  gear: KnightGear,
  parent: THREE.Object3D | null | undefined,
  from: [number, number, number],
  to: [number, number, number],
  duration = 0.6,
  delay = 0,
  size = 0.3,
) {
  if (!parent) return;
  const rider = new THREE.Object3D();
  parent.add(rider);
  rider.position.set(...from);
  gear.glintSweeps.push({
    rider,
    from: new THREE.Vector3(...from),
    to: new THREE.Vector3(...to),
    time: 0,
    duration,
    delay,
    size,
  });
}

// ------------------------------------------------------------------ the "new gear" moment
/** Celebrate whatever got better since the `prev` keys. */
export function announceNewGear(gear: KnightGear, prev: Record<string, string>, state: GearState) {
  const rig = gear.model.rig;
  const previousBodyKey = prev.body.split(',').map(Number),
    previousCapeKey = prev.cape.split(',').map(Number);
  const sword = gear.model.sword;
  const isSwordOrArmorNew = announceSwordAndArmor(gear, prev, state, rig, previousBodyKey, sword);
  const isLevelOrShieldNew = announceLevelAndShield(gear, prev, state, rig, previousBodyKey, previousCapeKey);
  if (isSwordOrArmorNew || isLevelOrShieldNew) {
    gear.flashAmount = 1;
    sfx.glint();
  }
}

/** A honed or ember-forged sword, new armour, pauldrons, cloak or charm. */
function announceSwordAndArmor(
  gear: KnightGear,
  prev: Record<string, string>,
  state: GearState,
  rig: KnightGear['model']['rig'],
  previousBodyKey: number[],
  sword: KnightGear['model']['sword'],
) {
  let isAnyNew = false;
  if (prev.sword !== String(Math.min(4, state.honeCount)) && state.honeCount > Number(prev.sword)) {
    addGlintSweep(gear, sword, [0, 0, 0.2], [0, 0, gear.model.bladeTip.position.z], 0.55);
    addGlintSweep(gear, sword, [0, 0, -0.16], [0, 0, -0.16], 0.4, 0.5, 0.22);
    gear.queueToast(HONE_LINES[Math.min(4, state.honeCount)]);
    isAnyNew = true;
  }
  if (prev.ember !== String(state.hasEmberblade) && state.hasEmberblade) {
    addGlintSweep(gear, sword, [0, 0, 0.2], [0, 0, gear.model.bladeTip.position.z], 0.7, 0.2, 0.35);
    isAnyNew = true;
  }
  if (state.armorTier > previousBodyKey[0]) {
    addGlintSweep(gear, rig.torso, [-0.24, 0.58, 0.16], [0.22, 0.04, 0.2], 0.6);
    addGlintSweep(gear, rig.torso, [0.24, 0.58, -0.16], [-0.22, 0.04, -0.2], 0.6, 0.15);
    gear.queueToast(`${ARMOR_NAMES[Math.min(3, state.armorTier) - 1]} fitted: +20 max health`);
    isAnyNew = true;
  }
  if (state.pauldrons > previousBodyKey[1]) {
    addGlintSweep(gear, rig.torso, [0.42, 0.6, 0.02], [0.2, 0.7, 0.02], 0.4);
    addGlintSweep(gear, rig.torso, [-0.2, 0.7, 0.02], [-0.42, 0.6, 0.02], 0.4, 0.3);
    gear.queueToast('Ember-forged Pauldrons fitted: you take 10% less damage');
    isAnyNew = true;
  }
  if (state.cloak > previousBodyKey[2]) {
    addGlintSweep(gear, gear.capeGear?.cloth, [0, -0.05, -0.1], [0, -1.0, -0.12], 0.7);
    gear.queueToast("Warden's Cloak donned: out of a fight, wounds knit twice as fast");
    isAnyNew = true;
  }
  if (state.charm > previousBodyKey[3]) {
    addGlintSweep(gear, rig.torso, [0, 0.3, 0.23], [0, 0.3, 0.23], 0.5, 0, 0.22);
    gear.queueToast('The Ember Charm glows at your breast');
    isAnyNew = true;
  }
  return isAnyNew;
}

/** A new level tier, an Emberling lantern, a longer cape or a blessed shield. */
function announceLevelAndShield(
  gear: KnightGear,
  prev: Record<string, string>,
  state: GearState,
  rig: KnightGear['model']['rig'],
  previousBodyKey: number[],
  previousCapeKey: number[],
) {
  let isAnyNew = false;
  const crestTier = countTiersReached(state.level, [10, 15]);
  if (crestTier > previousBodyKey[4]) {
    if (crestTier === 2) {
      addGlintSweep(gear, rig.head, [-0.22, 0.3, 0.1], [0.22, 0.3, 0.1], 0.55);
      gear.queueToast('Level 15: a gold circlet for the Hero of Emberfall');
    } else addGlintSweep(gear, rig.plume, [0, 0.0, 0.25], [0, 0.1, -0.25], 0.5);
    isAnyNew = true;
  }
  const lanternCount = Math.min(2, Math.floor(state.emberlingCount / 10));
  if (lanternCount > previousBodyKey[5]) {
    addGlintSweep(
      gear,
      rig.torso,
      lanternCount === 1 ? [0.135, -0.04, 0.2] : [-0.135, -0.04, 0.2],
      lanternCount === 1 ? [0.135, -0.04, 0.2] : [-0.135, -0.04, 0.2],
      0.5,
      0.3,
      0.2,
    );
    gear.queueToast('An Emberling lantern now hangs at your belt');
    isAnyNew = true;
  }
  const capeTier = countTiersReached(state.level, [5, 10]);
  if (capeTier > previousCapeKey[1]) {
    addGlintSweep(gear, gear.capeGear?.cloth, [-0.25, -1.0, -0.1], [0.25, -1.0, -0.1], 0.6, 0.2);
    gear.queueToast(
      capeTier === 1
        ? 'Level 5: your cape grows longer, hemmed in silver thread'
        : 'Level 10: a gold-threaded hem and a fuller crest',
    );
    isAnyNew = true;
  }
  const shieldTier = Math.min(4, Math.floor(state.shardCount / 3));
  if (shieldTier > Number(prev.shield)) {
    // shield-holder space (face +Z / point -Y turned): see buildShield
    addGlintSweep(gear, gear.model.shieldParts?.holder, [0.32, 0, -0.07], [-0.38, 0, -0.07], 0.6, 0.6);
    gear.queueToast(
      [
        '',
        'Your shield takes an ember stone',
        'Your shield is ringed in gold',
        'Ember fire threads your shield',
        'Emberheart: your shield is gilded and ember-seamed',
      ][shieldTier],
    );
    isAnyNew = true;
  }
  return isAnyNew;
}
