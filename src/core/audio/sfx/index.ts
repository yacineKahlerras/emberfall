// Every one-shot sound effect, as one object: sfx.hit(), sfx.coin(), sfx.door()... Each group of sounds lives in
// its own file next to this one; this file merges them.

import { combatSounds } from './combat';
import { movementSounds } from './movement';
import { worldSounds } from './world';
import { weatherSounds } from './weather';
import { creatureSounds } from './creatures';
import { rewardSounds } from './rewards';
import { fishingSounds } from './fishing';
import { uiSounds } from './ui';

export const sfx = {
  ...combatSounds,
  ...movementSounds,
  ...worldSounds,
  ...weatherSounds,
  ...creatureSounds,
  ...rewardSounds,
  ...fishingSounds,
  ...uiSounds,
};
