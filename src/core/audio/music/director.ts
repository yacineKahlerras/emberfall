// The music director: follows the region, crossfades themes, brings combat in and out, plays stingers.
// ---------- the director ----------
import type { Engine } from '../engine';
import { ThemePlayer } from './themePlayer';
import { CombatLayer } from './combatLayer';
import type { Region, StingerKind } from './types';
import { now, listener } from '../engine';
import { inCrypt, zoneAt } from '../../../world/layout';
import { REGION_THEME, THEMES } from './themes';
import { playStingerNotes } from './stingers';

export class MusicDirector {
  engine: Engine;
  isOn = true;
  theme: ThemePlayer | null = null;
  fadingThemes: ThemePlayer[] = [];
  combatLayer: CombatLayer;
  combatMix = 0;
  combatHold = 0;
  boss = false;
  region: Region | null = null;
  regionOverride: Region | null = null;
  candidateRegion: Region | null = null;
  candidateTime = 0;
  silentUntil = 0;
  stingUntil = 0;
  discoveredRegions = new Set<string>();
  startTime = 0;
  constructor(engine: Engine) {
    this.engine = engine;
    this.combatLayer = new CombatLayer(engine);
    this.startTime = now();
  }
  currentRegion(dark: boolean): Region {
    if (this.regionOverride) return this.regionOverride;
    if (listener.set) return inCrypt(listener.x, listener.z) ? 'crypt' : zoneAt(listener.x, listener.z);
    return dark ? 'marsh' : 'fields';
  }
  update(dt: number, combat: boolean, dark: boolean) {
    const time = now();
    // region with hysteresis: a new region must hold for a second before the music follows
    const region = this.currentRegion(dark);
    if (region !== this.candidateRegion) {
      this.candidateRegion = region;
      this.candidateTime = 0;
    }
    this.candidateTime += dt;
    const themeId = REGION_THEME[region];
    if ((!this.theme || (this.candidateTime > 1 && themeId !== this.theme.theme.id)) && time >= this.silentUntil) {
      this.region = region;
      const first = !this.theme;
      if (this.theme) {
        this.theme.fadeOut(time, 4);
        this.fadingThemes.push(this.theme);
      }
      this.theme = new ThemePlayer(this.engine, THEMES[themeId], time + (first ? 1.5 : 1.2), first ? 5 : 4);
    }
    this.fadingThemes = this.fadingThemes.filter((player) => time < player.goneAt + 6);
    // combat: in fast, out with a cadence after a short grace period
    if (combat) {
      this.combatHold = 2.2;
      if (this.theme && time >= this.silentUntil) this.combatLayer.start(time, this.theme.theme);
    } else this.combatHold -= dt;
    if (!combat && this.combatHold <= 0 && this.combatLayer.isOn) this.combatLayer.end(time);
    this.combatMix +=
      ((this.combatLayer.isOn && !this.combatLayer.isEnding ? 1 : 0) - this.combatMix) * Math.min(1, dt * 1.5);
    this.combatLayer.setBoss(this.boss && this.combatLayer.isOn && !this.combatLayer.isEnding, time);
    this.combatLayer.update(time);
    if (this.theme) {
      const quiet = time < this.silentUntil ? 0 : time < this.stingUntil ? 0.25 : 1;
      this.theme.setLevel(Math.min(quiet, 1 - this.combatMix * 0.85), 0.4, time);
      this.theme.update(time);
    }
  }
  stinger(kind: StingerKind) {
    const time = now() + 0.04;
    const theme = this.theme?.theme ?? THEMES.fields;
    // stingers sit in the region's key, major for rewards
    const pitchClass = theme.root % 12,
      root = 60 + (pitchClass > 6 ? pitchClass - 12 : pitchClass);
    const length = playStingerNotes(kind, time, root, this.engine.bus.stinger) ?? 3;
    this.stingUntil = Math.max(this.stingUntil, time + length * 0.8);
    if (kind === 'death') {
      this.silentUntil = time + 9;
      this.combatLayer.end(time);
    }
    if (kind === 'victory') {
      this.combatLayer.levelGain.gain.setTargetAtTime(0.0001, time, 0.3);
      this.combatLayer.isOn = false;
      this.combatLayer.isEnding = false;
      this.combatLayer.nextStepTime = 0;
    }
  }
  /** A stinger the first time a region is entered this session. */
  discover(region: string, kind: StingerKind = 'discovery') {
    if (this.discoveredRegions.has(region)) return false;
    this.discoveredRegions.add(region);
    if (now() - this.startTime < 3) return false; // not for the place you load into
    this.stinger(kind);
    return true;
  }
}
