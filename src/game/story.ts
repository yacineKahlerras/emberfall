import * as THREE from 'three';
import { input, keyGlyph } from '../core/input';
import { sfx, music, voice } from '../core/audio';
import { pick } from '../core/math';
import { Npc, type Talk } from '../actors/npcs';
import { setBossIntroHandler, setKillHandler, spawnEnemy, type Enemy, type Kind } from '../actors/enemies';
import { interactables, setReadHandler, rewards, type Interactable } from './interact';
import { fx, damageNumber } from './fx';
import { game } from './state';
import { ui } from './ui';
import { CAMP, CASTLE, CITY, FOREST_W, FOREST_S, LAKE, POI, HAMLET, GRAVEYARD, BANDITS, CHAPEL } from '../world/layout';
import { addGold, addPotion, upgradeFlask } from './progress';
import { dropOrb } from './combat';
const dropOrbAt = (p: THREE.Vector3) => dropOrb(p.clone().add(new THREE.Vector3(0, 0, 1.5)), 'potion');
import { saveGame } from './save';
import { huntLine } from './hunts';
import { frontierSpots as FS } from '../world/frontier';
import { WAYSIDE } from '../world/wayside';
import { interiors } from '../world/interiors';
import { questTarget, openShop, navOrigin } from './menus';
import { isMounted } from '../actors/horse';
import { buildBrazier, nearestDoor, routine, type Role } from './schedule';

// ---------- Quest line ----------
// 0 talk to elder → 1 slimes → 2 return elder → 3 visit smith → 4 find Brann
// → 5 skeletons → 6 return Brann → 7 defeat the Warden → 8 return elder → 9 done
export const quest = {
  stage: 0,
  slimes: 0,
  skeletons: 0,
  warden: false,
  wolves: -1,
  mossroot: false,
  brood: false,
  chief: false,
  lich: false,
  cobbFree: false,
  hunt: 0,
  huntActive: false,
  elsie: 0,
  shards: 0,
  barrow: false,
  trials: 0,
  secrets: 0,
};
// 9 go south to Millbrook → 10 defeat Varg Redcap → 11 return to the reeve → 12 find Brother Osric
// → 13 destroy the Hollow King → 14 return to Osric → 15 free roam
const WOLVES_NEEDED = 5;
const SLIMES_NEEDED = 6,
  SKELETONS_NEEDED = 5;

const C = CITY;
const ELDER = new THREE.Vector3(C.x + 2, 0, C.z - 6);
const SMITH = new THREE.Vector3(C.x + 15.5, 0, C.z - 2);
const HEALER = new THREE.Vector3(C.x - 15, 0, C.z - 1);
const BRANN = new THREE.Vector3(CAMP.x - 1, 0, CAMP.z + 1);
const REEVE = new THREE.Vector3(HAMLET.x + 4.5, 0, HAMLET.z - 3);
const OSRIC = new THREE.Vector3(GRAVEYARD.x - 27, 0, GRAVEYARD.z - 5);

function objective(): { title: string; text: string; at: THREE.Vector3 | null } {
  switch (quest.stage) {
    case 0:
      return { title: 'A Quiet Town', text: 'Speak with Elder Maren by the fountain.', at: ELDER };
    case 1:
      return {
        title: 'Slime Trouble',
        text: `Slay slimes in the Whispering Woods to the west (${quest.slimes}/${SLIMES_NEEDED})`,
        at: new THREE.Vector3(FOREST_W.x + 30, 0, FOREST_W.z + 10),
      };
    case 2:
      return { title: 'Slime Trouble', text: 'Return to Elder Maren.', at: ELDER };
    case 3:
      return { title: 'A Better Blade', text: 'Visit Torv the blacksmith on the east side of the plaza.', at: SMITH };
    case 4:
      return { title: 'The North Road', text: "Find Captain Brann's camp on the road north of town.", at: BRANN };
    case 5:
      return {
        title: 'Bones at the Gate',
        text: `Destroy skeletons at Ravenhold Keep (${quest.skeletons}/${SKELETONS_NEEDED})`,
        at: new THREE.Vector3(CASTLE.x, 0, CASTLE.z + CASTLE.half + 8),
      };
    case 6:
      return { title: 'Bones at the Gate', text: 'Report back to Captain Brann.', at: BRANN };
    case 7:
      return {
        title: 'The Stone Warden',
        text: 'Defeat the Stone Warden in the castle courtyard. Get close to wake it.',
        at: new THREE.Vector3(CASTLE.x, 0, CASTLE.z + 6),
      };
    case 8:
      return { title: 'Hero of Emberfall', text: 'Return to Elder Maren.', at: ELDER };
    case 9:
      return { title: 'Word from the South', text: 'Take the south road to Millbrook and find Reeve Holt.', at: REEVE };
    case 10:
      return {
        title: 'Redcap Hollow',
        text: 'Defeat Varg Redcap in the bandit stockade, west of Millbrook.',
        at: new THREE.Vector3(BANDITS.x, 0, BANDITS.z),
      };
    case 11:
      return { title: 'Redcap Hollow', text: 'Return to Reeve Holt in Millbrook.', at: REEVE };
    case 12:
      return {
        title: 'The Restless Dead',
        text: 'Find Brother Osric at the Fenwatch shrine, east of Millbrook.',
        at: OSRIC,
      };
    case 13:
      return {
        title: 'The Drowned Chapel',
        text: 'Destroy the Hollow King in the drowned chapel at the heart of Gloamfen.',
        at: new THREE.Vector3(CHAPEL.x, 0, CHAPEL.z),
      };
    case 14:
      return { title: 'The Drowned Chapel', text: 'Return to Brother Osric.', at: OSRIC };
    default:
      return { title: 'Free Roam', text: 'Emberfall is safe. Explore, fight, enjoy the sunset.', at: null };
  }
}

function advance(stage: number, toast?: string) {
  quest.stage = stage;
  setTimeout(saveGame, 100);
  sfx.chime();
  ui.questFlash();
  if (toast) ui.toast(toast);
}

