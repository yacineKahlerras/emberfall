import * as THREE from 'three';
import { input } from '../core/input';
import { sfx } from '../core/audio';
import { pick } from '../core/math';
import { Npc, type Talk } from '../actors/npcs';
import { setBossIntroHandler, setKillHandler, type Kind } from '../actors/enemies';
import { interactables, setReadHandler, rewards, type Interactable } from './interact';
import { fx, damageNumber } from './fx';
import { game } from './state';
import { ui } from './ui';
import { CAMP, CASTLE, CITY, FOREST_W, LAKE, POI } from '../world/layout';
import { interiors } from '../world/interiors';
import { questTarget, openShop } from './menus';

// ---------- Quest line ----------
// 0 talk to elder → 1 slimes → 2 return elder → 3 visit smith → 4 find Brann
// → 5 skeletons → 6 return Brann → 7 defeat the Warden → 8 return elder → 9 done
export const quest = { stage: 0, slimes: 0, skeletons: 0, warden: false, wolves: -1, mossroot: false, brood: false };
const WOLVES_NEEDED = 5;
const SLIMES_NEEDED = 6, SKELETONS_NEEDED = 5;

const C = CITY;
const ELDER = new THREE.Vector3(C.x + 2, 0, C.z - 6);
const SMITH = new THREE.Vector3(C.x + 15.5, 0, C.z - 2);
const HEALER = new THREE.Vector3(C.x - 15, 0, C.z - 1);
const BRANN = new THREE.Vector3(CAMP.x - 1, 0, CAMP.z + 1);

function objective(): { title: string; text: string; at: THREE.Vector3 | null } {
  switch (quest.stage) {
    case 0: return { title: 'A Quiet Town', text: 'Speak with Elder Maren by the fountain.', at: ELDER };
    case 1: return { title: 'Slime Trouble', text: `Slay slimes in the Whispering Woods to the west (${quest.slimes}/${SLIMES_NEEDED})`, at: new THREE.Vector3(FOREST_W.x + 30, 0, FOREST_W.z + 10) };
    case 2: return { title: 'Slime Trouble', text: 'Return to Elder Maren.', at: ELDER };
    case 3: return { title: 'A Better Blade', text: 'Visit Torv the blacksmith on the east side of the plaza.', at: SMITH };
    case 4: return { title: 'The North Road', text: "Find Captain Brann's camp on the road north of town.", at: BRANN };
    case 5: return { title: 'Bones at the Gate', text: `Destroy skeletons at Ravenhold Keep (${quest.skeletons}/${SKELETONS_NEEDED})`, at: new THREE.Vector3(CASTLE.x, 0, CASTLE.z + CASTLE.half + 8) };
    case 6: return { title: 'Bones at the Gate', text: 'Report back to Captain Brann.', at: BRANN };
    case 7: return { title: 'The Stone Warden', text: 'Defeat the Stone Warden in the castle courtyard. Get close to wake it.', at: new THREE.Vector3(CASTLE.x, 0, CASTLE.z + 6) };
    case 8: return { title: 'Hero of Emberfall', text: 'Return to Elder Maren.', at: ELDER };
    default: return { title: 'Free Roam', text: 'Emberfall is safe. Explore, fight, enjoy the sunset.', at: null };
  }
}

