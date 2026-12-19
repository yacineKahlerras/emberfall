/**
 * The story: the main quest line (Emberfall → Millbrook → Gloamfen), the side quests, every
 * named villager and what they say, and the conversation box.
 * - quest.ts: quest progress and advanceQuest(); objective.ts: the quest panel text per stage
 * - kills.ts: what enemy kills do to the story; elsie.ts: the miller's daughter side quest
 * - people/: who stands where (and their looks); talk/: what the quest givers say
 * - dialog.ts, signposts.ts, interaction.ts: the conversation box, signs, and the E prompt
 *
 * Call buildPeople() once after the world is built, then updateStory(dt) every frame.
 */
export { quest } from './quest';
export { buildPeople } from './build-people';
export { restoreSideQuests } from './elsie';
export { updateStory } from './update';
export { dialogNpc } from './dialog';
