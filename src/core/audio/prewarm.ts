// Pre-renders the sounds that play first and most, in idle slices, so their first play never hitches.
import type { Surface } from '../surface';
import { prewarmNote, drumPrewarmJobs } from './music';
import { cachedBuffer, prewarmBuffers } from './engine';
import * as D from './dsp';
import {
  footstepSample,
  whooshSample,
  impactSample,
  coinSample,
  gruntSample,
  tinkSample,
  rushLoopSample,
  potterySample,
  splinterSample,
  grassSample,
  debrisSample,
  wadeSample,
  swimStrokeSample,
  ledgeGrabSample,
  fireCrackleSample,
  plungeSample,
  effortSample,
  cawSample,
  wingFlapSample,
  whinnySample,
  fireLoopSample,
  thunderCrackSample,
} from './sfx/samples';

/** Pre-render the sounds that play first and most, in idle slices. */
export function prewarmCommonSounds() {
  const jobs: (() => void)[] = [];
  for (const s of ['grass', 'dirt', 'stone', 'wood', 'water', 'crypt'] as Surface[])
    for (let i = 0; i < 6; i++) jobs.push(() => footstepSample(s, i));
  for (let i = 0; i < 4; i++)
    jobs.push(
      () => whooshSample('blade', i),
      () => whooshSample('cloth', i),
      () => impactSample('flesh', i, false),
      () => impactSample('metal', i, false),
      () => coinSample(i),
    );
  for (let i = 0; i < 3; i++)
    jobs.push(
      () => impactSample('flesh', i, true),
      () => impactSample('bone', i, false),
      () => impactSample('slime', i, false),
      () => impactSample('shield', i, false),
      () => gruntSample('hurt', i),
    );
  for (const midi of [36, 48, 57, 60, 63, 66, 69, 72, 75, 78, 84]) jobs.push(() => prewarmNote('piano', midi));
  for (const midi of [36, 48, 60, 72, 84])
    jobs.push(
      () => prewarmNote('harp', midi),
      () => prewarmNote('lute', midi),
    );
  jobs.push(...drumPrewarmJobs());
  for (let i = 0; i < 3; i++)
    jobs.push(
      () => cachedBuffer(`sfx:ring:${i}`, (sampleRate) => D.ring(sampleRate, i + 1)),
      () => cachedBuffer(`sfx:glint:${i}`, (sampleRate) => D.ring(sampleRate, i + 11, 2900)),
      () => cachedBuffer(`sfx:glintR:${i}`, (sampleRate) => D.ring(sampleRate, i + 21, 830)),
      () => cachedBuffer(`sfx:ash:${i}`, (sampleRate) => D.ash(sampleRate, i + 1)),
      () => cachedBuffer(`sfx:gulp:${i}`, (sampleRate) => D.gulp(sampleRate, i + 1)),
      () => cachedBuffer(`sfx:creak:${i}`, (sampleRate) => D.creak(sampleRate, i + 1, 0.55, 1)),
      () => impactSample('wood', i, false),
      () => impactSample('wood', i, true),
      () => cachedBuffer(`sfx:fire:${i}`, (sampleRate) => D.fireWhoosh(sampleRate, i + 1)),
      () => cachedBuffer(`sfx:bark:${i}`, (sampleRate) => D.bark(sampleRate, i + 1), 24000),
    );
  for (let i = 0; i < 2; i++)
    jobs.push(
      () => cachedBuffer(`sfx:slam:${i}`, (sampleRate) => D.slam(sampleRate, i + 1)),
      () => cachedBuffer(`sfx:boom:${i}`, (sampleRate) => D.boom(sampleRate, i + 1)),
      () => gruntSample('death', i),
      () => cachedBuffer(`sfx:roar:${i}`, (sampleRate) => D.roar(sampleRate, i + 1), 24000),
      () => cachedBuffer(`sfx:howl:${i}`, (sampleRate) => D.howl(sampleRate, i + 1), 24000),
    );
  for (let i = 0; i < 4; i++)
    jobs.push(
      () => whooshSample('heavy', i),
      () => whooshSample('arrow', i),
    );
  jobs.push(tinkSample, rushLoopSample);
  for (let i = 0; i < 4; i++)
    jobs.push(
      () => potterySample(i),
      () => splinterSample(false, i),
      () => splinterSample(true, i),
      () => grassSample(i),
      () => debrisSample(false, i),
      () => debrisSample(true, i),
    );
  for (let i = 0; i < 6; i++) jobs.push(() => wadeSample(i));
  for (let i = 0; i < 4; i++)
    jobs.push(
      () => swimStrokeSample(false, i),
      () => swimStrokeSample(true, i),
      () => ledgeGrabSample(true, i),
      () => ledgeGrabSample(false, i),
      () => fireCrackleSample(false, i),
    );
  for (let i = 0; i < 3; i++)
    jobs.push(
      () => plungeSample(i),
      () => effortSample(i),
      () => cawSample(i),
      () => wingFlapSample(i),
      () => fireCrackleSample(true, i),
    );
  for (let i = 0; i < 2; i++) jobs.push(() => whinnySample(i));
  jobs.push(
    fireLoopSample,
    () => thunderCrackSample(0),
    () => thunderCrackSample(1),
  );
  prewarmBuffers(jobs);
}
