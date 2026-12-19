// Enemies: every hostile creature in Emberfall, from slimes and skeletons to the bosses.
// This is the front door: other code imports from here. The pieces live in this folder:
// stats.ts (numbers per kind), attacks/ (what each kind can do), ai/ (the state machine),
// damage.ts / death.ts / respawn.ts (getting hit and dying), body.ts / animate*.ts (the model),
// camp/ (bandits idling round their campfire), spikes.ts, sight.ts, hits.ts (shared helpers).
export { Enemy } from './enemy';
export type { Kind, SpawnOpts } from './types';
export { spawnEnemy, resetCamps } from './spawn';
export { lineOfSight } from './sight';
export { eruptSpikes, updateSpikes } from './spikes';
export { setAlertHandler, setKillHandler, setBossIntroHandler } from './events';