function onKill(kind: Kind) {
  if (kind === 'slime' && quest.stage === 1) {
    quest.slimes++;
    if (quest.slimes >= SLIMES_NEEDED) advance(2, 'Slimes cleared! Return to Elder Maren');
  }
  if ((kind === 'skeleton' || kind === 'shieldSkel' || kind === 'archer' || kind === 'mage') && quest.stage === 5) {
    quest.skeletons++;
    if (quest.skeletons >= SKELETONS_NEEDED) advance(6, 'The gate is clear. Report to Captain Brann');
  }
  if (kind === 'golem') {
    quest.warden = true;
    ui.banner('Stone Warden Defeated', 'The keep falls silent');
    if (quest.stage >= 6) advance(8);
  }
  if (kind === 'wolf' && quest.wolves >= 0 && quest.wolves < WOLVES_NEEDED) {
    quest.wolves++;
    if (quest.wolves >= WOLVES_NEEDED) ui.toast('Wolf hunt done: return to Garrick');
  }
  if (kind === 'chief') {
    quest.chief = true;
    ui.banner('Varg Redcap Falls', 'The south road is safe again');
    if (quest.stage === 10) advance(11);
  }
  if (kind === 'lich') {
    quest.lich = true;
    ui.banner('The Hollow King is Destroyed', 'The dead of Gloamfen rest at last');
    if (quest.stage === 13) advance(14);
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

// ---------- People ----------
const elderTalk = (): Talk => {
  switch (quest.stage) {
    case 0:
      return {
        lines: [
          "Ah, a knight! Thank the stars. I'm Maren, elder of Emberfall.",
          'Slimes have crept out of the Whispering Woods, west of town. They spoil the wells and frighten the children.',
          'Thin their numbers. Six should send the rest back into the dark.',
        ],
        onEnd: () => advance(1, 'New quest: Slime Trouble'),
      };
    case 1:
      return { lines: [`The woods lie west, past the fields. ${SLIMES_NEEDED - quest.slimes} more should do it.`] };
    case 2:
      return {
        lines: [
          'You did it! The air already smells sweeter.',
          'But I fear the slimes were only a symptom. Something stirs at Ravenhold Keep, to the north.',
          'Before you go, see Torv at the forge. That sword of yours deserves better.',
        ],
        onEnd: () => advance(3, 'New quest: A Better Blade'),
      };
    case 8:
      return {
        lines: [
          'The Warden... destroyed? Then the keep is ours again.',
          'Emberfall owes you everything, knight. But I fear the dark has only moved south.',
          'A rider came from Millbrook this morning. Bandits on the roads, and worse in the fens. Reeve Holt asks for help.',
        ],
        onEnd: () => {
          advance(9);
          ui.victory(true);
          document.exitPointerLock?.();
        },
      };
    case 9:
      return { lines: ['Millbrook lies south, down the road past the farms. Reeve Holt will be waiting.'] };
    case 15:
      return {
        lines: ['Hero of Emberfall, and of Millbrook, and of the fens! The children have run out of stories to tell.'],
      };
    default:
      return { lines: ['Be careful out there. Talk to Captain Brann on the north road if you need direction.'] };
  }
};

const smithTalk = (): Talk => {
  if (quest.stage === 3)
    return {
      lines: [
        'Maren sent you? Hand me that sword.',
        '*CLANG* *CLANG* *hiss*',
        'There. Forged in dragonfire coal. I call her the Emberblade. Hits half again as hard and glows like a sunset.',
        'Now go find Captain Brann at his camp up the north road.',
      ],
      onEnd: () => {
        game.player.upgradeSword();
        ui.swordName(game.player.swordName, true);
        sfx.upgrade();
        fx.burst(
          game.player.position.clone().add(new THREE.Vector3(0, 1.2, 0)),
          new THREE.Color(5, 2, 0.5),
          60,
          6,
          0.12,
        );
        damageNumber(game.player.position.clone().add(new THREE.Vector3(0, 2.4, 0)), 'Emberblade acquired!', 'crit');
        advance(4, 'Sword upgraded: Emberblade');
      },
    };
  if (quest.stage > 3) return { lines: ["How's the Emberblade treating you? Keep it out of the rain."] };
  return { lines: ["Name's Torv. If it's steel, I can fix it. If it's not, I can still hit it."] };
};

const brannTalk = (): Talk => {
  switch (quest.stage) {
    case 4:
      return {
        lines: [
          'Captain Brann, Emberfall Watch. You must be the knight Maren mentioned.',
          'Skeletons guard the gate of Ravenhold Keep now. Dead soldiers from the old war, raised by something inside.',
          'Break five of them. Watch for their wind-up: when their eyes flare red, roll away.',
        ],
        onEnd: () => advance(5, 'New quest: Bones at the Gate'),
      };
    case 5:
      return { lines: [`${SKELETONS_NEEDED - quest.skeletons} more. The keep is straight up this road.`] };
    case 6:
      return quest.warden
        ? {
            lines: [
              'You... already felled the Warden? Alone? By the old gods.',
              'Go tell Maren. Emberfall will want to hear this from you.',
            ],
            onEnd: () => advance(8, 'Return to Elder Maren'),
          }
        : {
            lines: [
              'Well fought. But the bones keep rising, so the source must be inside.',
              'The Stone Warden. An old guardian golem in the courtyard. Something has woken it.',
              'It hits like a landslide. Dodge the slam, punish the recovery. Good luck, knight.',
            ],
            onEnd: () => advance(7, 'New quest: The Stone Warden'),
          };
    case 7:
      return { lines: ['The Warden waits in the courtyard. Roll when its fists go up.'] };
    default:
      return quest.stage > 7
        ? { lines: ['Ha! I heard the crash from here. Remind me never to cross you.'] }
        : { lines: ['Road north is dangerous, traveler. Best talk to the elder first.'] };
  }
};

const healerTalk = (): Talk => ({
  lines:
    game.player.hp < game.player.maxHp
      ? ["You're hurt. Hold still... let the light mend you."]
      : ['Lyra, healer. Come back whenever the road bites.'],
  onEnd: () => {
    if (game.player.hp < game.player.maxHp) {
      game.player.heal(999);
      fx.heal(game.player.position);
      sfx.heal();
    }
  },
});

export function buildPeople() {
  const W = (x: number, z: number) => new THREE.Vector3(x, 0, z);
  const npcs = [
    new Npc(
      'Elder Maren',
      {
        skin: 0xd9a989,
        shirt: 0x6b3f7a,
        pants: 0x4a2f55,
        boots: 0x2a1f18,
        hair: 0xe8e8e8,
        hood: 0x5a3466,
        dress: 0x6b3f7a,
        dressLength: 0.85,
        belt: 0xd4af37,
      },
      ELDER.x,
      ELDER.z,
      Math.PI,
      elderTalk,
    ),
    new Npc(
      'Torv the Smith',
      {
        skin: 0xc58c6a,
        shirt: 0x8a5a3a,
        pants: 0x3b3027,
        boots: 0x2a1f18,
        hair: 0x2a1a10,
        hairStyle: 'bald',
        beard: 0x6a3a1a,
        apron: 0x3a2a1e,
        forearm: 0xc58c6a,
      },
      SMITH.x,
      SMITH.z,
      -Math.PI / 2,
      smithTalk,
    ),
    new Npc(
      'Lyra the Healer',
      {
        skin: 0xf0c8a8,
        shirt: 0xe9e2f5,
        pants: 0xb8a8d8,
        boots: 0x6a5a8a,
        hair: 0xd8a040,
        hairStyle: 'long',
        dress: 0xb8a8d8,
        dressLength: 0.8,
        blush: true,
        eyeColor: 0x2a6a4a,
      },
      HEALER.x,
      HEALER.z,
      Math.PI / 2,
      healerTalk,
    ),
    new Npc(
      'Captain Brann',
      {
        skin: 0xb07a5a,
        shirt: 0x8e1f2b,
        pants: 0x3b3027,
        boots: 0x2a1f18,
        armor: 0x7d858f,
        helmet: 0x7d858f,
        cape: 0x8e1f2b,
        sword: 'iron',
      },
      BRANN.x,
      BRANN.z,
      Math.PI,
      brannTalk,
    ),
    new Npc(
      'Greta',
      {
        skin: 0xe8b896,
        shirt: 0xf3ead8,
        pants: 0x5a3d2b,
        boots: 0x2a1f18,
        hair: 0x8a4a20,
        hairStyle: 'bun',
        dress: 0xc0392b,
        dressLength: 0.75,
        apron: 0xf3ead8,
        blush: true,
      },
      C.x - 9,
      C.z + 10,
      Math.PI + 0.6,
      () => ({ lines: ['Fresh apples! Well... fresh-ish. The slimes got to the good ones.'] }),
    ),
    new Npc(
      'Odo the Peddler',
      {
        skin: 0xd9a989,
        shirt: 0x2e5a8a,
        pants: 0x4a3a2a,
        boots: 0x2a1f18,
        hair: 0x5a3a1a,
        hat: 'cap',
        hatColor: 0x8a2a2a,
        beard: 0x5a3a1a,
        belt: 0xd4af37,
        apron: 0x6a4a2a,
      },
      C.x + 9,
      C.z + 10,
      Math.PI - 0.6,
      () => ({
        lines: [
          pick([
            'Potions, whetstones, padded coats! Coin first, questions later.',
            'Back again? Bandits on the south road are hurting trade. Buy something, cheer me up.',
            'Everything a hero needs, at prices a hero can... mostly afford.',
          ]),
        ],
        onEnd: () => openShop('Odo the Peddler'),
      }),
    ),
    new Npc(
      'Pip',
      {
        skin: 0xf0c8a8,
        shirt: 0x27ae60,
        pants: 0x3b5998,
        boots: 0x5a3d2b,
        hair: 0xc07030,
        hairStyle: 'spiky',
        blush: true,
      },
      C.x + 6,
      C.z,
      0,
      () => ({ lines: ['Whoa, a real knight! Can I hold the sword? Just for a second? Pleeease?'] }),
      [W(C.x + 6, C.z), W(C.x, C.z + 7), W(C.x - 6, C.z), W(C.x, C.z - 7)],
      4.2,
      0.72,
    ),
    new Npc(
      'Guard Hollis',
      {
        skin: 0xd9a989,
        shirt: 0x2c4a8a,
        pants: 0x3b3027,
        boots: 0x2a1f18,
        armor: 0x8a929c,
        helmet: 0x8a929c,
        sword: 'iron',
      },
      C.x + 3,
      C.z - 36,
      Math.PI,
      () => ({ lines: ['North road leads to the keep. Nothing good comes down it lately.'] }),
    ),
    new Npc(
      'Farmer Bram',
      {
        skin: 0xc58c6a,
        shirt: 0xd8b56a,
        pants: 0x5a4a3a,
        boots: 0x3a2a1e,
        hair: 0x6a4a2a,
        hat: 'straw',
        beard: 0x6a4a2a,
      },
      C.x - 4,
      C.z + 22,
      0,
      () => ({ lines: ["Lovely evening, isn't it? Sun's been setting for hours. Strange, that."] }),
      [W(C.x - 4, C.z + 22), W(C.x + 10, C.z + 20), W(C.x + 12, C.z + 12), W(C.x - 6, C.z + 14)],
    ),
    new Npc(
      'Old Wen',
      {
        skin: 0xd9a989,
        shirt: 0x4a6a7a,
        pants: 0x3b3027,
        boots: 0x2a1f18,
        hair: 0xcccccc,
        hairStyle: 'bald',
        beard: 0xcccccc,
        hat: 'cap',
        hatColor: 0x3a5a6a,
      },
      LAKE.x - LAKE.r - 3,
      LAKE.z,
      Math.PI / 2,
      () => ({ lines: ["Fish aren't biting. They never bite. I just like the view."] }),
    ),
  ];
  game.npcs.push(...npcs, ...villagers(), ...forestFolk(), ...indoorFolk(), ...southFolk(), nightWatch());
  // daily routines: quest givers, healers and smiths never leave their spot; merchants stay open late by lantern light
  const [, , , brann, greta, odo, pip, hollis, bram] = npcs;
  greta.routine = routine('home', { door: nearestDoor(greta.position.x, greta.position.z) });
  pip.routine = routine('home', { door: nearestDoor(C.x + 4, C.z + 14) });
  bram.routine = routine('tavern', { slot: 0 });
  for (const n of [brann, odo, hollis]) n.lanternAtNight = true;
  for (const n of game.npcs)
    if (n.name === 'Marta the Trader' || n.name === 'Pell the Tinker' || n.name === 'Reeve Holt')
      n.lanternAtNight = true;
  buildBrazier();

  setKillHandler(onKill);
  setBossIntroHandler((name, sub) => ui.banner(name, sub));
  setReadHandler((text, title) => openRead(text, title));
}

// ---------- Folk of the south ----------
// ---------- Side quest: the miller's daughter ----------
const ELSIE = { x: FOREST_S.x - 6, z: FOREST_S.z + 7 };
let elsieSpiders: Enemy[] = [];
let elsieRunT = -1;
function spawnElsieSpiders() {
  elsieSpiders = [0, 1, 2].map((i) => {
    const a = i * 2.1 + 0.4;
    const e = spawnEnemy('spider', ELSIE.x + Math.sin(a) * 6, ELSIE.z + Math.cos(a) * 6, { elite: false });
    e.summoned = true;
    return e;
  });
}
const wilma = (): Talk => {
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
const elsieTalk = (): Talk => {
  if (quest.elsie === 0)
    return { lines: ["Shh! Mum thinks I'm at the well. These are the best blackberries in the whole valley."] };
  if (quest.elsie === 1) {
    if (elsieSpiders.some((s) => s.alive)) return { lines: ['Help! They keep coming closer!'] };
    return {
      lines: [
        'You killed them! All of them! I was being very brave, I was only crying a little.',
        "Mum sent you? Oh no. Oh no no no. I'll run straight home, I promise!",
      ],
      onEnd: () => {
        quest.elsie = 2;
        elsieRunT = 0;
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
function updateElsie(dt: number) {
  const elsie = game.npcs.find((n) => n.name === 'Elsie');
  const wilmaN = game.npcs.find((n) => n.name === 'Wilma');
  if (wilmaN) wilmaN.markerKind = quest.elsie === 0 ? 'new' : quest.elsie === 2 ? 'turnin' : 'none';
  if (!elsie) return;
  if (quest.elsie === 1 && !elsieSpiders.some((s) => s.alive)) elsie.markerKind = 'turnin';
  if (elsieRunT >= 0) {
    elsieRunT += dt;
    const far = elsie.position.distanceTo(game.player.position) > 30;
    if (elsieRunT > 12 || (elsieRunT > 3 && far)) {
      elsieRunT = -1;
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

function southFolk() {
  const reeve = (): Talk => {
    if (quest.stage < 9)
      return {
        lines: [
          "Reeve Holt, at your service. Millbrook's a quiet place... or it was, before the Redcaps.",
          "Help Emberfall first, knight. When you're done there, come back. We could use a sword.",
        ],
      };
    if (quest.stage === 9)
      return {
        lines: [
          "You came! Maren's rider made it, then. Thank the mill-spirits.",
          'A gang calling themselves the Redcaps has built a stockade in the hollow to the west. They rob every cart on the road.',
          "Their chief, Varg, wears his victims' coin around his neck. End him, and the road is ours again.",
        ],
        onEnd: () => advance(quest.chief ? 11 : 10, 'New quest: Redcap Hollow'),
      };
    if (quest.stage === 10)
      return { lines: ['The stockade is west of here, along the road. Mind the archers on the platforms.'] };
    if (quest.stage === 11)
      return {
        lines: [
          'Varg is dead? Ha! The millers will be singing about this for a year.',
          "Take this purse. It's mostly his coin anyway, and a whetted edge from our smith.",
          'One more thing. Brother Osric keeps watch at the Fenwatch shrine, east of here. He says the dead in Hollow Rest are walking. Go to him.',
        ],
        onEnd: () => {
          addGold(150);
          rewards.might(1.1)();
          advance(12, 'New quest: The Restless Dead');
        },
      };
    return {
      lines: [
        pick([
          "Bread's rising, the mill's turning, and no one's been robbed all week. Your doing.",
          'If you need supplies, Marta at the stall has the best prices south of Emberfall.',
        ]),
      ],
    };
  };
  const osric = (): Talk => {
    if (quest.stage < 12)
      return {
        lines: ['The dead of Hollow Rest do not stay buried, traveler. Keep your sword close and your prayers closer.'],
      };
    if (quest.stage === 12)
      return {
        lines: [
          'Holt sent you? Good. Listen closely.',
          'The old chapel in the fen drowned a century ago. Its last lord made a bargain with something under the water.',
          'Now he calls himself the Hollow King, and he raises the dead of Hollow Rest to do his bidding.',
          'Cross the boardwalk into Gloamfen and destroy him. Pray at my shrine first; you will need every potion you can carry.',
        ],
        onEnd: () => advance(quest.lich ? 14 : 13, 'New quest: The Drowned Chapel'),
      };
    if (quest.stage === 13)
      return {
        lines: [
          'The chapel stands at the heart of the fen. Follow the boardwalk past the graves. His frost burns; keep moving.',
        ],
      };
    if (quest.stage === 14)
      return {
        lines: [
          "The fog is lifting... You've done it. The Hollow King is no more.",
          'Take this flask. It was blessed at the chapel before the waters rose. It holds more than any common bottle.',
        ],
        onEnd: () => {
          upgradeFlask();
          rewards.vitality(25)();
          advance(15, 'The valley is at peace');
        },
      };
    if (!quest.barrow)
      return {
        lines: [
          'The graves are quiet. For the first time in a hundred years, I can hear the frogs.',
          'All but one. Beneath the great mausoleum lies the barrow of Sir Aldric, who swore to guard the dead and never stopped.',
          'His knights still walk the halls below. Mind the floor stones in the long corridor; the builders did not want visitors.',
          'Pull the lever before his tomb to raise the gate. Some say a shard of ember-light glows among the bones.',
        ],
      };
    return { lines: ['The graves are quiet, and so is the barrow. Sir Aldric can rest at last. Thank you, knight.'] };
  };
  const W = (x: number, z: number) => new THREE.Vector3(x, 0, z);
  const H = HAMLET;
  const V = FS.villagers;
  const cobb = (): Talk =>
    quest.chief
      ? quest.cobbFree
        ? { lines: ["Free air! I'll be on the road to Millbrook. Watch for my cart, I owe you a ride."] }
        : {
            lines: [
              "Varg's dead? Then nobody's holding the key... Here, pull that peg. Yes!",
              "I hid these from them. Take them, you've earned every drop.",
            ],
            onEnd: () => {
              quest.cobbFree = true;
              for (let i = 0; i < 3; i++) dropOrbAt(FS.prisoner);
            },
          }
      : {
          lines: [
            'Psst! Knight! They grabbed me off the road with my whole cart.',
            "Varg keeps the key on his belt. Deal with him and I'll make it worth your while.",
          ],
        };
  return [
    new Npc(
      'Marta the Trader',
      {
        skin: 0xe8b896,
        shirt: 0x6a3a5a,
        pants: 0x4a3a2a,
        boots: 0x2a1f18,
        hair: 0x3a2a1a,
        hairStyle: 'bun',
        dress: 0x6a3a5a,
        dressLength: 0.8,
        apron: 0xe8dcc0,
        belt: 0xd4af37,
      },
      FS.merchant.x,
      FS.merchant.z,
      FS.merchantYaw,
      () => ({
        lines: [
          pick([
            'Potions, steel and stitching. Whatever keeps you breathing, I sell.',
            "Since the Redcaps took the road, nobody comes to buy. You're a sight for sore eyes.",
          ]),
        ],
        onEnd: () => openShop('Marta the Trader'),
      }),
    ),
    new Npc(
      'Old Fenn',
      {
        skin: 0xc8a080,
        shirt: 0x5a4a38,
        pants: 0x3b3027,
        boots: 0x2a1f18,
        hair: 0xd8d8d0,
        beard: 0xd8d8d0,
        hood: 0x4a3e30,
        cape: 0x4a3e30,
      },
      WAYSIDE.hermit.x + 1.6,
      WAYSIDE.hermit.z + 1.6,
      Math.PI + 0.8,
      () => {
        const n = [...Array(12).keys()].filter((i) => quest.shards & (1 << i)).length;
        const hints = [
          'Embers fell from the sky the night the old king died. Twelve of them. I counted.',
          'One glows at the top of the Old Watch, where the stair ends. Mind the archer.',
          'Another sits on the mountain above the castle cliffs. You can see it from the east road at dusk.',
          'The Hollow King keeps one by his altar. Of course he does.',
          'Look where the land is high, or where the dead are thick. Embers like both.',
        ];
        return {
          lines:
            n >= 12
              ? ["All twelve? Then the old king's fire lives in you now. Go gently, knight."]
              : [`You carry ${n} of the twelve. I can feel them humming.`, pick(hints)],
        };
      },
    ),
    new Npc(
      'Pell the Tinker',
      {
        skin: 0xe0ac8a,
        shirt: 0x8a5a2a,
        pants: 0x4a3a2a,
        boots: 0x2a1f18,
        hair: 0x8a4a20,
        hat: 'cap',
        hatColor: 0x3a5a3a,
        apron: 0x6a4a2a,
        belt: 0xd4af37,
      },
      WAYSIDE.waystation.x - 1.2,
      WAYSIDE.waystation.z + 2.4,
      0.4,
      () => ({
        lines: [
          pick([
            "Road's long and the heath is longer. Best stock up while you can.",
            "Pell's the name, pots and potions the game. Mostly potions.",
          ]),
        ],
        onEnd: () => openShop('Pell the Tinker'),
      }),
    ),
    new Npc(
      'Elsie',
      {
        skin: 0xf4d4bc,
        shirt: 0x6a8a3a,
        pants: 0x5a4a3a,
        boots: 0x3a2a1e,
        hair: 0xc8501a,
        hairStyle: 'ponytail',
        dress: 0x6a8a3a,
        dressLength: 0.6,
        blush: true,
      },
      ELSIE.x,
      ELSIE.z,
      0.5,
      elsieTalk,
      [],
      1.6,
      0.68,
    ),
    new Npc(
      'Cobb the Carter',
      {
        skin: 0xc58c6a,
        shirt: 0x8a6a3a,
        pants: 0x4a3a2a,
        boots: 0x2a1f18,
        hair: 0x6a4a2a,
        beard: 0x6a4a2a,
        hairStyle: 'short',
      },
      FS.prisoner.x,
      FS.prisoner.z,
      Math.PI,
      cobb,
    ),
    new Npc(
      'Hamlet Child',
      {
        skin: 0xf0c8a8,
        shirt: 0x3a7aa0,
        pants: 0x5a4a3a,
        boots: 0x3a2a1e,
        hair: 0xe8c070,
        hairStyle: 'spiky',
        blush: true,
      },
      V[0].x,
      V[0].z,
      0,
      () => ({
        lines: [
          pick([
            'Are you here to fight the Redcaps? Can I watch? From really far away?',
            "Brother Osric says the fen lights are souls. I think they're just big fireflies.",
          ]),
        ],
      }),
      V.slice(0, 5).map((v) => v.clone()),
      3.2,
      0.7,
    ),
    new Npc(
      'Reeve Holt',
      {
        skin: 0xc58c6a,
        shirt: 0x5a6a3a,
        pants: 0x4a3a2a,
        boots: 0x2a1f18,
        hair: 0x8a8a8a,
        beard: 0x8a8a8a,
        hat: 'cap',
        hatColor: 0x3a4a2a,
        belt: 0x6a4a2a,
      },
      REEVE.x,
      REEVE.z,
      Math.PI,
      reeve,
    ),
    new Npc(
      'Brother Osric',
      {
        skin: 0xe0ac8a,
        shirt: 0x4a3a2a,
        pants: 0x3a2a1e,
        boots: 0x2a1f18,
        hair: 0x6a6a6a,
        hairStyle: 'bald',
        hood: 0x3a2a1e,
        dress: 0x4a3a2a,
        dressLength: 0.95,
        belt: 0x8a6a3a,
      },
      OSRIC.x,
      OSRIC.z,
      -Math.PI / 2,
      osric,
    ),
    new Npc(
      'Wilma',
      {
        skin: 0xf0c8a8,
        shirt: 0xd8b56a,
        pants: 0x5a4a3a,
        boots: 0x3a2a1e,
        hair: 0xc07030,
        hairStyle: 'bun',
        dress: 0x8a3a2a,
        dressLength: 0.75,
        apron: 0xf3ead8,
        blush: true,
      },
      H.x - 6,
      H.z + 4,
      0,
      wilma,
      V.length > 6 ? [V[5], V[6], V[7], V[1]].map((v) => v.clone()) : [W(H.x - 6, H.z + 4), W(H.x + 2, H.z + 8)],
    ),
    new Npc(
      'Tobias',
      {
        skin: 0xc58c6a,
        shirt: 0x7a5a3a,
        pants: 0x4a4a3a,
        boots: 0x3a2a1e,
        hair: 0x2a1a10,
        hat: 'straw',
        beard: 0x2a1a10,
      },
      H.x + 9,
      H.z + 9,
      Math.PI,
      () => ({
        lines: [
          pick([
            "Wheat's good this year. If the bandits don't burn it.",
            'Lights in the fen at night. Blue ones. My nan said never follow them.',
          ]),
        ],
      }),
      [W(H.x + 9, H.z + 9), W(H.x + 14, H.z - 2), W(H.x + 4, H.z - 10)],
    ),
  ];
}

// ---------- Folk of the woods ----------
/** The people inside the tavern and the cottage. */
function indoorFolk() {
  const out: Npc[] = [];
  const tav = interiors.find((i) => i.name === 'The Ember & Anvil');
  const cot = interiors.find((i) => i.name === 'Cottage');
  const bossNews = () => {
    const dead = [
      quest.warden && 'the Stone Warden',
      quest.mossroot && 'Old Mossroot',
      quest.brood && 'the Broodmother',
    ].filter(Boolean) as string[];
    if (!dead.length)
      return 'Three horrors keep this valley up at night: the Stone Warden in Ravenhold, Old Mossroot in the Whispering Woods, and the Broodmother past the thorns.';
    if (dead.length === 3)
      return "All three horrors, felled by one knight. They'll be singing about you in this room for a hundred years.";
    return `Folk say you've brought down ${dead.join(' and ')}. Drinks are on the house, mostly.`;
  };
  if (tav) {
    const s = tav.spots;
    out.push(
      new Npc(
        'Hilda the Barkeep',
        {
          skin: 0xe8b896,
          shirt: 0x8a3a2a,
          pants: 0x3b3027,
          boots: 0x2a1f18,
          hair: 0xb04a20,
          hairStyle: 'bun',
          dress: 0x5a3a2a,
          dressLength: 0.8,
          apron: 0xf3ead8,
          blush: true,
        },
        s.barkeep[0],
        s.barkeep[1],
        s.barkeep[2],
        () => ({
          lines: ['Welcome to the Ember & Anvil! Warm fire, cold ale, and only a little bit of shouting.', bossNews()],
        }),
      ),
      new Npc(
        'Mira the Bard',
        {
          skin: 0xf0c8a8,
          shirt: 0x2f6a5a,
          pants: 0x3a2a4a,
          boots: 0x3a2a1e,
          hair: 0x2a1a10,
          hairStyle: 'long',
          hat: 'cap',
          hatColor: 0x7a2a4a,
          cape: 0x7a2a4a,
        },
        s.bard[0],
        s.bard[1],
        s.bard[2],
        () => ({
          lines: [
            "Shh, I'm composing. 'The Knight Who Hit Things Very Hard', verse nine.",
            'Hold your mouse to charge a strike. Let go at the right moment and the whole forest hears it. Good rhyme in that.',
          ],
        }),
      ),
      new Npc(
        'Old Tobin',
        {
          skin: 0xd9a989,
          shirt: 0x6a5a3a,
          pants: 0x3b3027,
          boots: 0x2a1f18,
          hair: 0xcccccc,
          hairStyle: 'bald',
          beard: 0xdddddd,
        },
        s.drunk[0],
        s.drunk[1],
        s.drunk[2],
        () => ({
          lines: [
            '*hic* You see that fountain out there? Fell in it twice. Tonight.',
            'Word of advice. Skeletons hate a raised shield. Tap it just as they swing and they wobble like me.',
          ],
        }),
      ),
      new Npc(
        'Bertram',
        {
          skin: 0xc58c6a,
          shirt: 0x3a5a8a,
          pants: 0x4a3a2a,
          boots: 0x2a1f18,
          hair: 0x4a2a1a,
          beard: 0x4a2a1a,
          hat: 'cap',
          hatColor: 0x3a3a3a,
        },
        s.patron[0],
        s.patron[1],
        s.patron[2],
        () => ({
          lines: [
            'The woodcutter, Edda, swears the old oak in the west woods walked. Walked! With legs!',
            "I'd stay out of the webs to the east. Bram's cousin went in for mushrooms and came out a hammock.",
          ],
        }),
      ),
    );
  }
  if (cot) {
    const s = cot.spots;
    out.push(
      new Npc(
        'Ada',
        {
          skin: 0xf0c8a8,
          shirt: 0xf3ead8,
          pants: 0x5a3d2b,
          boots: 0x2a1f18,
          hair: 0x8a5a2a,
          hairStyle: 'bun',
          dress: 0x4a6a8a,
          dressLength: 0.85,
          apron: 0xe8dcc0,
          blush: true,
        },
        s.mother[0],
        s.mother[1],
        s.mother[2],
        () => ({
          lines: [
            "Oh! A knight, in my kitchen. Mind the bread, it's still warm.",
            'My husband keeps a few things in that chest by the door. Take what helps you. Just bring the sun back up, would you?',
          ],
        }),
      ),
      new Npc(
        'Tam',
        {
          skin: 0xf0c8a8,
          shirt: 0xc0392b,
          pants: 0x3b5998,
          boots: 0x5a3d2b,
          hair: 0xd8a040,
          hairStyle: 'spiky',
          blush: true,
        },
        s.child[0],
        s.child[1],
        s.child[2],
        () => ({ lines: ["When I grow up I'm going to have a shield just like yours. And a dragon."] }),
        [],
        1.6,
        0.68,
      ),
    );
  }
  for (const n of out) n.position.y += 0.12; // stand on the plank floor
  return out;
}

function forestFolk() {
  const P = POI;
  const garrick = (): Talk => {
    if (quest.wolves < 0)
      return {
        lines: [
          "Easy, knight. Garrick, hunter. I track what lives in Thornwood, and lately it's tracking me.",
          'Wolves. Bigger than they should be, eyes like coals. And past the thorns, the Broodmother spins her nest.',
          `Thin the pack for me: ${WOLVES_NEEDED} wolves. I'll make it worth your while.`,
        ],
        onEnd: () => {
          quest.wolves = 0;
          ui.toast('Side quest: Wolf Hunt');
          sfx.chime();
        },
      };
    if (quest.wolves < WOLVES_NEEDED)
      return {
        lines: [
          `${WOLVES_NEEDED - quest.wolves} more. They den in the Whispering Woods and roam Thornwood. Listen for the howls.`,
        ],
      };
    if (quest.wolves === WOLVES_NEEDED)
      return {
        lines: ["Ha! That's the pack broken. Take this: my grandfather's amulet. Wolf-heart, they called it."],
        onEnd: () => {
          quest.wolves = 99;
          rewards.vitality(20)();
          music.stinger('quest');
        },
      };
    return {
      lines: quest.brood
        ? ['The Broodmother, dead? I can sleep in a tree again.']
        : ["Stay off the webs. If they catch you, you'll move like you're wading through honey."],
    };
  };
  return [
    new Npc(
      'Edda the Woodcutter',
      {
        skin: 0xc58c6a,
        shirt: 0x7a3a2a,
        pants: 0x4a3a2a,
        boots: 0x3a2a1e,
        hair: 0xc07030,
        hairStyle: 'ponytail',
        apron: 0x5a4a3a,
        forearm: 0xc58c6a,
      },
      P.woodcutter.x + 2,
      P.woodcutter.z,
      -Math.PI / 2,
      () => ({
        lines: quest.mossroot
          ? ['The old oak is quiet now. The birds came back the same morning.']
          : [
              'Careful in there. Deep in the woods stands Old Mossroot, the oldest tree there is.',
              'Lately it walks. Roots tear up the ground where it steps. Chopped wood for thirty years and never once saw a tree swing back.',
            ],
      }),
    ),
    new Npc(
      'Wynn the Herbalist',
      {
        skin: 0xf0c8a8,
        shirt: 0x3f7a4a,
        pants: 0x4a5a3a,
        boots: 0x3a2a1e,
        hair: 0xe8e8e8,
        hairStyle: 'long',
        hood: 0x2f5a3a,
        dress: 0x3f7a4a,
        dressLength: 0.85,
        blush: true,
      },
      P.herbalist.x,
      P.herbalist.z + 2,
      Math.PI,
      () => ({
        lines: [
          'Moonleaf glows under the pines. Pick it and press it to a wound. Faster than any potion of mine.',
          'Glowcaps work too, if you can stand the taste.',
        ],
      }),
    ),
    new Npc(
      'Garrick the Hunter',
      {
        skin: 0x9a6a4a,
        shirt: 0x5a4a2a,
        pants: 0x3b3027,
        boots: 0x2a1f18,
        hair: 0x2a1a10,
        beard: 0x2a1a10,
        hood: 0x4a5a3a,
        cape: 0x4a5a3a,
        sword: 'iron',
      },
      P.hunter.x + 1,
      P.hunter.z,
      Math.PI / 2,
      garrick,
    ),
    new Npc(
      'Sister Aveline',
      {
        skin: 0xe0ac8a,
        shirt: 0xe9e2f5,
        pants: 0xb8a8d8,
        boots: 0x6a5a8a,
        hair: 0x2a1a10,
        hairStyle: 'bun',
        dress: 0xd8d0e8,
        dressLength: 0.9,
        belt: 0xd4af37,
      },
      P.glade.x + 3,
      P.glade.z - 1,
      -Math.PI / 2,
      () => ({
        lines: [
          'The old shrines still answer prayers. Kneel, and your blade will burn brighter for a while.',
          'There is another in Thornwood, if you can reach it.',
        ],
      }),
    ),
  ];
}

// ---------- Reading signposts ----------
const reading = { text: null as string | null, title: 'Signpost' };
function openRead(text: string, title = 'Signpost') {
  reading.text = text;
  reading.title = title;
  game.mode = 'dialog';
  ui.prompt(null);
}

// ---------- Townsfolk ----------
const SKINS = [0xf0c8a8, 0xe0ac8a, 0xc58c6a, 0x9a6a4a, 0x6e4a32, 0xf4d4bc];
const HAIRS = [0x2a1a10, 0x6a4a2a, 0xc07030, 0xe8c070, 0x1a1a1a, 0x8a4a20, 0xcccccc];
const CLOTH = [0x2e6a8a, 0x8a3a2a, 0x3f7a4a, 0xc08a2a, 0x6a4a8a, 0xb85a4a, 0x4a5a6a, 0xd8b56a, 0x7a2a4a];
const LINES = [
  "Have you tried the apple tarts at Greta's? Worth every copper.",
  'They say the old keep was haunted long before the war.',
  'My cousin saw a deer with golden antlers in the woods. He also drinks.',
  "Lovely bunting, isn't it? Festival is next week, if the slimes allow.",
  'Mind the chickens. They think they own the plaza.',
  "The windmill hasn't stopped turning in forty years.",
  'A knight! Mother will never believe this.',
  'If you see Pip, tell him supper is ready.',
  "Torv's hammer wakes me every morning. Every. Single. Morning.",
  'Captain Brann used to be the best swordsman in the kingdom. Still is, he says.',
];
function villagers() {
  const C2 = CITY;
  const r = (arr: number[]) => arr[Math.floor(Math.random() * arr.length)];
  const look = (): Parameters<typeof makeNpc>[1] => {
    const woman = Math.random() < 0.5;
    const cloth = r(CLOTH);
    return {
      skin: r(SKINS),
      shirt: woman ? r([0xf3ead8, 0xe8dcc4, cloth]) : cloth,
      pants: r([0x3b3027, 0x4a3a2a, 0x2f3b4a, 0x5a4a3a]),
      boots: r([0x2a1f18, 0x4a3426]),
      hair: r(HAIRS),
      hairStyle: woman
        ? r([0, 1, 2]) === 0
          ? 'long'
          : Math.random() < 0.5
            ? 'bun'
            : 'ponytail'
        : Math.random() < 0.7
          ? 'short'
          : 'bald',
      dress: woman ? cloth : undefined,
      dressLength: 0.7 + Math.random() * 0.15,
      beard: !woman && Math.random() < 0.35 ? r(HAIRS) : undefined,
      hat: Math.random() < 0.15 ? 'straw' : undefined,
      blush: woman && Math.random() < 0.6,
      apron: Math.random() < 0.2 ? 0xf3ead8 : undefined,
    } as Parameters<typeof makeNpc>[1];
  };
  // unique names ('Ada' is the cottage mother)
  const NAMES = [
    'Bertil',
    'Cora',
    'Dunstan',
    'Elsa',
    'Finn',
    'Gwen',
    'Hugo',
    'Ines',
    'Jory',
    'Kit',
    'Lena',
    'Milo',
    'Nell',
    'Otto',
    'Rosa',
    'Sven',
    'Una',
    'Wat',
  ];
  let nameI = 0;
  const nextName = () => NAMES[nameI++ % NAMES.length];
  const talk = () => ({ lines: [LINES[Math.floor(Math.random() * LINES.length)]] });
  const out: Npc[] = [];
  // walkers looping around the plaza and down the streets
  for (let i = 0; i < 9; i++) {
    const a0 = Math.random() * Math.PI * 2;
    const rad = 11 + Math.random() * 3;
    const loop = Array.from({ length: 6 }, (_, k) => {
      const a = a0 + (k / 6) * Math.PI * 2 * (i % 2 ? 1 : -1);
      return new THREE.Vector3(C2.x + Math.cos(a) * rad, 0, C2.z + Math.sin(a) * rad);
    });
    if (i % 3 === 0)
      loop.splice(
        2,
        0,
        new THREE.Vector3(C2.x + (Math.random() - 0.5) * 3, 0, C2.z + 30),
        new THREE.Vector3(C2.x, 0, C2.z + 19),
      );
    const p0 = loop[0];
    const n = makeNpc(nextName(), look(), p0.x, p0.z, 0, talk, loop, 1.3 + Math.random() * 0.5, i === 4 ? 0.72 : 1);
    // evenings: two warm their hands at the plaza brazier, one keeps it all night, one goes for an ale, the rest go home
    const role: Role = (['fire', 'fire', 'sitter', 'home', 'home', 'tavern', 'home', 'home', 'home'] as Role[])[i];
    n.routine = routine(role, {
      slot: i === 5 ? 1 : i,
      lantern: i === 6 || i === 8 || i === 2,
      door: nearestDoor(p0.x, p0.z, i % 2 ? -1 : nearestDoor(p0.x, p0.z)),
    });
    out.push(n);
  }
  // pairs chatting
  // the first pair drinks at the Ember & Anvil of an evening, the third gathers at the brazier, the others go home
  const pairRoles: Role[] = ['tavern', 'home', 'fire', 'home'];
  for (const [k, [x, z, a]] of (
    [
      [-8, -5, 0.3],
      [7, 15, 2.2],
      [-3, 26, 1.0],
      [12, -16, 4.0],
    ] as const
  ).entries()) {
    const dx = Math.sin(a) * 0.75,
      dz = Math.cos(a) * 0.75;
    const one = makeNpc(nextName(), look(), C2.x + x - dx, C2.z + z - dz, a, talk, [], 1.6, 1, true);
    const two = makeNpc(nextName(), look(), C2.x + x + dx, C2.z + z + dz, a + Math.PI, talk, [], 1.6, 1, true);
    const role = pairRoles[k],
      door = nearestDoor(C2.x + x, C2.z + z);
    one.routine = routine(role, { slot: 2, door, lantern: k === 3 });
    two.routine = routine(role, { slot: 3, door: role === 'home' ? nearestDoor(C2.x + x, C2.z + z, door) : door });
    out.push(one, two);
  }
  return out;
}
const makeNpc = (...a: ConstructorParameters<typeof Npc>) => new Npc(...a);
/** The night watchman: indoors by day, walks a lantern round the plaza and the north street all night. */
function nightWatch() {
  const door = nearestDoor(CITY.x + 4, CITY.z - 24);
  const n = new Npc(
    'Watchman Aldric',
    {
      skin: 0xc58c6a,
      shirt: 0x3a4a6a,
      pants: 0x3b3027,
      boots: 0x2a1f18,
      hair: 0x5a5a5a,
      beard: 0x7a7a7a,
      hood: 0x2c3a52,
      cape: 0x2c3a52,
      belt: 0x6a4a2a,
      sword: 'iron',
    },
    CITY.x + 4,
    CITY.z - 20,
    0,
    () => ({
      lines: [
        pick([
          'Night watch. Somebody has to keep the lanterns honest.',
          'Quiet tonight. I prefer them quiet. Off you go, and mind the dark.',
          "Ten years I've walked this round. The fountain's the only one who never sleeps.",
        ]),
      ],
    }),
    [],
    1.35,
  );
  n.routine = routine('watch', { lantern: true, door });
  return n;
}

// ---------- Dialogue runner ----------
const dlg = { npc: null as Npc | null, talk: null as Talk | null, line: 0, chars: 0, hold: 0 };
const dialogHint = document.querySelector('.dialog-hint');

function openDialog(npc: Npc) {
  dlg.npc = npc;
  dlg.talk = npc.talk();
  dlg.line = 0;
  dlg.chars = 0;
  npc.talking = true;
  game.mode = 'dialog';
  const to = npc.position.clone().sub(game.player.position);
  game.player.yaw = Math.atan2(to.x, to.z);
  ui.prompt(null);
}

function closeDialog() {
  const t = dlg.talk;
  if (dlg.npc) dlg.npc.talking = false;
  dlg.npc = null;
  dlg.talk = null;
  ui.dialog(null);
  game.mode = 'play';
  t?.onEnd?.();
}

export function updateStory(dt: number) {
  const p = game.player;
  // markers
  for (const n of game.npcs) n.markerKind = 'none';
  const [elder, smith, , brann] = game.npcs;
  if (quest.stage === 0) elder.markerKind = 'new';
  if (quest.stage === 2 || quest.stage === 8) elder.markerKind = 'turnin';
  if (quest.stage === 3) smith.markerKind = 'new';
  if (quest.stage === 4) brann.markerKind = 'new';
  if (quest.stage === 6) brann.markerKind = 'turnin';
  const reeveN = game.npcs.find((n) => n.name === 'Reeve Holt');
  const osricN = game.npcs.find((n) => n.name === 'Brother Osric');
  if (reeveN) reeveN.markerKind = quest.stage === 9 ? 'new' : quest.stage === 11 ? 'turnin' : 'none';
  if (osricN) osricN.markerKind = quest.stage === 12 ? 'new' : quest.stage === 14 ? 'turnin' : 'none';
  if (quest.stage === 10 && quest.chief) advance(11);
  if (quest.stage === 13 && quest.lich) advance(14);
  const hunter = game.npcs.find((n) => n.name === 'Garrick the Hunter');
  if (hunter) hunter.markerKind = quest.wolves < 0 ? 'new' : quest.wolves === WOLVES_NEEDED ? 'turnin' : 'none';
  if (quest.stage === 7 && quest.warden) advance(8);
  updateElsie(dt);
  const side = [
    quest.wolves >= 0 && quest.wolves < WOLVES_NEEDED
      ? `Wolf Hunt: ${quest.wolves}/${WOLVES_NEEDED} wolves`
      : quest.wolves === WOLVES_NEEDED
        ? 'Wolf Hunt: return to Garrick'
        : null,
    huntLine(),
    quest.chief && !quest.cobbFree ? 'Free Cobb from the Redcap cage' : null,
    quest.elsie === 1 ? 'Find Elsie in Bramblewood' : quest.elsie === 2 ? 'Tell Wilma her daughter is safe' : null,
  ].filter(Boolean);
  ui.side(side.length ? side.join('\n') : null);

  const o = objective();
  questTarget.pos = o.at;
  const from = navOrigin(); // underground in the barrow, distances run from its door
  ui.quest(o.title, o.text, o.at ? Math.hypot(o.at.x - from.x, o.at.z - from.z) : null);

  if (game.mode === 'dialog' && reading.text) {
    ui.dialog(reading.title, reading.text);
    if (input.pressed('KeyE') || input.pressed('Mouse0') || input.pressed('Space') || input.pressed('Enter')) {
      reading.text = null;
      ui.dialog(null);
      game.mode = 'play';
    }
    return;
  }
  if (game.mode === 'dialog' && dlg.talk && dlg.npc) {
    const text = dlg.talk.lines[dlg.line];
    const before = Math.floor(dlg.chars);
    // speak in phrases: a breath after commas, a beat after full stops
    if (dlg.hold > 0) dlg.hold -= dt;
    else dlg.chars = Math.min(text.length, dlg.chars + dt * 55);
    const now = Math.floor(dlg.chars);
    if (now > before) {
      const c = text[now - 1];
      if (now < text.length)
        dlg.hold = c === '.' || c === '!' || c === '?' ? 0.24 : c === ',' || c === ';' || c === ':' ? 0.1 : 0;
      if (now % 4 === 0 && c !== ' ') voice(dlg.npc.name, /[!?]$/.test(text) ? 0.8 : 0.45);
    }
    ui.dialog(dlg.npc.name, text.slice(0, now));
    dialogHint?.classList.toggle('ready', now >= text.length);
    if (input.pressed('KeyE') || input.pressed('Mouse0') || input.pressed('Space') || input.pressed('Enter')) {
      if (dlg.chars < text.length) {
        dlg.chars = text.length;
        dlg.hold = 0;
      } else if (++dlg.line >= dlg.talk.lines.length) closeDialog();
      else {
        dlg.chars = 0;
        dlg.hold = 0;
      }
    }
    return;
  }

  // in the saddle, E belongs to the horse (dismount); talk and loot on foot
  if (game.mode !== 'play' || !p.alive || isMounted()) {
    ui.prompt(null);
    return;
  }
  const [best, thing] = pickInteraction();
  ui.prompt(
    best
      ? `<kbd>${keyGlyph('KeyE')}</kbd> Talk to ${best.name}`
      : thing
        ? `<kbd>${keyGlyph('KeyE')}</kbd> ${thing.label}`
        : null,
    best ? best.position : thing?.pos,
  );
  if (best && input.pressed('KeyE')) openDialog(best);
  else if (thing && input.pressed('KeyE')) thing.use();
}

/**
 * What E would use right now. Every villager in reach and every enabled interactable is
 * scored by distance plus how far it lies off the way the player (or the camera) faces;
 * someone with a quest marker gets a head start, so a passer-by brushing past Torv at the
 * forge doesn't steal the prompt. The current pick holds unless another is clearly better.
 */
let picked: Npc | Interactable | null = null;
const TALK_R = 3;
function pickInteraction(): [Npc | null, Interactable | null] {
  const p = game.player,
    pos = p.position;
  const fx = Math.sin(p.yaw),
    fz = Math.cos(p.yaw);
  const cx = Math.sin(game.camYaw),
    cz = Math.cos(game.camYaw);
  const cost = (x: number, z: number, d: number) => {
    const dx = x - pos.x,
      dz = z - pos.z,
      l = Math.hypot(dx, dz) || 1;
    // off-axis angle from whichever of body and camera points closer at it
    const dot = Math.max((dx * fx + dz * fz) / l, (dx * cx + dz * cz) / l);
    const ang = Math.acos(Math.min(1, Math.max(-1, dot)));
    // right underfoot the angle hardly matters
    return d + ang * 1.6 * Math.min(1, l / 1.2);
  };
  let best: Npc | Interactable | null = null,
    bestC = Infinity,
    heldC = Infinity;
  for (const n of game.npcs) {
    if (n.away) continue; // indoors for the night
    const d = n.position.distanceTo(pos);
    if (d >= TALK_R) continue;
    const c = cost(n.position.x, n.position.z, d) - (n.markerKind !== 'none' ? 1.5 : 0);
    if (c < bestC) {
      bestC = c;
      best = n;
    }
    if (n === picked) heldC = c;
  }
  for (const it of interactables) {
    if (!it.enabled) continue;
    const d = Math.hypot(it.pos.x - pos.x, it.pos.z - pos.z);
    if (d >= it.radius) continue;
    // reach differs per thing: compare on the same 3 m scale as villagers
    const c = cost(it.pos.x, it.pos.z, (d / it.radius) * TALK_R);
    if (c < bestC) {
      bestC = c;
      best = it;
    }
    if (it === picked) heldC = c;
  }
  if (picked && heldC < bestC + 0.4) best = picked;
  picked = best;
  return best instanceof Npc ? [best, null] : [null, best];
}

export const dialogNpc = () => dlg.npc;
