// Which attacks each kind of enemy can choose from.
import type { EnemyAttack, Kind } from '../types';
import { BANDIT_ATTACKS, CHIEF_ATTACKS } from './bandits';
import { SLIME_ATTACK, SPIDERLING_ATTACKS, SPIDER_ATTACKS, WOLF_ATTACKS } from './beasts';
import { BROOD_ATTACKS } from './brood';
import { GHOUL_ATTACKS, LICH_ATTACKS, WRAITH_ATTACKS } from './gloamfen';
import { GOLEM_ATTACKS } from './golem';
import { ARCHER_ATTACKS, MAGE_ATTACKS, SHIELD_SKELETON_ATTACKS, SKELETON_ATTACKS } from './skeletons';
import { TREANT_ATTACKS } from './treant';
import * as THREE from 'three';

// ---------- Attack tables ----------

export const ATTACKS_BY_KIND: Record<Kind, EnemyAttack[]> = {
  slime: [SLIME_ATTACK],
  skeleton: SKELETON_ATTACKS,
  shieldSkel: SHIELD_SKELETON_ATTACKS,
  archer: ARCHER_ATTACKS,
  mage: MAGE_ATTACKS,
  wolf: WOLF_ATTACKS,
  spider: SPIDER_ATTACKS,
  spiderling: SPIDERLING_ATTACKS,
  golem: GOLEM_ATTACKS,
  treant: TREANT_ATTACKS,
  brood: BROOD_ATTACKS,
  bandit: BANDIT_ATTACKS,
  banditArcher: ARCHER_ATTACKS,
  chief: CHIEF_ATTACKS,
  ghoul: GHOUL_ATTACKS,
  wraith: WRAITH_ATTACKS,
  lich: LICH_ATTACKS,
};