function advance(stage: number, toast?: string) {
  quest.stage = stage;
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
    case 0: return {
      lines: [
        "Ah, a knight! Thank the stars. I'm Maren, elder of Emberfall.",
        'Slimes have crept out of the Whispering Woods, west of town. They spoil the wells and frighten the children.',
        'Thin their numbers. Six should send the rest back into the dark.',
      ],
      onEnd: () => advance(1, 'New quest: Slime Trouble'),
    };
    case 1: return { lines: [`The woods lie west, past the fields. ${SLIMES_NEEDED - quest.slimes} more should do it.`] };
    case 2: return {
      lines: [
        'You did it! The air already smells sweeter.',
        "But I fear the slimes were only a symptom. Something stirs at Ravenhold Keep, to the north.",
        "Before you go, see Torv at the forge. That sword of yours deserves better.",
      ],
      onEnd: () => advance(3, 'New quest: A Better Blade'),
    };
    case 8: return {
      lines: [
        'The Warden... destroyed? Then the keep is ours again.',
        'Emberfall owes you everything, knight. Stay as long as you like. The sunsets here are worth it.',
      ],
      onEnd: () => { advance(9); ui.victory(true); document.exitPointerLock?.(); },
    };
    case 9: return { lines: ['Hero of Emberfall! The children are already telling stories about you.'] };
    default: return { lines: ['Be careful out there. Talk to Captain Brann on the north road if you need direction.'] };
  }
};

const smithTalk = (): Talk => {
  if (quest.stage === 3) return {
    lines: [
      "Maren sent you? Hand me that sword.",
      '*CLANG* *CLANG* *hiss*',
      "There. Forged in dragonfire coal. I call her the Emberblade. Hits half again as hard and glows like a sunset.",
      "Now go find Captain Brann at his camp up the north road.",
    ],
    onEnd: () => {
      game.player.upgradeSword();
      ui.swordName(game.player.swordName, true);
      sfx.upgrade();
      fx.burst(game.player.position.clone().add(new THREE.Vector3(0, 1.2, 0)), new THREE.Color(5, 2, 0.5), 60, 6, 0.12);
      damageNumber(game.player.position.clone().add(new THREE.Vector3(0, 2.4, 0)), 'Emberblade acquired!', 'crit');
      advance(4, 'Sword upgraded: Emberblade');
    },
  };
  if (quest.stage > 3) return { lines: ["How's the Emberblade treating you? Keep it out of the rain."] };
  return { lines: ["Name's Torv. If it's steel, I can fix it. If it's not, I can still hit it."] };
};

const brannTalk = (): Talk => {
  switch (quest.stage) {
    case 4: return {
      lines: [
        'Captain Brann, Emberfall Watch. You must be the knight Maren mentioned.',
        "Skeletons guard the gate of Ravenhold Keep now. Dead soldiers from the old war, raised by something inside.",
        'Break five of them. Watch for their wind-up: when their eyes flare red, roll away.',
      ],
      onEnd: () => advance(5, 'New quest: Bones at the Gate'),
    };
    case 5: return { lines: [`${SKELETONS_NEEDED - quest.skeletons} more. The keep is straight up this road.`] };
    case 6: return quest.warden ? {
      lines: ['You... already felled the Warden? Alone? By the old gods.', 'Go tell Maren. Emberfall will want to hear this from you.'],
      onEnd: () => advance(8, 'Return to Elder Maren'),
    } : {
      lines: [
        'Well fought. But the bones keep rising, so the source must be inside.',
        'The Stone Warden. An old guardian golem in the courtyard. Something has woken it.',
        'It hits like a landslide. Dodge the slam, punish the recovery. Good luck, knight.',
      ],
      onEnd: () => advance(7, 'New quest: The Stone Warden'),
    };
    case 7: return { lines: ['The Warden waits in the courtyard. Roll when its fists go up.'] };
    default: return quest.stage > 7
      ? { lines: ['Ha! I heard the crash from here. Remind me never to cross you.'] }
      : { lines: ['Road north is dangerous, traveler. Best talk to the elder first.'] };
  }
};

