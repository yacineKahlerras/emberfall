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
const WIN = new URLSearchParams(location.search).get('win');
const KEY = 'emberfall-save-v1' + (WIN ? ':' + WIN : '');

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
  tod?: number;
  wx?: unknown;
  fog?: string; // ---- map fog of war: base64 bitset of visited cells
  purse?: ReturnType<typeof purseSave>; // gold dropped at death, still lying out there
}

export const hasSave = () => !!localStorage.getItem(KEY);
export const clearSave = () => localStorage.removeItem(KEY);

// a small ember in the corner whenever the game saves, so players trust it and know when it's safe to quit
let saveMark: HTMLDivElement | null = null;
let lastMark = 0;
function showSaved() {
  const now = performance.now();
  if (now - lastMark < 4000) return; // bursts of saves show once
  lastMark = now;
  if (!saveMark) {
    saveMark = document.createElement('div');
    saveMark.innerHTML = '<i></i><span>Saved</span>';
    Object.assign(saveMark.style, {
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
    const i = saveMark.firstChild as HTMLElement;
    Object.assign(i.style, {
      width: '10px',
      height: '10px',
      transform: 'rotate(45deg)',
      background: 'radial-gradient(#fff3c0, #ffa030 60%, #b04a10)',
      boxShadow: '0 0 10px #ff8a20',
    });
    document.body.appendChild(saveMark);
  }
  saveMark.animate(
    [
      { opacity: 0, transform: 'translateY(6px)' },
      { opacity: 0.9, transform: 'translateY(0)', offset: 0.15 },
      { opacity: 0.9, offset: 0.75 },
      { opacity: 0 },
    ],
    { duration: 2200, easing: 'ease-out' },
  );
  (saveMark.firstChild as HTMLElement).animate(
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
  const p = game.player;
  if (!p || !p.alive || game.mode === 'start') return;
  const data: Save = {
    v: 1,
    progress: {
      level: progress.level,
      xp: progress.xp,
      gold: progress.gold,
      potions: progress.potions,
      maxPotions: progress.maxPotions,
    },
    player: {
      maxHp: p.maxHp,
      damageMult: p.damageMult,
      cdMult: p.cdMult,
      ember: p.swordName === 'Emberblade',
      x: p.position.x,
      z: p.position.z,
      yaw: p.yaw,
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
    localStorage.setItem(KEY, JSON.stringify(data));
    if (quiet === false) showSaved();
  } catch {
    /* private mode: no saves */
  }
}

/** Apply a saved game. Returns false if there is none or it can't be read. */
export function loadGame(): boolean {
  let d: Save;
  try {
    d = JSON.parse(localStorage.getItem(KEY) ?? 'null');
  } catch {
    return false;
  }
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
  restoreSecrets();
  ui.swordName(p.swordName, d.player.ember);
  p.syncGear(); // wear what was saved without the "new gear" flourish
  if (d.horse) horseLoad(d.horse);
  fishingLoad(d.fishing);
  atmosphereLoad(d.tod);
  weatherLoad(d.wx);
  // ---- map fog of war: older saves reveal around the shrines found and where you stand
  fogLoad(d.fog, [...shrines.filter((s) => s.found).map((s) => s.pos), { x: d.player.x, z: d.player.z }]);
  purseLoad(d.purse);
  progress.onChange?.();
  return true;
}

let t = 0;
export function updateSave(dt: number) {
  t += dt;
  if (t > 30 && game.mode === 'play') {
    t = 0;
    saveGame(true);
  }
}
addEventListener('beforeunload', saveGame);
