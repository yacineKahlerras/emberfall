// The `fx` object: every particle effect in one place, plus the per-frame update for all of fx.
// Import order matters: it fixes the order in which the pools, lights, glints and motes join the scene.
import { glowPool, solidPool, softPool, waterPool } from './pools';
import { impactEffects } from './particles-impact';
import { elementEffects } from './particles-elements';
import { updateLights } from './lights';
import { updateTelegraphs } from './telegraph';
import { updateGlints } from './glints';
import { updateRings } from './shockwave';
import { updateNumbers } from './damage-numbers';
import { updateMotes } from './motes';
import { updateKick } from './feel';

export const fx = {
  sparks: impactEffects.sparks,
  burst: impactEffects.burst,
  debris: impactEffects.debris,
  dust: impactEffects.dust,
  ember: elementEffects.ember,
  smoke: elementEffects.smoke,
  splash: elementEffects.splash,
  water: elementEffects.water,
  fire: elementEffects.fire,
  explosion: impactEffects.explosion,
  ash: elementEffects.ash,
  ashPuff: elementEffects.ashPuff,
  streak: impactEffects.streak,
  twinkle: impactEffects.twinkle,
  heal: impactEffects.heal,
  /** Advance every particle, light, telegraph, number, mote, glint and the camera kick by one frame. */
  update(dt: number) {
    glowPool.update(dt);
    solidPool.update(dt);
    softPool.update(dt);
    waterPool.update(dt);
    updateRings(dt);
    updateLights(dt);
    updateTelegraphs(dt);
    updateNumbers(dt);
    updateMotes(dt);
    updateGlints(dt);
    updateKick(dt);
  },
};
