import { game } from './state';
import { input } from '../core/input';
import { progress } from './progress';
import { shrines } from './interact';
import { shards } from './shards';
import { secrets } from './secrets';
import { STONES, CITY } from '../world/layout';

/**
 * One-time contextual tips: each lesson appears once, the first time it's
 * relevant, instead of a wall of controls up front. Remembered across sessions.
 */
const TIPS_KEY = 'emberfall-tips-v1';
const seenTips = new Set<string>(JSON.parse(localStorage.getItem(TIPS_KEY) ?? '[]'));
const tipEl = document.getElementById('tip')!;
let tipTimer = 0,
  tipQueue: [string, string][] = [],
  tipCooldown = 0;

function queueTip(id: string, html: string) {
  if (seenTips.has(id) || tipQueue.some((queued) => queued[0] === id)) return;
  tipQueue.push([id, html]);
}

let lastHp = 0,
  wasFighting = false,
  startingGold = -1;
// the full controls line tucks itself away after a few minutes; ? brings it back
const controlsEl = document.getElementById('controls')!;
let playTime = 0,
  isTucked = false,
  isPinned = false;
function setControlsTucked(shouldTuck: boolean) {
  isTucked = shouldTuck;
  controlsEl.classList.toggle('tucked', shouldTuck);
}
export function updateTips(dt: number) {
  const player = game.player;
  if (!player || game.mode === 'start') return;
  updateControlsTuck(dt);
  queueTriggeredTips(player);
  showNextTip(dt);
}

/** Tuck the controls line away after a while of play; ? toggles it (and pins it open). */
function updateControlsTuck(dt: number) {
  if (game.mode === 'play') playTime += dt;
  if (!isTucked && !isPinned && playTime > 150) setControlsTucked(true);
  if (input.pressed('Slash')) {
    isPinned = isTucked;
    setControlsTucked(!isTucked);
  }
}

/** Check each lesson's trigger and queue the ones that just became relevant. */
function queueTriggeredTips(player: typeof game.player) {
  // --- triggers ---
  const isFighting = game.enemies.some(
    (enemy) => enemy.engaged && enemy.alive && enemy.position.distanceToSquared(player.position) < 400,
  );
  if (isFighting && !wasFighting)
    queueTip('lock', '<kbd>T</kbd> or <kbd>Middle-click</kbd> locks on to a foe. <kbd>Q</kbd> dodges through attacks.');
  if (isFighting && player.hp < player.maxHp * 0.85 && lastHp > player.hp)
    queueTip(
      'block',
      'Hold <kbd>Right-click</kbd> to raise your shield. Tap it just as a blow lands to <b>parry</b>: the attacker reels, and your next blow is a crushing <b>riposte</b>.',
    );
  wasFighting = isFighting;
  if (player.alive && player.hp < player.maxHp * 0.45 && progress.potions > 0)
    queueTip('flask', 'Wounded! Press <kbd>4</kbd> to drink from your flask. Pray at a shrine to refill it.');
  if (startingGold < 0) startingGold = progress.gold;
  if (progress.gold >= startingGold + 40)
    queueTip(
      'gold',
      'Spend gold with <b>Odo the Peddler</b> in the town square, or take a contract from the <b>hunt board</b>.',
    );
  if (shrines.some((s) => s.found))
    queueTip(
      'shrine',
      'Pray at shrines with <kbd>E</kbd> to heal and refill your flask. Open the map with <kbd>M</kbd> to travel between them.',
    );
  if (shards.some((s) => !s.taken && s.pos.distanceTo(player.position) < 30))
    queueTip(
      'shard',
      'That glow is an <b>Ember Shard</b>. Twelve lie hidden across the valley; every third you find makes you permanently stronger.',
    );
  if (secrets.some((s) => !s.found && s.pos.distanceTo(player.position) < 7))
    queueTip(
      'emberling',
      'Something glints here. Mossy stones and half-built cairns often hide an <b>Emberling</b>: press <kbd>E</kbd> to take a look.',
    );
  if (Math.hypot(player.position.x - STONES.x, player.position.z - STONES.z) < 18)
    queueTip(
      'trial',
      'Kneel at the altar to begin the <b>Trial of the Stones</b>: three waves, a fat purse, and it can be repeated.',
    );
  if (progress.level >= 3 && Math.hypot(player.position.x - CITY.x, player.position.z - CITY.z) < 30)
    queueTip('hunts', 'The <b>hunt board</b> by the square posts bounties on named beasts out in the wilds.');
  if (!player.alive)
    queueTip(
      'purse',
      'When you fall, part of your gold stays where you died. Walk back to the <b>golden light</b> to reclaim it.',
    );
  if (progress.level >= 2)
    queueTip(
      'abilities',
      'Abilities: <kbd>1</kbd> Ember Bolt, <kbd>2</kbd> Leap Slam, <kbd>3</kbd> Flame Nova. Hold <kbd>Left-click</kbd> for a whirlwind.',
    );
  lastHp = player.hp;
}

/** Show queued tips one at a time, each for a few seconds, with a breather between them. */
function showNextTip(dt: number) {
  // --- display: one at a time, with a breather between them ---
  if (tipTimer > 0) {
    tipTimer -= dt;
    if (tipTimer <= 0) {
      tipEl.classList.remove('show');
      tipCooldown = 4;
    }
    return;
  }
  tipCooldown -= dt;
  if (tipCooldown > 0 || !tipQueue.length || game.mode !== 'play') return;
  const [id, html] = tipQueue.shift()!;
  seenTips.add(id);
  try {
    localStorage.setItem(TIPS_KEY, JSON.stringify([...seenTips]));
  } catch {
    /* ignore */
  }
  tipEl.innerHTML = `<b class="tip-h">Tip</b>${html}`;
  tipEl.classList.add('show');
  tipTimer = 7.5;
}
