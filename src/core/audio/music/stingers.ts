// Stingers: short musical cues for discoveries, rewards, quests, victory, death and resting.
// ---------- stingers ----------
import type { StingerKind } from './types';
import { playChord, playNote } from './instruments';
import { playDrum } from './drums';

export function playStingerNotes(kind: StingerKind, time: number, majorRoot: number, dest: AudioNode) {
  const root = majorRoot;
  switch (kind) {
    case 'discovery':
    case 'shrine':
      return playDiscoveryStinger(kind, time, root, dest);
    case 'rest':
      return playRestStinger(kind, time, root, dest);
    case 'secret':
      return playSecretStinger(kind, time, root, dest);
    case 'levelUp':
      return playLevelUpStinger(kind, time, root, dest);
    case 'quest':
      return playQuestStinger(kind, time, root, dest);
    case 'chest':
      return playChestStinger(kind, time, root, dest);
    case 'victory':
      return playVictoryStinger(kind, time, root, dest);
    case 'death':
      return playDeathStinger(kind, time, root, dest);
  }
}

function playDiscoveryStinger(kind: StingerKind, time: number, root: number, dest: AudioNode): number {
  playChord('warm', time, [root - 12, root - 5, root + 2, root + 4], 0.55, 3, dest, 0.8);
  [root - 12, root - 5, root + 2, root + 4, root + 7, root + 14].forEach((midi, i) =>
    playNote('piano', time + i * 0.13, midi, 0.6 - i * 0.04, 3, dest),
  );
  [root + 26, root + 24, root + 19, root + 16].forEach((midi, i) =>
    playNote('harp', time + 1 + i * 0.1, midi, 0.35, 1, dest),
  );
  playNote('bell', time + 0.7, root + 12, 0.45, 3, dest);
  if (kind === 'shrine') playChord('choir', time + 0.4, [root, root + 4, root + 7, root + 11], 0.5, 3, dest, 1);
  return 4.5;
}

function playRestStinger(kind: StingerKind, time: number, root: number, dest: AudioNode): number {
  // waking by the fire: a lullaby phrase in 3/4 on the harp, a soft piano under it, a warm pad (I - IV - I)
  const beat = 0.42;
  const melody: [number, number, number][] = [
    [0, 7, 1],
    [1, 4, 1],
    [2, 7, 1],
    [3, 9, 1],
    [4, 7, 1],
    [5, 4, 1],
    [6, 2, 1],
    [7, 4, 1],
    [8, 0, 3],
  ];
  melody.forEach(([at, d, len], i) =>
    playNote(
      'harp',
      time + at * beat + (i % 3 ? 0.01 : 0),
      root + 12 + d,
      (i % 3 === 0 ? 0.36 : 0.28) * (i === 8 ? 1.1 : 1),
      len * beat,
      dest,
    ),
  );
  playNote('piano', time, root - 12, 0.3, 3 * beat, dest);
  playNote('piano', time + beat, root - 5, 0.18, 2 * beat, dest);
  playNote('piano', time + 3 * beat, root - 7, 0.28, 3 * beat, dest);
  playNote('piano', time + 4 * beat, root, 0.16, 2 * beat, dest);
  playNote('piano', time + 6 * beat, root - 12, 0.28, 2 * beat, dest);
  playNote('piano', time + 7 * beat, root - 8, 0.15, beat, dest);
  playNote('piano', time + 8 * beat, root - 12, 0.3, 4, dest);
  playNote('piano', time + 8 * beat + 0.04, root - 5, 0.2, 4, dest);
  playNote('piano', time + 8 * beat + 0.08, root + 4, 0.18, 4, dest);
  playChord('warm', time, [root - 12, root - 5, root + 4], 0.45, 3 * beat, dest, 0.6);
  playChord('warm', time + 3 * beat, [root - 7, root, root + 5], 0.4, 3 * beat, dest, 0.4);
  playChord('warm', time + 6 * beat, [root - 12, root - 5, root + 4], 0.45, 3 * beat + 1.5, dest, 0.4);
  playNote('bell', time + 8 * beat + 0.3, root + 24, 0.22, 3, dest);
  return 5;
}

function playSecretStinger(kind: StingerKind, time: number, root: number, dest: AudioNode): number {
  [root + 12, root + 16, root + 19, root + 23, root + 24].forEach((midi, i) =>
    playNote('harp', time + i * 0.08, midi, 0.4, 1, dest),
  );
  playNote('bell', time + 0.4, root + 24, 0.3, 2, dest);
  return 2;
}

function playLevelUpStinger(kind: StingerKind, time: number, root: number, dest: AudioNode): number {
  const scale = [0, 2, 4, 7, 9, 12, 14, 16, 19, 21, 24];
  scale.forEach((semitones, i) => playNote('harp', time + i * 0.04, root - 5 + semitones, 0.35 + i * 0.02, 1.2, dest));
  const climaxTime = time + 0.5;
  for (const midi of [root - 12, root - 5, root, root + 4, root + 7])
    playNote('brass', climaxTime, midi, 0.6, 1.5, dest);
  playChord('strings', climaxTime, [root - 24, root - 12, root + 4, root + 7, root + 12], 0.7, 1.8, dest, 0.1);
  playDrum('timpani', climaxTime, 0.8, dest, root - 24);
  playDrum('cymbal', climaxTime, 0.35, dest);
  playNote('bell', climaxTime + 0.05, root + 24, 0.35, 3, dest);
  playNote('bell', climaxTime + 0.2, root + 19, 0.25, 3, dest);
  return 3.2;
}