const healerTalk = (): Talk => ({
  lines: game.player.hp < game.player.maxHp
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
    new Npc('Elder Maren', { skin: 0xd9a989, shirt: 0x6b3f7a, pants: 0x4a2f55, boots: 0x2a1f18, hair: 0xe8e8e8, hood: 0x5a3466, dress: 0x6b3f7a, dressLength: 0.85, belt: 0xd4af37 }, ELDER.x, ELDER.z, Math.PI, elderTalk),
    new Npc('Torv the Smith', { skin: 0xc58c6a, shirt: 0x8a5a3a, pants: 0x3b3027, boots: 0x2a1f18, hair: 0x2a1a10, hairStyle: 'bald', beard: 0x6a3a1a, apron: 0x3a2a1e, forearm: 0xc58c6a }, SMITH.x, SMITH.z, -Math.PI / 2, smithTalk),
    new Npc('Lyra the Healer', { skin: 0xf0c8a8, shirt: 0xe9e2f5, pants: 0xb8a8d8, boots: 0x6a5a8a, hair: 0xd8a040, hairStyle: 'long', dress: 0xb8a8d8, dressLength: 0.8, blush: true, eyeColor: 0x2a6a4a }, HEALER.x, HEALER.z, Math.PI / 2, healerTalk),
    new Npc('Captain Brann', { skin: 0xb07a5a, shirt: 0x8e1f2b, pants: 0x3b3027, boots: 0x2a1f18, armor: 0x7d858f, helmet: 0x7d858f, cape: 0x8e1f2b, sword: 'iron' }, BRANN.x, BRANN.z, Math.PI, brannTalk),
    new Npc('Greta', { skin: 0xe8b896, shirt: 0xf3ead8, pants: 0x5a3d2b, boots: 0x2a1f18, hair: 0x8a4a20, hairStyle: 'bun', dress: 0xc0392b, dressLength: 0.75, apron: 0xf3ead8, blush: true }, C.x - 9, C.z + 10, Math.PI + 0.6, () => ({ lines: ['Fresh apples! Well... fresh-ish. The slimes got to the good ones.'] })),
    new Npc('Odo the Peddler', { skin: 0xd9a989, shirt: 0x2e5a8a, pants: 0x4a3a2a, boots: 0x2a1f18, hair: 0x5a3a1a, hat: 'cap', hatColor: 0x8a2a2a, beard: 0x5a3a1a, belt: 0xd4af37, apron: 0x6a4a2a }, C.x + 9, C.z + 10, Math.PI - 0.6, () => ({
      lines: [pick(['Potions, whetstones, padded coats! Coin first, questions later.', 'Back again? Bandits on the south road are hurting trade. Buy something, cheer me up.', 'Everything a hero needs, at prices a hero can... mostly afford.'])],
      onEnd: () => openShop('Odo the Peddler'),
    })),
    new Npc('Pip', { skin: 0xf0c8a8, shirt: 0x27ae60, pants: 0x3b5998, boots: 0x5a3d2b, hair: 0xc07030, hairStyle: 'spiky', blush: true }, C.x + 6, C.z, 0, () => ({ lines: ['Whoa, a real knight! Can I hold the sword? Just for a second? Pleeease?'] }),
      [W(C.x + 6, C.z), W(C.x, C.z + 7), W(C.x - 6, C.z), W(C.x, C.z - 7)], 4.2, 0.72),
    new Npc('Guard Hollis', { skin: 0xd9a989, shirt: 0x2c4a8a, pants: 0x3b3027, boots: 0x2a1f18, armor: 0x8a929c, helmet: 0x8a929c, sword: 'iron' }, C.x + 3, C.z - 36, Math.PI, () => ({ lines: ['North road leads to the keep. Nothing good comes down it lately.'] })),
    new Npc('Farmer Bram', { skin: 0xc58c6a, shirt: 0xd8b56a, pants: 0x5a4a3a, boots: 0x3a2a1e, hair: 0x6a4a2a, hat: 'straw', beard: 0x6a4a2a }, C.x - 4, C.z + 22, 0, () => ({ lines: ["Lovely evening, isn't it? Sun's been setting for hours. Strange, that."] }),
      [W(C.x - 4, C.z + 22), W(C.x + 10, C.z + 20), W(C.x + 12, C.z + 12), W(C.x - 6, C.z + 14)]),
    new Npc('Old Wen', { skin: 0xd9a989, shirt: 0x4a6a7a, pants: 0x3b3027, boots: 0x2a1f18, hair: 0xcccccc, hairStyle: 'bald', beard: 0xcccccc, hat: 'cap', hatColor: 0x3a5a6a }, LAKE.x - LAKE.r - 3, LAKE.z, Math.PI / 2, () => ({ lines: ["Fish aren't biting. They never bite. I just like the view."] })),
  ];
  game.npcs.push(...npcs, ...villagers(), ...forestFolk(), ...indoorFolk());

  setKillHandler(onKill);
  setBossIntroHandler((name, sub) => ui.banner(name, sub));
  setReadHandler((text) => openRead(text));
}

