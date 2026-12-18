import { game } from './state';
import { progress } from './progress';
import { quest, restoreSideQuests } from './story';
import { restoreShards } from './shards';
import { shrines } from './interact';
import { bought } from './menus';
import { ui } from './ui';
import { horseSave, horseLoad } from '../actors/horse';
import { fishingSave, fishingLoad } from './fishing';

/**
 * Autosave to localStorage: character, quests, discovered shrines and slain
 * bosses. Saved every half minute and whenever something important happens.
 */
const KEY = 'emberfall-save-v1';

interface Save {
  v: 1;
  progress: { level: number; xp: number; gold: number; potions: number; maxPotions: number };
  player: { maxHp: number; damageMult: number; cdMult: number; ember: boolean; x: number; z: number; yaw: number };
  quest: typeof quest;
  bought: typeof bought;
  shrines: string[];
  bosses: string[];
  horse?: { x: number; z: number; yaw: number };
  fishing?: ReturnType<typeof fishingSave>;
}

export const hasSave = () => !!localStorage.getItem(KEY);
export const clearSave = () => localStorage.removeItem(KEY);

export function saveGame() {
  const p = game.player;
  if (!p || !p.alive || game.mode === 'start') return;
  const data: Save = {
    v: 1,
    progress: { level: progress.level, xp: progress.xp, gold: progress.gold, potions: progress.potions, maxPotions: progress.maxPotions },
    player: { maxHp: p.maxHp, damageMult: p.damageMult, cdMult: p.cdMult, ember: p.swordName === 'Emberblade', x: p.position.x, z: p.position.z, yaw: p.yaw },
    quest: { ...quest },
    bought: { ...bought },
    shrines: shrines.filter((s) => s.found).map((s) => s.name),
    bosses: game.enemies.filter((e) => e.isBoss && !e.alive).map((e) => e.kind),
    horse: horseSave(),
    fishing: fishingSave(),
  };
  try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* private mode: no saves */ }
}

/** Apply a saved game. Returns false if there is none or it can't be read. */
export function loadGame(): boolean {
  let d: Save;
  try { d = JSON.parse(localStorage.getItem(KEY) ?? 'null'); } catch { return false; }
  if (!d || d.v !== 1) return false;
  const p = game.player;
  Object.assign(progress, d.progress);
  Object.assign(quest, d.quest);
  Object.assign(bought, d.bought);
  p.armorTier(bought.armor);
  ui.honed(bought.edge);
  if (d.player.ember) p.upgradeSword();
  p.maxHp = d.player.maxHp;
  p.hp = p.maxHp;
  p.damageMult = d.player.damageMult;
  p.cdMult = d.player.cdMult;
  for (const s of shrines) if (d.shrines.includes(s.name)) s.found = true;
  for (const e of game.enemies) if (e.isBoss && d.bosses.includes(e.kind)) e.vanish();
  p.teleport(d.player.x, d.player.z, d.player.yaw);
  restoreSideQuests();
  restoreShards();
  ui.swordName(p.swordName, d.player.ember);
  if (d.horse) horseLoad(d.horse);
  fishingLoad(d.fishing);
  progress.onChange?.();
  return true;
}

let t = 0;
export function updateSave(dt: number) {
  t += dt;
  if (t > 30 && game.mode === 'play') { t = 0; saveGame(); }
}
addEventListener('beforeunload', saveGame);