function playQuestStinger(kind: StingerKind, time: number, root: number, dest: AudioNode): number {
  const pickup = [
    [0, root - 5, 0.14],
    [0.17, root - 5, 0.14],
    [0.34, root - 5, 0.14],
    [0.52, root, 1.6],
  ] as const;
  for (const [d, m, len] of pickup) {
    playNote('brass', time + d, m, 0.65, len, dest);
    playNote('brass', time + d, m - 12, 0.4, len, dest);
  }
  playChord('strings', time, [root - 19, root - 15, root - 12], 0.5, 0.5, dest, 0.05);
  playChord('strings', time + 0.52, [root - 24, root - 12, root - 8, root - 5, root + 4], 0.7, 2, dest, 0.08);
  playDrum('timpani', time + 0.52, 0.8, dest, root - 24);
  playDrum('swell', time + 0.52, 0.8, dest);
  [root, root + 4, root + 7, root + 12, root + 16, root + 19].forEach((midi, i) =>
    playNote('harp', time + 0.9 + i * 0.07, midi, 0.35, 1, dest),
  );
  return 3.2;
}

function playChestStinger(kind: StingerKind, time: number, root: number, dest: AudioNode): number {
  [root, root + 4, root + 7, root + 11, root + 12, root + 16, root + 19, root + 23, root + 24].forEach((midi, i) =>
    playNote('harp', time + i * 0.055, midi, 0.35 + i * 0.03, 1.5, dest),
  );
  playChord('warm', time, [root - 12, root - 5, root + 4, root + 11], 0.45, 1.8, dest, 0.3);
  playNote('bell', time + 0.55, root + 24, 0.4, 3, dest);
  playNote('piano', time + 0.55, root + 12, 0.45, 2, dest);
  playNote('piano', time + 0.55, root + 16, 0.35, 2, dest);
  return 2.6;
}

function playVictoryStinger(kind: StingerKind, time: number, root: number, dest: AudioNode): number {
  for (let i = 0; i < 14; i++) playDrum('timpani', time + i * (0.11 - i * 0.004), 0.2 + i * 0.05, dest, root - 24);
  playDrum('swell', time + 1.2, 1, dest);
  const fanfareTime = time + 1.2;
  const line: [number, number, number][] = [
    [0, root, 0.18],
    [0.2, root + 4, 0.18],
    [0.4, root + 7, 0.18],
    [0.6, root + 12, 1],
  ];
  for (const [d, m, len] of line) {
    playNote('brass', fanfareTime + d, m, 0.7, len, dest);
    playNote('brass', fanfareTime + d, m - 12, 0.5, len, dest);
  }
  playDrum('taiko', fanfareTime, 1, dest);
  playDrum('cymbal', fanfareTime, 0.5, dest);
  playChord('strings', fanfareTime, [root - 24, root - 12, root - 5, root + 4], 0.7, 1.5, dest, 0.05);
  const cadenceTime = fanfareTime + 1.7; // bVI - bVII - I
  for (const [d, ch] of [
    [0, [root - 4, root, root + 3]],
    [0.45, [root - 2, root + 2, root + 5]],
    [0.9, [root, root + 4, root + 7, root + 12]],
  ] as const) {
    for (const midi of ch) playNote('brass', cadenceTime + d, midi, 0.65, d === 0.9 ? 2.8 : 0.4, dest);
    playDrum('timpani', cadenceTime + d, 0.7, dest, d === 0.9 ? root - 24 : ch[0] - 24);
  }
  const finaleTime = cadenceTime + 0.9;
  playChord('strings', finaleTime, [root - 24, root - 12, root - 5, root + 4, root + 7, root + 12], 0.8, 3, dest, 0.05);
  playChord('choir', finaleTime, [root, root + 4, root + 7], 0.6, 3, dest, 0.3);
  playDrum('cymbal', finaleTime, 0.7, dest);
  playDrum('taiko', finaleTime, 1, dest);
  playNote('bell', finaleTime, root + 24, 0.5, 4, dest);
  [0, 4, 7, 12, 16, 19, 24, 28].forEach((semitones, i) =>
    playNote('harp', finaleTime + 0.1 + i * 0.05, root + semitones, 0.35, 1.5, dest),
  );
  return 7.5;
}

function playDeathStinger(kind: StingerKind, time: number, root: number, dest: AudioNode): number {
  const midi = root - 3; // relative minor feeling, low and slow
  playChord('strings', time, [midi - 24, midi - 17, midi - 12, midi - 9], 0.8, 4, dest, 1.2);
  playDrum('gong', time, 0.9, dest, midi - 24);
  [midi + 7, midi + 3, midi + 2, midi].forEach((x, i) =>
    playNote('piano', time + 0.9 + i * 0.95, x, 0.5 - i * 0.05, 3, dest),
  );
  playChord('choir', time + 1, [midi - 12, midi - 5, midi], 0.4, 3, dest, 1.5);
  return 7;
}