// ---------- Folk of the woods ----------
/** The people inside the tavern and the cottage. */
function indoorFolk() {
  const out: Npc[] = [];
  const tav = interiors.find((i) => i.name === 'The Ember & Anvil');
  const cot = interiors.find((i) => i.name === 'Cottage');
  const bossNews = () => {
    const dead = [quest.warden && 'the Stone Warden', quest.mossroot && 'Old Mossroot', quest.brood && 'the Broodmother'].filter(Boolean) as string[];
    if (!dead.length) return "Three horrors keep this valley up at night: the Stone Warden in Ravenhold, Old Mossroot in the Whispering Woods, and the Broodmother past the thorns.";
    if (dead.length === 3) return "All three horrors, felled by one knight. They'll be singing about you in this room for a hundred years.";
    return `Folk say you've brought down ${dead.join(' and ')}. Drinks are on the house, mostly.`;
  };
  if (tav) {
    const s = tav.spots;
    out.push(
      new Npc('Hilda the Barkeep', { skin: 0xe8b896, shirt: 0x8a3a2a, pants: 0x3b3027, boots: 0x2a1f18, hair: 0xb04a20, hairStyle: 'bun', dress: 0x5a3a2a, dressLength: 0.8, apron: 0xf3ead8, blush: true },
        s.barkeep[0], s.barkeep[1], s.barkeep[2], () => ({ lines: ['Welcome to the Ember & Anvil! Warm fire, cold ale, and only a little bit of shouting.', bossNews()] })),
      new Npc('Mira the Bard', { skin: 0xf0c8a8, shirt: 0x2f6a5a, pants: 0x3a2a4a, boots: 0x3a2a1e, hair: 0x2a1a10, hairStyle: 'long', hat: 'cap', hatColor: 0x7a2a4a, cape: 0x7a2a4a },
        s.bard[0], s.bard[1], s.bard[2], () => ({ lines: ["Shh, I'm composing. 'The Knight Who Hit Things Very Hard', verse nine.", 'Hold your mouse to charge a strike. Let go at the right moment and the whole forest hears it. Good rhyme in that.'] })),
      new Npc('Old Tobin', { skin: 0xd9a989, shirt: 0x6a5a3a, pants: 0x3b3027, boots: 0x2a1f18, hair: 0xcccccc, hairStyle: 'bald', beard: 0xdddddd },
        s.drunk[0], s.drunk[1], s.drunk[2], () => ({ lines: ['*hic* You see that fountain out there? Fell in it twice. Tonight.', 'Word of advice. Skeletons hate a raised shield. Tap it just as they swing and they wobble like me.'] })),
      new Npc('Bertram', { skin: 0xc58c6a, shirt: 0x3a5a8a, pants: 0x4a3a2a, boots: 0x2a1f18, hair: 0x4a2a1a, beard: 0x4a2a1a, hat: 'cap', hatColor: 0x3a3a3a },
        s.patron[0], s.patron[1], s.patron[2], () => ({ lines: ['The woodcutter, Edda, swears the old oak in the west woods walked. Walked! With legs!', "I'd stay out of the webs to the east. Bram's cousin went in for mushrooms and came out a hammock."] })),
    );
  }
  if (cot) {
    const s = cot.spots;
    out.push(
      new Npc('Ada', { skin: 0xf0c8a8, shirt: 0xf3ead8, pants: 0x5a3d2b, boots: 0x2a1f18, hair: 0x8a5a2a, hairStyle: 'bun', dress: 0x4a6a8a, dressLength: 0.85, apron: 0xe8dcc0, blush: true },
        s.mother[0], s.mother[1], s.mother[2], () => ({ lines: ['Oh! A knight, in my kitchen. Mind the bread, it\'s still warm.', 'My husband keeps a few things in that chest by the door. Take what helps you. Just bring the sun back up, would you?'] })),
      new Npc('Tam', { skin: 0xf0c8a8, shirt: 0xc0392b, pants: 0x3b5998, boots: 0x5a3d2b, hair: 0xd8a040, hairStyle: 'spiky', blush: true },
        s.child[0], s.child[1], s.child[2], () => ({ lines: ['When I grow up I\'m going to have a shield just like yours. And a dragon.'] }), [], 1.6, 0.68),
    );
  }
  for (const n of out) n.position.y += 0.12; // stand on the plank floor
  return out;
}

