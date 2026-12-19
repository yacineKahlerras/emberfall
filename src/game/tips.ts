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
const KEY = 'emberfall-tips-v1';
const seen = new Set<string>(JSON.parse(localStorage.getItem(KEY) ?? '[]'));
const el = document.getElementById('tip')!;
let showT = 0,
  queue: [string, string][] = [],
  cooldown = 0;

function tip(id: string, html: string) {
  if (seen.has(id) || queue.some((q) => q[0] === id)) return;
  queue.push([id, html]);
}

let lastHp = 0,
  wasFighting = false,
  gold0 = -1;
// the full controls line tucks itself away after a few minutes; ? brings it back
const controls = document.getElementById('controls')!;
let playT = 0,
  tucked = false,
  pinned = false;
function tuck(v: boolean) {
  tucked = v;
  controls.classList.toggle('tucked', v);
}
export function updateTips(dt: number) {
  const p = game.player;
  if (!p || game.mode === 'start') return;
  if (game.mode === 'play') playT += dt;
  if (!tucked && !pinned && playT > 150) tuck(true);
  if (input.pressed('Slash')) {
    pinned = tucked;
    tuck(!tucked);
  }
  // --- triggers ---
  const fighting = game.enemies.some((e) => e.engaged && e.alive && e.position.distanceToSquared(p.position) < 400);
  if (fighting && !wasFighting)
    tip('lock', '<kbd>T</kbd> or <kbd>Middle-click</kbd> locks on to a foe. <kbd>Q</kbd> dodges through attacks.');
  if (fighting && p.hp < p.maxHp * 0.85 && lastHp > p.hp)
    tip(
      'block',
      'Hold <kbd>Right-click</kbd> to raise your shield. Tap it just as a blow lands to <b>parry</b>: the attacker reels, and your next blow is a crushing <b>riposte</b>.',
    );
  wasFighting = fighting;
  if (p.alive && p.hp < p.maxHp * 0.45 && progress.potions > 0)
    tip('flask', 'Wounded! Press <kbd>4</kbd> to drink from your flask. Pray at a shrine to refill it.');
  if (gold0 < 0) gold0 = progress.gold;
  if (progress.gold >= gold0 + 40)
    tip(
      'gold',
      'Spend gold with <b>Odo the Peddler</b> in the town square, or take a contract from the <b>hunt board</b>.',
    );
  if (shrines.some((s) => s.found))
    tip(
      'shrine',
      'Pray at shrines with <kbd>E</kbd> to heal and refill your flask. Open the map with <kbd>M</kbd> to travel between them.',
    );
  if (shards.some((s) => !s.taken && s.pos.distanceTo(p.position) < 30))
    tip(
      'shard',
      'That glow is an <b>Ember Shard</b>. Twelve lie hidden across the valley; every third you find makes you permanently stronger.',
    );
  if (secrets.some((s) => !s.found && s.pos.distanceTo(p.position) < 7))
    tip(
      'emberling',
      'Something glints here. Mossy stones and half-built cairns often hide an <b>Emberling</b>: press <kbd>E</kbd> to take a look.',
    );
  if (Math.hypot(p.position.x - STONES.x, p.position.z - STONES.z) < 18)
    tip(
      'trial',
      'Kneel at the altar to begin the <b>Trial of the Stones</b>: three waves, a fat purse, and it can be repeated.',
    );
  if (progress.level >= 3 && Math.hypot(p.position.x - CITY.x, p.position.z - CITY.z) < 30)
    tip('hunts', 'The <b>hunt board</b> by the square posts bounties on named beasts out in the wilds.');
  if (!p.alive)
    tip(
      'purse',
      'When you fall, part of your gold stays where you died. Walk back to the <b>golden light</b> to reclaim it.',
    );
  if (progress.level >= 2)
    tip(
      'abilities',
      'Abilities: <kbd>1</kbd> Ember Bolt, <kbd>2</kbd> Leap Slam, <kbd>3</kbd> Flame Nova. Hold <kbd>Left-click</kbd> for a whirlwind.',
    );
  lastHp = p.hp;
  // --- display: one at a time, with a breather between them ---
  if (showT > 0) {
    showT -= dt;
    if (showT <= 0) {
      el.classList.remove('show');
      cooldown = 4;
    }
    return;
  }
  cooldown -= dt;
  if (cooldown > 0 || !queue.length || game.mode !== 'play') return;
  const [id, html] = queue.shift()!;
  seen.add(id);
  try {
    localStorage.setItem(KEY, JSON.stringify([...seen]));
  } catch {
    /* ignore */
  }
  el.innerHTML = `<b class="tip-h">Tip</b>${html}`;
  el.classList.add('show');
  showT = 7.5;
}
