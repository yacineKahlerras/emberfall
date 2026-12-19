// What Emberfall's quest givers say at each stage of the main quest (Elder Maren, Torv the
// smith, Captain Brann) and what Lyra the healer says and does.
import * as THREE from 'three';
import { sfx } from '../../../core/audio';
import { type Talk } from '../../../actors/npcs';
import { fx, damageNumber } from '../../fx';
import { game } from '../../state';
import { ui } from '../../ui';
import { quest, advanceQuest, SLIMES_NEEDED, SKELETONS_NEEDED } from '../quest';

export const elderTalk = (): Talk => {
  switch (quest.stage) {
    case 0:
      return {
        lines: [
          "Ah, a knight! Thank the stars. I'm Maren, elder of Emberfall.",
          'Slimes have crept out of the Whispering Woods, west of town. They spoil the wells and frighten the children.',
          'Thin their numbers. Six should send the rest back into the dark.',
        ],
        onEnd: () => advanceQuest(1, 'New quest: Slime Trouble'),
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
        onEnd: () => advanceQuest(3, 'New quest: A Better Blade'),
      };
    case 8:
      return {
        lines: [
          'The Warden... destroyed? Then the keep is ours again.',
          'Emberfall owes you everything, knight. But I fear the dark has only moved south.',
          'A rider came from Millbrook this morning. Bandits on the roads, and worse in the fens. Reeve Holt asks for help.',
        ],
        onEnd: () => {
          advanceQuest(9);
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

export const smithTalk = (): Talk => {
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
        advanceQuest(4, 'Sword upgraded: Emberblade');
      },
    };
  if (quest.stage > 3) return { lines: ["How's the Emberblade treating you? Keep it out of the rain."] };
  return { lines: ["Name's Torv. If it's steel, I can fix it. If it's not, I can still hit it."] };
};

export const brannTalk = (): Talk => {
  switch (quest.stage) {
    case 4:
      return {
        lines: [
          'Captain Brann, Emberfall Watch. You must be the knight Maren mentioned.',
          'Skeletons guard the gate of Ravenhold Keep now. Dead soldiers from the old war, raised by something inside.',
          'Break five of them. Watch for their wind-up: when their eyes flare red, roll away.',
        ],
        onEnd: () => advanceQuest(5, 'New quest: Bones at the Gate'),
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
            onEnd: () => advanceQuest(8, 'Return to Elder Maren'),
          }
        : {
            lines: [
              'Well fought. But the bones keep rising, so the source must be inside.',
              'The Stone Warden. An old guardian golem in the courtyard. Something has woken it.',
              'It hits like a landslide. Dodge the slam, punish the recovery. Good luck, knight.',
            ],
            onEnd: () => advanceQuest(7, 'New quest: The Stone Warden'),
          };
    case 7:
      return { lines: ['The Warden waits in the courtyard. Roll when its fists go up.'] };
    default:
      return quest.stage > 7
        ? { lines: ['Ha! I heard the crash from here. Remind me never to cross you.'] }
        : { lines: ['Road north is dangerous, traveler. Best talk to the elder first.'] };
  }
};

export const healerTalk = (): Talk => ({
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
