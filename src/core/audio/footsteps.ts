// Footsteps: one foot plant on a surface, and the handler that turns animation foot plants into footsteps,
// wading or hoof beats.
import type { Surface } from '../surface';
import type { Vec } from './engine';
import { footing } from './sfx/footing';
import { withPosition } from './engine';
import { surfaceAt, waterDepthAt } from '../surface';
import { movementSounds } from './sfx/movement';
import { creatureSounds } from './sfx/creatures';
import { playVariant } from './sfx/kit';
import { footstepSample, coinSample } from './sfx/samples';

// ---------- footsteps ----------
/**
 * One foot plant. weight: ~0.3 tiptoe/walk, 0.6 jog, 1 sprint/armoured, >1 heavy creature. Pass pos for
 * NPCs and creatures (attenuated and panned); omit it for the player.
 */
export function footstep(surface: Surface, weight = 0.6, position?: Vec) {
  if (!position) footing.lastSurface = surface;
  const weightClamped = Math.max(0.1, weight);
  const options = {
    gain: (surface === 'stone' || surface === 'crypt' ? 0.3 : 0.22) * (0.45 + 0.55 * Math.min(weightClamped, 1.4)),
    rate: (1.08 - 0.12 * Math.min(weightClamped, 1.5)) * (weightClamped > 1.2 ? 0.8 : 1),
    pj: 0.06,
    gj: 0.15,
    send: surface === 'crypt' ? 0.35 : surface === 'stone' || surface === 'wood' ? 0.1 : 0.04,
  };
  withPosition(position ?? null, () => playVariant(`step:${surface}`, 6, (i) => footstepSample(surface, i), options));
  // armour and gear jingle on heavier steps, now and then
  if (weightClamped > 0.85 && Math.random() < 0.3)
    withPosition(position ?? null, () => playVariant('jingle', 4, coinSample, { gain: 0.03, rate: 0.6 }));
}

/**
 * Handler for the animation foot-plant events (actors/humanoid.ts footEvents.onStep): picks the surface under
 * the foot, then a footstep (player centred, others positioned) or a hoof. Wire with footEvents.onStep = stepSound.
 */
export function stepSound(position: Vec, weight: number, who: 'player' | 'npc' | 'horse' | 'dog') {
  const surface = surfaceAt(position.x, position.z, position.y);
  if (surface === 'water' && who !== 'dog') {
    // wading: the one source of water steps for walkers with foot events (world/reactive.ts only draws the splash)
    const depth = waterDepthAt(position.x, position.z),
      wadePosition = who === 'player' ? null : { x: position.x, y: position.y, z: position.z };
    if (who === 'player') footing.lastSurface = surface;
    withPosition(wadePosition, () =>
      movementSounds.wade(depth, who === 'horse' ? 1.3 * Math.min(1, weight) + 0.3 : weight),
    );
    return;
  }
  if (who === 'player') footstep(surface, weight);
  else if (who === 'horse')
    withPosition({ x: position.x, y: position.y, z: position.z }, () =>
      creatureSounds.hoof(Math.min(1, weight), surface),
    );
  else if (who === 'dog')
    withPosition({ x: position.x, y: position.y, z: position.z }, () =>
      playVariant(`paw:${surface}`, 6, (i) => footstepSample(surface, i), { gain: 0.25 * weight, rate: 1.5, pj: 0.08 }),
    );
  else footstep(surface, weight, { x: position.x, y: position.y, z: position.z });
}
