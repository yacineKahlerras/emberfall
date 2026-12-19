// Schedules the incidental sounds of each place (birds, anvil, frogs, drips...) at random intervals.
import type { Ambience } from './ambience';
import type { AmbiencePlace } from './types';
import { playBird, playWoodpecker, playDistantDog, playHawk, playFishJump, playFrog, playCrow } from './wildlifeSounds';
import { playCreak, playAnvil, playLap, playBubbles, playToll, playDrip, playGrind } from './placeSounds';

export function playIncidentals(
  ambience: Ambience,
  time: number,
  place: AmbiencePlace,
  hamlet: boolean,
  rain: number,
  indoors: number,
) {
  const inside = Math.max(0, Math.min(1, indoors));
  // incidental events: [name, mean interval s] per place
  const quietRain = 1 + rain * 2;
  const events: [string, number, () => void][] = [];
  const birdInterval =
    place === 'forest'
      ? 2.2
      : place === 'field' || place === 'lake'
        ? 4
        : place === 'town'
          ? 6
          : place === 'heath'
            ? 9
            : 0;
  if (birdInterval) events.push(['bird', birdInterval * quietRain, () => playBird(place)]);
  if (place === 'forest') {
    events.push(['woodpecker', 26, () => playWoodpecker()], ['creak', 18, () => playCreak()]);
  }
  if (place === 'town' && !inside) {
    events.push(['anvil', hamlet ? 60 : 16, () => playAnvil()], ['dog', 28, () => playDistantDog()]);
  }
  if (place === 'heath') events.push(['hawk', 35, () => playHawk()]);
  if (place === 'lake') events.push(['lap', 1.6, () => playLap()], ['fish', 22, () => playFishJump()]);
  if (place === 'marsh')
    events.push(['frog', 1.3, () => playFrog()], ['bubble', 3.5, () => playBubbles()], ['crow', 40, () => playCrow()]);
  if (place === 'haunt') events.push(['crow', 16, () => playCrow()], ['toll', 75, () => playToll()]);
  if (place === 'crypt') events.push(['drip', 2.4, () => playDrip()], ['grind', 45, () => playGrind()]);
  const active = new Set(events.map((x) => x[0]));
  for (const [name, mean, fn] of events) {
    const dueAt = ambience.nextEventTime[name];
    if (dueAt === undefined) {
      ambience.nextEventTime[name] = time + Math.random() * mean;
      continue;
    }
    if (time > dueAt) {
      fn();
      ambience.nextEventTime[name] = time + mean * (0.35 + Math.random() * 1.3);
    }
  }
  for (const name of Object.keys(ambience.nextEventTime))
    if (name !== 'thunder' && !active.has(name)) delete ambience.nextEventTime[name];
}
