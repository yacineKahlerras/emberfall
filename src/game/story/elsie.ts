// Side quest "the miller's daughter": Wilma asks you to find Elsie in Bramblewood, where
// spiders have her cornered. Holds both women's dialog, the spiders, and Elsie's run home.
import * as THREE from 'three';
import { sfx, music } from '../../core/audio';
import { pick } from '../../core/math';
import { type Talk } from '../../actors/npcs';
import { spawnEnemy, type Enemy } from '../../actors/enemies';
import { game } from '../state';
import { ui } from '../ui';
import { FOREST_S, HAMLET } from '../../world/layout';
import { addGold, addPotion } from '../progress';
import { saveGame } from '../save';
import { quest } from './quest';

// ---------- Side quest: the miller's daughter ----------
export const ELSIE_POSITION = { x: FOREST_S.x - 6, z: FOREST_S.z + 7 };
let elsieSpiders: Enemy[] = [];
/** seconds since Elsie set off home after the rescue; -1 when she isn't running */
let elsieRunTime = -1;
function spawnElsieSpiders() {
  elsieSpiders = [0, 1, 2].map((i) => {
    const angle = i * 2.1 + 0.4;
    const spider = spawnEnemy(
      'spider',
      ELSIE_POSITION.x + Math.sin(angle) * 6,
      ELSIE_POSITION.z + Math.cos(angle) * 6,
      { elite: false },
    );
    spider.summoned = true;
    return spider;
  });
}
export const wilmaTalk = (): Talk => {
  if (quest.elsie === 0)
    return {
      lines: [
        'Knight! Please, have you seen my Elsie? Ten years old, red hair, never listens.',
        'She went berry-picking in Bramblewood at first light. The woods west of here. She should have been home by noon.',
        'There are spiders in that wood now. Big ones. Please... bring her home.',
      ],
      onEnd: () => {
        quest.elsie = 1;
        spawnElsieSpiders();
        ui.toast('New task: find Elsie in Bramblewood');
        sfx.chime();
      },
    };
  if (quest.elsie === 1) return { lines: ['Bramblewood is west of the village, past the road. Please hurry.'] };
  if (quest.elsie === 2)
    return {
      lines: [
        'Elsie! Oh, you wretched, wonderful girl. Come here.',
        "Knight, I haven't much, but take this. The flour money, and my mother's healing draughts.",
      ],
      onEnd: () => {
        quest.elsie = 3;
        addGold(90);
        addPotion();
        addPotion();
        music.stinger('quest');
        ui.banner('Elsie is home', '+90 gold · 2 potions');
        saveGame();
      },
    };
  return {
    lines: [
      pick([
        "Elsie's confined to the yard until midsummer. She's already planning her escape.",
        'The windmill creaks all night. You get used to it. Mostly.',
      ]),
    ],
  };
};
export const elsieTalk = (): Talk => {
  if (quest.elsie === 0)
    return { lines: ["Shh! Mum thinks I'm at the well. These are the best blackberries in the whole valley."] };
  if (quest.elsie === 1) {
    if (elsieSpiders.some((spider) => spider.alive)) return { lines: ['Help! They keep coming closer!'] };
    return {
      lines: [
        'You killed them! All of them! I was being very brave, I was only crying a little.',
        "Mum sent you? Oh no. Oh no no no. I'll run straight home, I promise!",
      ],
      onEnd: () => {
        quest.elsie = 2;
        elsieRunTime = 0;
        saveGame();
      },
    };
  }
  return {
    lines: [
      pick([
        "I'm going to be a knight too. Mum says over her dead body.",
        "Did you see the spiders' legs? Hairy! Never going back. Probably.",
      ]),
    ],
  };
};
/** Side-quest upkeep: Elsie runs home once rescued. */
export function updateElsie(dt: number) {
  const elsie = game.npcs.find((n) => n.name === 'Elsie');
  const wilma = game.npcs.find((n) => n.name === 'Wilma');
  if (wilma) wilma.markerKind = quest.elsie === 0 ? 'new' : quest.elsie === 2 ? 'turnin' : 'none';
  if (!elsie) return;
  if (quest.elsie === 1 && !elsieSpiders.some((spider) => spider.alive)) elsie.markerKind = 'turnin';
  if (elsieRunTime >= 0) {
    elsieRunTime += dt;
    const isFarFromPlayer = elsie.position.distanceTo(game.player.position) > 30;
    if (elsieRunTime > 12 || (elsieRunTime > 3 && isFarFromPlayer)) {
      elsieRunTime = -1;
      elsie.relocate(
        HAMLET.x - 4,
        HAMLET.z + 6,
        [
          new THREE.Vector3(HAMLET.x - 4, 0, HAMLET.z + 6),
          new THREE.Vector3(HAMLET.x + 3, 0, HAMLET.z + 9),
          new THREE.Vector3(HAMLET.x - 1, 0, HAMLET.z + 1),
        ],
        1.3,
      );
    }
  }
}
/** After loading: put Elsie where the story left her. */
export function restoreSideQuests() {
  const elsie = game.npcs.find((n) => n.name === 'Elsie');
  if (quest.elsie === 1) spawnElsieSpiders();
  if (quest.elsie >= 2 && elsie)
    elsie.relocate(
      HAMLET.x - 4,
      HAMLET.z + 6,
      [new THREE.Vector3(HAMLET.x - 4, 0, HAMLET.z + 6), new THREE.Vector3(HAMLET.x + 3, 0, HAMLET.z + 9)],
      1.3,
    );
}