function forestFolk() {
  const P = POI;
  const garrick = (): Talk => {
    if (quest.wolves < 0) return {
      lines: [
        "Easy, knight. Garrick, hunter. I track what lives in Thornwood, and lately it's tracking me.",
        'Wolves. Bigger than they should be, eyes like coals. And past the thorns, the Broodmother spins her nest.',
        `Thin the pack for me: ${WOLVES_NEEDED} wolves. I'll make it worth your while.`,
      ],
      onEnd: () => { quest.wolves = 0; ui.toast('Side quest: Wolf Hunt'); sfx.chime(); },
    };
    if (quest.wolves < WOLVES_NEEDED) return { lines: [`${WOLVES_NEEDED - quest.wolves} more. They den in the Whispering Woods and roam Thornwood. Listen for the howls.`] };
    if (quest.wolves === WOLVES_NEEDED) return {
      lines: ['Ha! That\'s the pack broken. Take this: my grandfather\'s amulet. Wolf-heart, they called it.'],
      onEnd: () => { quest.wolves = 99; rewards.vitality(20)(); sfx.upgrade(); },
    };
    return { lines: quest.brood ? ['The Broodmother, dead? I can sleep in a tree again.'] : ['Stay off the webs. If they catch you, you\'ll move like you\'re wading through honey.'] };
  };
  return [
    new Npc('Edda the Woodcutter', { skin: 0xc58c6a, shirt: 0x7a3a2a, pants: 0x4a3a2a, boots: 0x3a2a1e, hair: 0xc07030, hairStyle: 'ponytail', apron: 0x5a4a3a, forearm: 0xc58c6a }, P.woodcutter.x + 2, P.woodcutter.z, -Math.PI / 2,
      () => ({ lines: quest.mossroot
        ? ['The old oak is quiet now. The birds came back the same morning.']
        : ['Careful in there. Deep in the woods stands Old Mossroot, the oldest tree there is.', 'Lately it walks. Roots tear up the ground where it steps. Chopped wood for thirty years and never once saw a tree swing back.'] })),
    new Npc('Wynn the Herbalist', { skin: 0xf0c8a8, shirt: 0x3f7a4a, pants: 0x4a5a3a, boots: 0x3a2a1e, hair: 0xe8e8e8, hairStyle: 'long', hood: 0x2f5a3a, dress: 0x3f7a4a, dressLength: 0.85, blush: true }, P.herbalist.x, P.herbalist.z + 2, Math.PI,
      () => ({ lines: ['Moonleaf glows under the pines. Pick it and press it to a wound. Faster than any potion of mine.', 'Glowcaps work too, if you can stand the taste.'] })),
    new Npc('Garrick the Hunter', { skin: 0x9a6a4a, shirt: 0x5a4a2a, pants: 0x3b3027, boots: 0x2a1f18, hair: 0x2a1a10, beard: 0x2a1a10, hood: 0x4a5a3a, cape: 0x4a5a3a, sword: 'iron' }, P.hunter.x + 1, P.hunter.z, Math.PI / 2, garrick),
    new Npc('Sister Aveline', { skin: 0xe0ac8a, shirt: 0xe9e2f5, pants: 0xb8a8d8, boots: 0x6a5a8a, hair: 0x2a1a10, hairStyle: 'bun', dress: 0xd8d0e8, dressLength: 0.9, belt: 0xd4af37 }, P.glade.x + 3, P.glade.z - 1, -Math.PI / 2,
      () => ({ lines: ['The old shrines still answer prayers. Kneel, and your blade will burn brighter for a while.', 'There is another in Thornwood, if you can reach it.'] })),
  ];
}

