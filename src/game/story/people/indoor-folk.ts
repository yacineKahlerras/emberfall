// The people inside Emberfall's buildings: the Ember & Anvil tavern's barkeep, bard and patrons,
// and the mother and child in the cottage.
import { Npc } from '../../../actors/npcs';
import { interiors } from '../../../world/interiors';
import { quest } from '../quest';

/** The barkeep's news: which of the three big monsters the player has killed so far. */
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

/** The people inside the tavern and the cottage. */
export function indoorFolk() {
  const out: Npc[] = [];
  const tavern = interiors.find((i) => i.name === 'The Ember & Anvil');
  const cottage = interiors.find((i) => i.name === 'Cottage');
  if (tavern) {
    const spots = tavern.spots;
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
        spots.barkeep[0],
        spots.barkeep[1],
        spots.barkeep[2],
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
        spots.bard[0],
        spots.bard[1],
        spots.bard[2],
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
        spots.drunk[0],
        spots.drunk[1],
        spots.drunk[2],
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
        spots.patron[0],
        spots.patron[1],
        spots.patron[2],
        () => ({
          lines: [
            'The woodcutter, Edda, swears the old oak in the west woods walked. Walked! With legs!',
            "I'd stay out of the webs to the east. Bram's cousin went in for mushrooms and came out a hammock.",
          ],
        }),
      ),
    );
  }
  if (cottage) {
    const spots = cottage.spots;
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
        spots.mother[0],
        spots.mother[1],
        spots.mother[2],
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
        spots.child[0],
        spots.child[1],
        spots.child[2],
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
