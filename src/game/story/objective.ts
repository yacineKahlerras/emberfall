// The quest panel's text for each stage of the main quest, and where its map marker points.
import * as THREE from 'three';
import { CASTLE, FOREST_W, BANDITS, CHAPEL } from '../../world/layout';
import { quest, SLIMES_NEEDED, SKELETONS_NEEDED } from './quest';
import { ELDER_POSITION, SMITH_POSITION, BRANN_POSITION, REEVE_POSITION, OSRIC_POSITION } from './places';

export function currentObjective(): { title: string; text: string; at: THREE.Vector3 | null } {
  switch (quest.stage) {
    case 0:
      return { title: 'A Quiet Town', text: 'Speak with Elder Maren by the fountain.', at: ELDER_POSITION };
    case 1:
      return {
        title: 'Slime Trouble',
        text: `Slay slimes in the Whispering Woods to the west (${quest.slimes}/${SLIMES_NEEDED})`,
        at: new THREE.Vector3(FOREST_W.x + 30, 0, FOREST_W.z + 10),
      };
    case 2:
      return { title: 'Slime Trouble', text: 'Return to Elder Maren.', at: ELDER_POSITION };
    case 3:
      return {
        title: 'A Better Blade',
        text: 'Visit Torv the blacksmith on the east side of the plaza.',
        at: SMITH_POSITION,
      };
    case 4:
      return {
        title: 'The North Road',
        text: "Find Captain Brann's camp on the road north of town.",
        at: BRANN_POSITION,
      };
    case 5:
      return {
        title: 'Bones at the Gate',
        text: `Destroy skeletons at Ravenhold Keep (${quest.skeletons}/${SKELETONS_NEEDED})`,
        at: new THREE.Vector3(CASTLE.x, 0, CASTLE.z + CASTLE.half + 8),
      };
    case 6:
      return { title: 'Bones at the Gate', text: 'Report back to Captain Brann.', at: BRANN_POSITION };
    case 7:
      return {
        title: 'The Stone Warden',
        text: 'Defeat the Stone Warden in the castle courtyard. Get close to wake it.',
        at: new THREE.Vector3(CASTLE.x, 0, CASTLE.z + 6),
      };
    case 8:
      return { title: 'Hero of Emberfall', text: 'Return to Elder Maren.', at: ELDER_POSITION };
    case 9:
      return {
        title: 'Word from the South',
        text: 'Take the south road to Millbrook and find Reeve Holt.',
        at: REEVE_POSITION,
      };
    case 10:
      return {
        title: 'Redcap Hollow',
        text: 'Defeat Varg Redcap in the bandit stockade, west of Millbrook.',
        at: new THREE.Vector3(BANDITS.x, 0, BANDITS.z),
      };
    case 11:
      return { title: 'Redcap Hollow', text: 'Return to Reeve Holt in Millbrook.', at: REEVE_POSITION };
    case 12:
      return {
        title: 'The Restless Dead',
        text: 'Find Brother Osric at the Fenwatch shrine, east of Millbrook.',
        at: OSRIC_POSITION,
      };
    case 13:
      return {
        title: 'The Drowned Chapel',
        text: 'Destroy the Hollow King in the drowned chapel at the heart of Gloamfen.',
        at: new THREE.Vector3(CHAPEL.x, 0, CHAPEL.z),
      };
    case 14:
      return { title: 'The Drowned Chapel', text: 'Return to Brother Osric.', at: OSRIC_POSITION };
    default:
      return { title: 'Free Roam', text: 'Emberfall is safe. Explore, fight, enjoy the sunset.', at: null };
  }
}
