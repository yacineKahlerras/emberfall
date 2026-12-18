import { game } from './state';
import { input } from '../core/input';
import { progress } from './progress';
import { shrines } from './interact';

/**
 * One-time contextual tips: each lesson appears once, the first time it's
 * relevant, instead of a wall of controls up front. Remembered across sessions.
 */
const KEY = 'emberfall-tips-v1';
const seen = new Set<string>(JSON.parse(localStorage.getItem(KEY) ?? '[]'));
const el = document.getElementById('tip')!;
let showT = 0, queue: [string, string][] = [], cooldown = 0;

function tip(id: string, html: string) {
  if (seen.has(id) || queue.some((q) => q[0] === id)) return;
  queue.push([id, html]);
}

let lastHp = 0, wasFighting = false, gold0 = -1;
// the full controls line tucks itself away after a few minutes; ? brings it back
const controls = document.getElementById('controls')!;
let playT = 0, tucked = false, pinned = false;
function tuck(v: boolean) {
  tucked = v;
  controls.classList.toggle('tucked', v);
}
export function updateTips(dt: number) {
  const p = game.player;
  if (!p || game.mode === 'start') return;
  if (game.mode === 'play') playT += dt;
  if (!tucked && !pinned && playT > 150) tuck(true);
  if (input.pressed('Slash')) { pinned = tucked; tuck(!tucked); }
  // --- triggers ---
  const fighting = game.enemies.some((e) => e.engaged && e.alive && e.position.distanceToSquared(p.position) < 400);
  if (fighting && !wasFighting) tip('lock', '<kbd>T</kbd> or <kbd>Middle-click</kbd> locks on to a foe. <kbd>Q</kbd> dodges through attacks.');
  if (fighting && p.hp < p.maxHp * 0.85 && lastHp > p.hp) tip('block', 'Hold <kbd>Right-click</kbd> to raise your shield. Tap it just as a blow lands to <b>parry</b> and stagger the attacker.');
  wasFighting = fighting;
  if (p.alive && p.hp < p.maxHp * 0.45 && progress.potions > 0) tip('flask', 'Wounded! Press <kbd>4</kbd> to drink from your flask. Pray at a shrine to refill it.');
  if (gold0 < 0) gold0 = progress.gold;
  if (progress.gold >= gold0 + 40) tip('gold', 'Spend gold with <b>Odo the Peddler</b> in the town square, or take a contract from the <b>hunt board</b>.');
  if (shrines.some((s) => s.found)) tip('shrine', 'Pray at shrines with <kbd>E</kbd> to heal and refill your flask. Open the map with <kbd>M</kbd> to travel between them.');
  if (progress.level >= 2) tip('abilities', 'Abilities: <kbd>1</kbd> Ember Bolt, <kbd>2</kbd> Leap Slam, <kbd>3</kbd> Flame Nova. Hold <kbd>Left-click</kbd> for a whirlwind.');
  lastHp = p.hp;
  // --- display: one at a time, with a breather between them ---
  if (showT > 0) {
    showT -= dt;
    if (showT <= 0) { el.classList.remove('show'); cooldown = 4; }
    return;
  }
  cooldown -= dt;
  if (cooldown > 0 || !queue.length || game.mode !== 'play') return;
  const [id, html] = queue.shift()!;
  seen.add(id);
  try { localStorage.setItem(KEY, JSON.stringify([...seen])); } catch { /* ignore */ }
  el.innerHTML = `<b class="tip-h">Tip</b>${html}`;
  el.classList.add('show');
  showT = 7.5;
}
