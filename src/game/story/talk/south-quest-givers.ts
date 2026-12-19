// What the south's quest givers say at each stage: Reeve Holt in Millbrook, Brother Osric at
// the Fenwatch shrine, and Cobb the carter in the Redcaps' cage.
import * as THREE from 'three';
import { pick } from '../../../core/math';
import { type Talk } from '../../../actors/npcs';
import { rewards } from '../../interact';
import { upgradeFlask, addGold } from '../../progress';
import { dropPickup } from '../../combat';
import { frontierSpots } from '../../../world/frontier';
import { quest, advanceQuest } from '../quest';

/** Drop a potion orb a little in front (+z) of `position`. */
const dropPotionOrbBeside = (position: THREE.Vector3) =>
  dropPickup(position.clone().add(new THREE.Vector3(0, 0, 1.5)), 'potion');

export const reeveTalk = (): Talk => {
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
      onEnd: () => advanceQuest(quest.chief ? 11 : 10, 'New quest: Redcap Hollow'),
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
        advanceQuest(12, 'New quest: The Restless Dead');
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

export const osricTalk = (): Talk => {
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
      onEnd: () => advanceQuest(quest.lich ? 14 : 13, 'New quest: The Drowned Chapel'),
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
        advanceQuest(15, 'The valley is at peace');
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

export const cobbTalk = (): Talk =>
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
            for (let i = 0; i < 3; i++) dropPotionOrbBeside(frontierSpots.prisoner);
          },
        }
    : {
        lines: [
          'Psst! Knight! They grabbed me off the road with my whole cart.',
          "Varg keeps the key on his belt. Deal with him and I'll make it worth your while.",
        ],
      };

/** Old Fenn the hermit: how many Ember Shards you carry, and a hint where to find more. */
export const fennTalk = (): Talk => {
  const shardsFound = [...Array(12).keys()].filter((i) => quest.shards & (1 << i)).length;
  const hints = [
    'Embers fell from the sky the night the old king died. Twelve of them. I counted.',
    'One glows at the top of the Old Watch, where the stair ends. Mind the archer.',
    'Another sits on the mountain above the castle cliffs. You can see it from the east road at dusk.',
    'The Hollow King keeps one by his altar. Of course he does.',
    'Look where the land is high, or where the dead are thick. Embers like both.',
  ];
  return {
    lines:
      shardsFound >= 12
        ? ["All twelve? Then the old king's fire lives in you now. Go gently, knight."]
        : [`You carry ${shardsFound} of the twelve. I can feel them humming.`, pick(hints)],
  };
};