// ---------- Reading signposts ----------
const reading = { text: null as string | null };
function openRead(text: string) {
  reading.text = text;
  game.mode = 'dialog';
  ui.prompt(null);
}

// ---------- Townsfolk ----------
const SKINS = [0xf0c8a8, 0xe0ac8a, 0xc58c6a, 0x9a6a4a, 0x6e4a32, 0xf4d4bc];
const HAIRS = [0x2a1a10, 0x6a4a2a, 0xc07030, 0xe8c070, 0x1a1a1a, 0x8a4a20, 0xcccccc];
const CLOTH = [0x2e6a8a, 0x8a3a2a, 0x3f7a4a, 0xc08a2a, 0x6a4a8a, 0xb85a4a, 0x4a5a6a, 0xd8b56a, 0x7a2a4a];
const LINES = [
  'Have you tried the apple tarts at Greta\'s? Worth every copper.',
  'They say the old keep was haunted long before the war.',
  'My cousin saw a deer with golden antlers in the woods. He also drinks.',
  'Lovely bunting, isn\'t it? Festival is next week, if the slimes allow.',
  'Mind the chickens. They think they own the plaza.',
  'The windmill hasn\'t stopped turning in forty years.',
  'A knight! Mother will never believe this.',
  'If you see Pip, tell him supper is ready.',
  'Torv\'s hammer wakes me every morning. Every. Single. Morning.',
  'Captain Brann used to be the best swordsman in the kingdom. Still is, he says.',
];
function villagers() {
  const C2 = CITY;
  const r = (arr: number[]) => arr[Math.floor(Math.random() * arr.length)];
  const look = (): Parameters<typeof makeNpc>[1] => {
    const woman = Math.random() < 0.5;
    const cloth = r(CLOTH);
    return {
      skin: r(SKINS), shirt: woman ? r([0xf3ead8, 0xe8dcc4, cloth]) : cloth, pants: r([0x3b3027, 0x4a3a2a, 0x2f3b4a, 0x5a4a3a]),
      boots: r([0x2a1f18, 0x4a3426]), hair: r(HAIRS),
      hairStyle: woman ? r([0, 1, 2]) === 0 ? 'long' : Math.random() < 0.5 ? 'bun' : 'ponytail' : Math.random() < 0.7 ? 'short' : 'bald',
      dress: woman ? cloth : undefined, dressLength: 0.7 + Math.random() * 0.15,
      beard: !woman && Math.random() < 0.35 ? r(HAIRS) : undefined,
      hat: Math.random() < 0.15 ? 'straw' : undefined, blush: woman && Math.random() < 0.6,
      apron: Math.random() < 0.2 ? 0xf3ead8 : undefined,
    } as Parameters<typeof makeNpc>[1];
  };
  const NAMES = ['Ada', 'Bertil', 'Cora', 'Dunstan', 'Elsa', 'Finn', 'Gwen', 'Hugo', 'Ines', 'Jory', 'Kit', 'Lena', 'Milo', 'Nell', 'Otto', 'Rosa'];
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
    if (i % 3 === 0) loop.splice(2, 0, new THREE.Vector3(C2.x + (Math.random() - 0.5) * 3, 0, C2.z + 30), new THREE.Vector3(C2.x, 0, C2.z + 19));
    const p0 = loop[0];
    out.push(makeNpc(NAMES[i], look(), p0.x, p0.z, 0, talk, loop, 1.3 + Math.random() * 0.5, i === 4 ? 0.72 : 1));
  }
  // pairs chatting
  for (const [x, z, a] of [[-8, -5, 0.3], [7, 15, 2.2], [-3, 26, 1.0], [12, -16, 4.0]]) {
    const dx = Math.sin(a) * 0.75, dz = Math.cos(a) * 0.75;
    out.push(makeNpc(NAMES[9 + out.length % 7], look(), C2.x + x - dx, C2.z + z - dz, a, talk, [], 1.6, 1, true));
    out.push(makeNpc(NAMES[(out.length * 3) % 16], look(), C2.x + x + dx, C2.z + z + dz, a + Math.PI, talk, [], 1.6, 1, true));
  }
  return out;
}
const makeNpc = (...a: ConstructorParameters<typeof Npc>) => new Npc(...a);

