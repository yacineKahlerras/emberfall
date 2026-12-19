// What each enemy kill means for the story: quest counters, boss banners and boss rewards.
import { sfx } from '../../core/audio';
import { type Kind } from '../../actors/enemies';
import { rewards } from '../interact';
import { ui } from '../ui';
import { quest, advanceQuest, WOLVES_NEEDED, SLIMES_NEEDED, SKELETONS_NEEDED } from './quest';

export function onEnemyKilled(kind: Kind) {
  if (kind === 'slime' && quest.stage === 1) {
    quest.slimes++;
    if (quest.slimes >= SLIMES_NEEDED) advanceQuest(2, 'Slimes cleared! Return to Elder Maren');
  }
  if ((kind === 'skeleton' || kind === 'shieldSkel' || kind === 'archer' || kind === 'mage') && quest.stage === 5) {
    quest.skeletons++;
    if (quest.skeletons >= SKELETONS_NEEDED) advanceQuest(6, 'The gate is clear. Report to Captain Brann');
  }
  if (kind === 'golem') {
    quest.warden = true;
    ui.banner('Stone Warden Defeated', 'The keep falls silent');
    if (quest.stage >= 6) advanceQuest(8);
  }
  if (kind === 'wolf' && quest.wolves >= 0 && quest.wolves < WOLVES_NEEDED) {
    quest.wolves++;
    if (quest.wolves >= WOLVES_NEEDED) ui.toast('Wolf hunt done: return to Garrick');
  }
  if (kind === 'chief') {
    quest.chief = true;
    ui.banner('Varg Redcap Falls', 'The south road is safe again');
    if (quest.stage === 10) advanceQuest(11);
  }
  if (kind === 'lich') {
    quest.lich = true;
    ui.banner('The Hollow King is Destroyed', 'The dead of Gloamfen rest at last');
    if (quest.stage === 13) advanceQuest(14);
  }
  if (kind === 'treant') {
    quest.mossroot = true;
    ui.banner('Old Mossroot Falls', 'Reward: Heartwood (+30 max health)');
    rewards.vitality(30)();
    sfx.upgrade();
  }
  if (kind === 'brood') {
    quest.brood = true;
    ui.banner('The Broodmother is Slain', 'Reward: Venom Edge (+20% damage)');
    rewards.might(1.2)();
    sfx.upgrade();
  }
}
