import { game } from './state';
import { progress } from './progress';
import { quest, restoreSideQuests } from './story';
import { restoreShards } from './shards';
import { restoreSecrets } from './secrets';
import { shrines } from './interact';
import { bought } from './menus';
import { ui } from './ui';
import { horseSave, horseLoad } from '../actors/horse';
import { fishingSave, fishingLoad } from './fishing';
import { atmosphereSave, atmosphereLoad } from '../world/atmosphere';
import { weatherSave, weatherLoad } from '../world/weather';
import { fogSave, fogLoad } from './fog'; // ---- map fog of war (ui agent)
import { purseSave, purseLoad } from './purse';

/**
 * Autosave to localStorage: character, quests, discovered shrines and slain
 * bosses. Saved every half minute and whenever something important happens.
 */
/** Test windows opened with ?win=NAME keep their own slot, so parallel playtests never overwrite each other. */
const TEST_WINDOW = new URLSearchParams(location.search).get('win');
const SAVE_KEY = 'emberfall-save-v1' + (TEST_WINDOW ? ':' + TEST_WINDOW : '');

interface SaveData {
  v: 1;
  progress: { level: number; xp: number; gold: number; potions: number; maxPotions: number };
  player: { maxHp: number; damageMult: number; cdMult: number; ember: boolean; x: number; z: number; yaw: number };
  quest: typeof quest;
  bought: typeof bought;
  shrines: string[];
  bosses: string[];
  horse?: { x: number; z: number; yaw: number };
  fishing?: ReturnType<typeof fishingSave>;
  tod?: number;
  wx?: unknown;
  fog?: string; // ---- map fog of war: base64 bitset of visited cells
  purse?: ReturnType<typeof purseSave>; // gold dropped at death, still lying out there
}

export const hasSave = () => !!localStorage.getItem(SAVE_KEY);
export const clearSave = () => localStorage.removeItem(SAVE_KEY);

// a small ember in the corner whenever the game saves, so players trust it and know when it's safe to quit
let savedIndicator: HTMLDivElement | null = null;
let lastIndicatorTime = 0;
function showSavedIndicator() {
  const now = performance.now();
  if (now - lastIndicatorTime < 4000) return; // bursts of saves show once
  lastIndicatorTime = now;
  if (!savedIndicator) {
    savedIndicator = document.createElement('div');
    savedIndicator.innerHTML = '<i></i><span>Saved</span>';
    Object.assign(savedIndicator.style, {
      position: 'fixed',
      right: '22px',
      bottom: '64px',
      display: 'flex',
      alignItems: 'center',
      gap: '8px',
      font: 'italic 13px Georgia, serif',
      color: '#ffdca0',
      textShadow: '0 1px 3px #000',
      opacity: '0',
      pointerEvents: 'none',
      zIndex: '20',
      letterSpacing: '0.06em',
    });
    const icon = savedIndicator.firstChild as HTMLElement;
    Object.assign(icon.style, {
      width: '10px',
      height: '10px',
      transform: 'rotate(45deg)',
      background: 'radial-gradient(#fff3c0, #ffa030 60%, #b04a10)',
      boxShadow: '0 0 10px #ff8a20',
    });
    document.body.appendChild(savedIndicator);
  }
  savedIndicator.animate(
    [
      { opacity: 0, transform: 'translateY(6px)' },
      { opacity: 0.9, transform: 'translateY(0)', offset: 0.15 },
      { opacity: 0.9, offset: 0.75 },
      { opacity: 0 },
    ],
    { duration: 2200, easing: 'ease-out' },
  );
  (savedIndicator.firstChild as HTMLElement).animate(
    [
      { transform: 'rotate(45deg) scale(1)' },
      { transform: 'rotate(225deg) scale(1.25)' },
      { transform: 'rotate(405deg) scale(1)' },
    ],
    { duration: 1100, easing: 'ease-in-out' },
  );
}

/** `quiet` (or an event, when used as a listener): the periodic background save shows no mark. */
export function saveGame(quiet: boolean | Event = false) {
  const player = game.player;
  if (!player || !player.alive || game.mode === 'start') return;
  const data: SaveData = {
    v: 1,
    progress: {
      level: progress.level,
      xp: progress.xp,
      gold: progress.gold,
      potions: progress.potions,
      maxPotions: progress.maxPotions,
    },
    player: {
      maxHp: player.maxHp,
      damageMult: player.damageMult,
      cdMult: player.cooldownMultiplier,
      ember: player.swordName === 'Emberblade',
      x: player.position.x,
      z: player.position.z,
      yaw: player.yaw,
    },
    quest: { ...quest },
    bought: { ...bought },
    shrines: shrines.filter((s) => s.found).map((s) => s.name),
    bosses: game.enemies.filter((e) => e.isBoss && !e.alive).map((e) => e.kind),
    horse: horseSave(),
    fishing: fishingSave(),
    tod: atmosphereSave(),
    wx: weatherSave(),
    fog: fogSave(), // ---- map fog of war
    purse: purseSave(),
  };
  try {
    localStorage.setItem(SAVE_KEY, JSON.stringify(data));
    if (quiet === false) showSavedIndicator();
  } catch {
    /* private mode: no saves */
  }
}

/** Apply a saved game. Returns false if there is none or it can't be read. */
export function loadGame(): boolean {
  let saved: SaveData;
  try {
    saved = JSON.parse(localStorage.getItem(SAVE_KEY) ?? 'null');
  } catch {
    return false;
  }
  if (!saved || saved.v !== 1) return false;
  const player = game.player;
  Object.assign(progress, saved.progress);
  Object.assign(quest, saved.quest);
  Object.assign(bought, saved.bought);
  player.armorTier(bought.armor);
  ui.showHonedTier(bought.edge);
  if (saved.player.ember) player.upgradeSword();
  player.maxHp = saved.player.maxHp;
  player.hp = player.maxHp;
  player.damageMult = saved.player.damageMult;
  player.cooldownMultiplier = saved.player.cdMult;
  for (const shrine of shrines) if (saved.shrines.includes(shrine.name)) shrine.found = true;
  for (const enemy of game.enemies) if (enemy.isBoss && saved.bosses.includes(enemy.kind)) enemy.vanish();
  player.teleport(saved.player.x, saved.player.z, saved.player.yaw);
  restoreSideQuests();
  restoreShards();
  restoreSecrets();
  ui.swordName(player.swordName, saved.player.ember);
  player.syncGear(); // wear what was saved without the "new gear" flourish
  if (saved.horse) horseLoad(saved.horse);
  fishingLoad(saved.fishing);
  atmosphereLoad(saved.tod);
  weatherLoad(saved.wx);
  // ---- map fog of war: older saves reveal around the shrines found and where you stand
  fogLoad(saved.fog, [...shrines.filter((s) => s.found).map((s) => s.pos), { x: saved.player.x, z: saved.player.z }]);
  purseLoad(saved.purse);
  progress.onChange?.();
  return true;
}

let timeSinceSave = 0;
export function updateSave(dt: number) {
  timeSinceSave += dt;
  if (timeSinceSave > 30 && game.mode === 'play') {
    timeSinceSave = 0;
    saveGame(true);
  }
}
addEventListener('beforeunload', saveGame);