// ---------- Dialogue runner ----------
const dlg = { npc: null as Npc | null, talk: null as Talk | null, line: 0, chars: 0 };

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
  const hunter = game.npcs.find((n) => n.name === 'Garrick the Hunter');
  if (hunter) hunter.markerKind = quest.wolves < 0 ? 'new' : quest.wolves === WOLVES_NEEDED ? 'turnin' : 'none';
  if (quest.stage === 7 && quest.warden) advance(8);
  ui.side(quest.wolves >= 0 && quest.wolves < WOLVES_NEEDED ? `Wolf Hunt: ${quest.wolves}/${WOLVES_NEEDED} wolves` : quest.wolves === WOLVES_NEEDED ? 'Wolf Hunt: return to Garrick' : null);

  const o = objective();
  questTarget.pos = o.at;
  ui.quest(o.title, o.text, o.at ? Math.hypot(o.at.x - p.position.x, o.at.z - p.position.z) : null);

  if (game.mode === 'dialog' && reading.text) {
    ui.dialog('Signpost', reading.text);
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
    dlg.chars = Math.min(text.length, dlg.chars + dt * 55);
    if (Math.floor(dlg.chars) > before && Math.floor(dlg.chars) % 4 === 0) sfx.talk();
    ui.dialog(dlg.npc.name, text.slice(0, Math.floor(dlg.chars)));
    if (input.pressed('KeyE') || input.pressed('Mouse0') || input.pressed('Space') || input.pressed('Enter')) {
      if (dlg.chars < text.length) dlg.chars = text.length;
      else if (++dlg.line >= dlg.talk.lines.length) closeDialog();
      else dlg.chars = 0;
    }
    return;
  }

  if (game.mode !== 'play' || !p.alive) { ui.prompt(null); return; }
  let best: Npc | null = null, bestD = 3;
  for (const n of game.npcs) {
    const d = n.position.distanceTo(p.position);
    if (d < bestD) { bestD = d; best = n; }
  }
  let thing: Interactable | null = null;
  if (!best) {
    let bd = Infinity;
    for (const it of interactables) {
      if (!it.enabled) continue;
      const d = Math.hypot(it.pos.x - p.position.x, it.pos.z - p.position.z);
      if (d < it.radius && d < bd) { bd = d; thing = it; }
    }
  }
  ui.prompt(best ? `<kbd>E</kbd> Talk to ${best.name}` : thing ? `<kbd>E</kbd> ${thing.label}` : null);
  if (best && input.pressed('KeyE')) openDialog(best);
  else if (thing && input.pressed('KeyE')) thing.use();
}

export const dialogNpc = () => dlg.npc;
