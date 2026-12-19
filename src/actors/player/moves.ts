// The knight's attack moves (timing, reach, lunge, spin), the six-hit combo order and the ability list.
// Pure data: tweak numbers here without reading any logic.
import type { SwingName } from '../humanoid';
import type { StrikeDef } from '../../game/combat';

/** One attack: which keyframed swing to play, when it hits, how it moves the body. */
export interface Move extends StrikeDef {
  swing: SwingName;
  duration: number;
  hitTimes: number[]; // normalized times the blade connects
  lungeSpeed: number; // forward speed during the lunge window
  lungeWindow?: [number, number];
  spinAngle?: number; // extra body turn in radians (spin attacks)
  spinWindow?: [number, number];
  chainFrom: number; // from here a queued click flows into the next move
  trailWindow: [number, number];
  isFiery?: boolean; // flames along the blade
}

const makeMove = (m: Partial<Move> & Pick<Move, 'swing' | 'duration' | 'hitTimes' | 'damage'>): Move => ({
  reach: 2.6,
  arc: 1.25,
  knock: 5,
  heavy: false,
  lungeSpeed: 4,
  chainFrom: 0.68,
  trailWindow: [0.18, 0.62],
  ...m,
});

export const MOVES = {
  slashR: makeMove({ swing: 'slashR', duration: 0.46, hitTimes: [0.42], damage: 12 }),
  slashL: makeMove({ swing: 'slashL', duration: 0.46, hitTimes: [0.42], damage: 13 }),
  thrust: makeMove({
    swing: 'thrust',
    duration: 0.5,
    hitTimes: [0.43],
    damage: 17,
    reach: 3.4,
    arc: 0.55,
    knock: 8,
    lungeSpeed: 8,
    lungeWindow: [0.3, 0.5],
    trailWindow: [0.32, 0.55],
  }),
  spin: makeMove({
    swing: 'spin',
    duration: 0.64,
    hitTimes: [0.5, 0.68],
    damage: 11,
    reach: 2.9,
    arc: Math.PI,
    knock: 7,
    lungeSpeed: 3,
    spinAngle: Math.PI * 2,
    spinWindow: [0.32, 0.8],
    trailWindow: [0.3, 0.85],
    chainFrom: 0.78,
  }),
  rising: makeMove({
    swing: 'rising',
    duration: 0.56,
    hitTimes: [0.38],
    damage: 16,
    arc: 1.1,
    knock: 3,
    lungeSpeed: 5,
    lungeWindow: [0.22, 0.42],
    trailWindow: [0.27, 0.55],
  }),
  overhead: makeMove({
    swing: 'overhead',
    duration: 0.72,
    hitTimes: [0.52],
    damage: 28,
    reach: 3.1,
    arc: 0.9,
    knock: 11,
    heavy: true,
    lungeSpeed: 6,
    chainFrom: 0.85,
    trailWindow: [0.42, 0.62],
  }),
  dash: makeMove({
    swing: 'thrust',
    duration: 0.55,
    hitTimes: [0.4, 0.46],
    damage: 14,
    reach: 3.2,
    arc: 0.8,
    knock: 10,
    lungeSpeed: 15,
    lungeWindow: [0.15, 0.5],
    trailWindow: [0.3, 0.6],
  }),
  heavy: makeMove({
    swing: 'overhead',
    duration: 0.72,
    hitTimes: [0.52],
    damage: 42,
    reach: 3.4,
    arc: 1.0,
    knock: 14,
    heavy: true,
    lungeSpeed: 7,
    trailWindow: [0.38, 0.62],
    isFiery: true,
  }),
  whirl: makeMove({
    swing: 'whirl',
    duration: 1.45,
    hitTimes: [0.1, 0.22, 0.34, 0.46, 0.58, 0.7, 0.82],
    damage: 10,
    reach: 3.4,
    arc: Math.PI,
    knock: 5,
    lungeSpeed: 2.2,
    lungeWindow: [0, 0.85],
    spinAngle: Math.PI * 6,
    spinWindow: [0.02, 0.86],
    trailWindow: [0.02, 0.86],
    isFiery: true,
  }),
  cast: makeMove({ swing: 'cast', duration: 0.62, hitTimes: [], damage: 0, lungeSpeed: 0, chainFrom: 0.6 }),
  nova: makeMove({ swing: 'nova', duration: 0.85, hitTimes: [], damage: 0, lungeSpeed: 0, chainFrom: 0.8 }),
} satisfies Record<string, Move>;
export type MoveName = keyof typeof MOVES;
export const COMBO: MoveName[] = ['slashR', 'slashL', 'thrust', 'spin', 'rising', 'overhead'];

/** The three spells on the number keys, with their cooldowns in seconds. */
export const ABILITIES = [
  { key: 'Digit1', name: 'Ember Bolt', cd: 2.2 },
  { key: 'Digit2', name: 'Leap Slam', cd: 7 },
  { key: 'Digit3', name: 'Flame Nova', cd: 11 },
];
