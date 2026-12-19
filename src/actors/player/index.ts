// The player's knight: movement, swimming, mantling, the sword combo, blocking and parrying, abilities and the flask.
// Player (player.ts) holds the state; each step of its per-frame update lives in its own file here.
export { Player } from './player';
export { ABILITIES } from './moves';
export type { DamageOpts, DamageResult } from './types';
