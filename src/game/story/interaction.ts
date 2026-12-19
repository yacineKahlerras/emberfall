// The "E" prompt: chooses which villager or interactable E would use right now, shows the
// prompt over it, and talks to or uses it when E is pressed.
import { input, keyGlyph } from '../../core/input';
import { Npc } from '../../actors/npcs';
import { isMounted } from '../../actors/horse';
import { interactables, type Interactable } from '../interact';
import { game } from '../state';
import { ui } from '../ui';
import { openDialog } from './dialog';

/** Show the E prompt for the best thing in reach, and use it when E is pressed. */
export function updateInteractPrompt() {
  const player = game.player;
  // in the saddle, E belongs to the horse (dismount); talk and loot on foot
  if (game.mode !== 'play' || !player.alive || isMounted()) {
    ui.prompt(null);
    return;
  }
  const [npc, thing] = pickInteraction();
  ui.prompt(
    npc
      ? `<kbd>${keyGlyph('KeyE')}</kbd> Talk to ${npc.name}`
      : thing
        ? `<kbd>${keyGlyph('KeyE')}</kbd> ${thing.label}`
        : null,
    npc ? npc.position : thing?.pos,
  );
  if (npc && input.pressed('KeyE')) openDialog(npc);
  else if (thing && input.pressed('KeyE')) thing.use();
}

/**
 * What E would use right now. Every villager in reach and every enabled interactable is
 * scored by distance plus how far it lies off the way the player (or the camera) faces;
 * someone with a quest marker gets a head start, so a passer-by brushing past Torv at the
 * forge doesn't steal the prompt. The current pick holds unless another is clearly better.
 */
let picked: Npc | Interactable | null = null;
const TALK_RADIUS = 3;
function pickInteraction(): [Npc | null, Interactable | null] {
  const player = game.player,
    pos = player.position;
  const facingX = Math.sin(player.yaw),
    facingZ = Math.cos(player.yaw);
  const cameraX = Math.sin(game.cameraYaw),
    cameraZ = Math.cos(game.cameraYaw);
  const scoreOf = (x: number, z: number, distance: number) => {
    const dx = x - pos.x,
      dz = z - pos.z,
      length = Math.hypot(dx, dz) || 1;
    // off-axis angle from whichever of body and camera points closer at it
    const dot = Math.max((dx * facingX + dz * facingZ) / length, (dx * cameraX + dz * cameraZ) / length);
    const offAxisAngle = Math.acos(Math.min(1, Math.max(-1, dot)));
    // right underfoot the angle hardly matters
    return distance + offAxisAngle * 1.6 * Math.min(1, length / 1.2);
  };
  let best: Npc | Interactable | null = null,
    bestScore = Infinity,
    heldScore = Infinity;
  for (const n of game.npcs) {
    if (n.isAway) continue; // indoors for the night
    const distance = n.position.distanceTo(pos);
    if (distance >= TALK_RADIUS) continue;
    const score = scoreOf(n.position.x, n.position.z, distance) - (n.markerKind !== 'none' ? 1.5 : 0);
    if (score < bestScore) {
      bestScore = score;
      best = n;
    }
    if (n === picked) heldScore = score;
  }
  for (const it of interactables) {
    if (!it.enabled) continue;
    const distance = Math.hypot(it.pos.x - pos.x, it.pos.z - pos.z);
    if (distance >= it.radius) continue;
    // reach differs per thing: compare on the same 3 m scale as villagers
    const score = scoreOf(it.pos.x, it.pos.z, (distance / it.radius) * TALK_RADIUS);
    if (score < bestScore) {
      bestScore = score;
      best = it;
    }
    if (it === picked) heldScore = score;
  }
  if (picked && heldScore < bestScore + 0.4) best = picked;
  picked = best;
  return best instanceof Npc ? [best, null] : [null, best];
}
