// The cached sample banks: each sound recipe rendered once per variant and kept.
import type { Surface } from '../../surface';
import { cachedBuffer } from '../engine';
import * as D from '../dsp';

// ---------- cached sample banks ----------
export const footstepSample = (surface: Surface, i: number) =>
  cachedBuffer(`sfx:step:${surface}:${i}`, (sampleRate) => D.footstep(sampleRate, surface, i + 1));
export const whooshSample = (k: 'blade' | 'cloth' | 'heavy' | 'arrow', i: number) =>
  cachedBuffer(`sfx:whoosh:${k}:${i}`, (sampleRate) => D.whoosh(sampleRate, k, i + 1));
export const impactSample = (material: D.Material, i: number, heavy: boolean) =>
  cachedBuffer(`sfx:${material}:${i}:${heavy ? 1 : 0}`, (sampleRate) => D.impact(sampleRate, material, i, heavy));
export const coinSample = (i: number) => cachedBuffer(`sfx:coin:${i}`, (sampleRate) => D.coin(sampleRate, i + 1));
export const gruntSample = (k: 'hurt' | 'death', i: number) =>
  cachedBuffer(`sfx:${k}:${i}`, (sampleRate) => D.grunt(sampleRate, i + 1, k));
export const tinkSample = () => cachedBuffer('sfx:tink', (sampleRate) => D.tink(sampleRate, 2093, 1)); // C7, pitched by rate
export const potterySample = (i: number) => cachedBuffer(`sfx:pot:${i}`, (sampleRate) => D.pottery(sampleRate, i + 1));
export const splinterSample = (barrel: boolean, i: number) =>
  cachedBuffer(`sfx:spl:${barrel ? 'b' : 'c'}:${i}`, (sampleRate) => D.splinter(sampleRate, i + 1, barrel));
export const debrisSample = (clay: boolean, i: number) =>
  cachedBuffer(`sfx:deb:${clay ? 'c' : 'w'}:${i}`, (sampleRate) => D.debrisTick(sampleRate, i + 1, clay));
export const grassSample = (i: number) =>
  cachedBuffer(`sfx:grass:${i}`, (sampleRate) => D.grassSwish(sampleRate, i + 1));
export const wadeSample = (i: number) => cachedBuffer(`sfx:wade:${i}`, (sampleRate) => D.wade(sampleRate, i + 1));
export const rushLoopSample = () => cachedBuffer('sfx:rush', (sampleRate) => D.rushLoop(sampleRate, 1, 3));
export const swimStrokeSample = (kick: boolean, i: number) =>
  cachedBuffer(`sfx:stroke:${kick ? 'k' : 'p'}:${i}`, (sampleRate) => D.swimStroke(sampleRate, i + 1, kick));
export const plungeSample = (i: number) => cachedBuffer(`sfx:plunge:${i}`, (sampleRate) => D.plunge(sampleRate, i + 1));
export const ledgeGrabSample = (stone: boolean, i: number) =>
  cachedBuffer(`sfx:ledge:${stone ? 's' : 'w'}:${i}`, (sampleRate) => D.ledgeGrab(sampleRate, i + 1, stone));
export const effortSample = (i: number) =>
  cachedBuffer(`sfx:effort:${i}`, (sampleRate) => D.effort(sampleRate, i + 1), 24000);
export const cawSample = (i: number) => cachedBuffer(`amb:caw:${i}`, (sampleRate) => D.caw(sampleRate, i + 1), 24000); // shared with the ambience crows
export const wingFlapSample = (i: number) =>
  cachedBuffer(`sfx:flaps:${i}`, (sampleRate) => D.wingFlaps(sampleRate, i + 1, 6 + i));
export const whinnySample = (i: number) =>
  cachedBuffer(`sfx:whinny:${i}`, (sampleRate) => D.whinny(sampleRate, i + 1), 24000);
export const snortSample = (i: number) => cachedBuffer(`sfx:snort:${i}`, (sampleRate) => D.snort(sampleRate, i + 1));
export const fireCrackleSample = (big: boolean, i: number) =>
  cachedBuffer(`sfx:crackle:${big ? 'b' : 's'}:${i}`, (sampleRate) => D.fireCrackle(sampleRate, i + 1, big));
export const thunderCrackSample = (i: number) =>
  cachedBuffer(`sfx:tcrack:${i}`, (sampleRate) => D.thunderCrack(sampleRate, i + 1));
export const brownNoiseLoop = () =>
  cachedBuffer('amb:brown', (sampleRate) => D.noiseLoop(sampleRate, 'brown'.length * 7, 'brown', 5), 32000); // the ambience's own brown bed
export const fireLoopSample = () => cachedBuffer('amb:fireLoop', (sampleRate) => D.fireLoop(sampleRate, 1, 6), 32000);
export const whiteNoiseLoop = () => cachedBuffer('noise:white', (sampleRate) => D.noiseLoop(sampleRate, 3, 'white', 2));
