/** The barrow's dead: who stands where, and Sir Aldric, the boss sleeping before his tomb. */
import { CRYPT } from '../layout';
import { spawnEnemy, type Enemy, type SpawnOpts } from '../../actors/enemies';

// ======================================================================
// Enemies
// ======================================================================
/** Sir Aldric, the Unquiet (set by spawnAll). */
export let aldric: Enemy;

export function spawnCryptEnemies() {
  const spawnAt = (kind: Parameters<typeof spawnEnemy>[0], x: number, z: number, opts: SpawnOpts = {}) =>
    spawnEnemy(kind, x, z, { y: CRYPT.floor, elite: false, ...opts });
  // the niches: two of the dead keep watch
  spawnAt('skeleton', -0.8, -419.5);
  spawnAt('skeleton', 1.0, -422.8);
  // the ossuary: they claw up through the bones as you cross; a shield-bearer and an archer hold the far side
  spawnAt('ghoul', -2.6, -432.5, { buried: true });
  spawnAt('ghoul', 3.2, -436.5, { buried: true });
  spawnAt('ghoul', -1.4, -440.2, { buried: true });
  spawnAt('shieldSkel', 0.5, -442.8);
  spawnAt('archer', 8.2, -442.6);
  // the antechamber
  spawnAt('skeleton', -2.2, -472.5);
  spawnAt('mage', 3.2, -476.2);
  spawnAt('wraith', 0, -469.5);
  // Sir Aldric, the Unquiet: dormant before his broken tomb until you come close
  const boss = spawnAt('shieldSkel', 0, -484.8, { elite: true, dormant: true });
  // a shield knight's moveset: keep the fight tight (800 hp) and unstaggerable like the other bosses
  boss.def = { ...boss.def, respawn: 0, poise: 1, boss: ['Sir Aldric', 'The Unquiet'] };
  boss.grow(1.45);
  boss.maxHp = boss.hp = Math.round(boss.maxHp * 4);
  boss.dmgMult = 1.6;
  boss.yaw = 0;
  aldric = boss;
}
