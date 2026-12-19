// What a villager's body is doing: chatting by turns, waving hello, glancing at the player, sitting, fidgeting.
import { angleDelta, clamp } from '../../core/math';
import { game } from '../../game/state';
import type { Player } from '../player';
import { hashString } from './hash';
import type { Npc } from './npc';

export function applyBodyLanguage(
  npc: Npc,
  dt: number,
  player: Player,
  dist: number,
  toPlayerX: number,
  toPlayerZ: number,
  yawToPlayer: number,
) {
  // --- what the body is doing ---
  const anim = npc.animState;
  // chatting pairs take turns: one talks with their hands, the other listens and nods
  let talk = npc.isTalking ? 1 : 0,
    speak = npc.isTalking ? 1 : 0,
    nod = 0;
  if (!npc.isTalking && npc.isChatter) {
    const pairSeed = npc.partner ? (hashString(npc.partner.name) ^ npc.seed) % 1000 : npc.seed % 1000;
    const time = game.time + pairSeed;
    const turnLength = 4.5 + (pairSeed % 30) / 10;
    const turn = Math.floor(time / turnLength) % 2;
    const myTurnIndex = npc.partner ? (npc.seed < npc.partner.seed ? 0 : 1) : 0;
    const isPause = Math.sin(time * 0.21) < -0.75; // now and then a lull
    if (!isPause && turn === myTurnIndex) {
      talk = 1;
      speak = 0.75;
    } else if (!isPause) nod = Math.pow(Math.max(0, Math.sin(time * 2.1 + myTurnIndex)), 12) * 0.22;
  }
  // an evening crowd (tavern, brazier) takes turns too, round the circle
  const inGroup = !npc.isTalking && npc.routineState === 'at' && npc.routeDest?.arrival === 'stand';
  if (inGroup) {
    const groupSize = 4,
      mySlot = npc.routine!.slot % groupSize;
    const time = game.time + (npc.plan === 'tavern' ? 17 : 5);
    const turnLength = 3.6 + (mySlot % 2) * 0.4;
    const isPause = Math.sin(time * 0.17 + mySlot) < -0.8;
    if (!isPause && Math.floor(time / turnLength) % groupSize === mySlot) {
      talk = 1;
      speak = 0.75;
    } else if (!isPause) nod = Math.pow(Math.max(0, Math.sin(time * 1.9 + mySlot * 1.3)), 12) * 0.2;
  }
  // say hello: a wave the first time the player comes up to someone npc session
  if (!npc.hasGreeted && game.mode === 'play' && dist < 8 && dist > 2.2 && !npc.isTalking && npc.activity !== 'sit') {
    const isFacing = Math.abs(angleDelta(npc.yaw, yawToPlayer)) < 1.3;
    const isApproaching =
      (player.velocity.x * -toPlayerX + player.velocity.z * -toPlayerZ) / Math.max(dist, 0.1) > 0.5 ||
      player.velocity.lengthSq() < 0.5;
    if (isFacing && isApproaching) {
      npc.hasGreeted = true;
      if (npc.random() < 0.75) npc.waveTime = 1.9;
    }
  }
  npc.waveTime = Math.max(0, npc.waveTime - dt);
  const wave = npc.waveTime > 0 ? Math.min(1, npc.waveTime * 3, (1.9 - npc.waveTime) * 4) : 0;

  // glance at the player when they come close, and follow them with the eyes
  let lookAngle: number | undefined;
  let pitch = 0;
  if (dist < 7.5 && dist > 0.1 && game.mode !== 'start') {
    const rel = angleDelta(npc.yaw, yawToPlayer);
    if (Math.abs(rel) < 2.0) {
      lookAngle = clamp(rel, -1.2, 1.2);
      // children look up at a knight
      pitch =
        -Math.atan2(
          player.position.y + 1.62 - (npc.position.y + (npc.sitBlend > 0.5 ? 1.15 : 1.55) * npc.model.scale),
          Math.max(dist, 0.6),
        ) * 0.8;
    }
  }
  if ((npc.partner || inGroup) && lookAngle === undefined && !npc.isTalking) lookAngle = 0;
  npc.lookYaw = lookAngle ?? 0;

  anim.speed = npc.speed;
  anim.grounded = true;
  anim.talk = talk;
  anim.speak = speak;
  anim.nod = nod;
  anim.look = lookAngle;
  anim.lookPitch = pitch;
  anim.wave = wave;
  anim.sit = npc.sitBlend;
  anim.sitY = npc.seat ? npc.seat.y - npc.position.y : 0.56;
  anim.fidget = !npc.waypoints.length && !npc.isChatter && !npc.isTalking && dist > 4 && npc.routineState === 'day';
}
