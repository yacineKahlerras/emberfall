/** The barrow's dead: who stands where, and Sir Aldric, the boss sleeping before his tomb. */
import { CRYPT } from '../layout';
import { spawnEnemy, type Enemy, type SpawnOpts } from '../../actors/enemies';

// ======================================================================
// Enemies
// ======================================================================
/** Sir Aldric, the Unquiet (set by spawnAll). */
export let aldric: Enemy;

export function spawnAll() {
  const at = (kind: Parameters<typeof spawnEnemy>[0], x: number, z: number, opts: SpawnOpts = {}) =>
    spawnEnemy(kind, x, z, { y: CRYPT.floor, elite: false, ...opts });
  // the niches: two of the dead keep watch
  at('skeleton', -0.8, -419.5);
  at('skeleton', 1.0, -422.8);
  // the ossuary: they claw up through the bones as you cross; a shield-bearer and an archer hold the far side
  at('ghoul', -2.6, -432.5, { buried: true });
  at('ghoul', 3.2, -436.5, { buried: true });
  at('ghoul', -1.4, -440.2, { buried: true });
  at('shieldSkel', 0.5, -442.8);
  at('archer', 8.2, -442.6);
  // the antechamber
  at('skeleton', -2.2, -472.5);
  at('mage', 3.2, -476.2);
  at('wraith', 0, -469.5);
  // Sir Aldric, the Unquiet: dormant before his broken tomb until you come close
  const e = at('shieldSkel', 0, -484.8, { elite: true, dormant: true });
  // a shield knight's moveset: keep the fight tight (800 hp) and unstaggerable like the other bosses
  e.def = { ...e.def, respawn: 0, poise: 1, boss: ['Sir Aldric', 'The Unquiet'] };
  e.grow(1.45);
  e.maxHp = e.hp = Math.round(e.maxHp * 4);
  e.dmgMult = 1.6;
  e.yaw = 0;
  aldric = e;
}
