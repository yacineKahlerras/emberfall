// updateStory(): the story's per-frame step. Quest markers and stage checks, the side-quest
// and quest panels, then whichever of signpost / conversation / E prompt is active.
import { game } from '../state';
import { ui } from '../ui';
import { huntLine } from '../hunts';
import { questTarget, navOrigin } from '../menus';
import { quest, advanceQuest, WOLVES_NEEDED } from './quest';
import { currentObjective } from './objective';
import { updateElsie } from './elsie';
import { updateSignpostReading } from './signposts';
import { updateDialog } from './dialog';
import { updateInteractPrompt } from './interaction';

export function updateStory(dt: number) {
  updateQuestMarkers();
  updateElsie(dt);
  showSideQuests();
  showObjective();
  if (updateSignpostReading()) return;
  if (updateDialog(dt)) return;
  updateInteractPrompt();
}

/**
 * The "!" / "?" markers over quest givers, plus stages that finish on their own
 * (a boss killed before its quest was given).
 */
function updateQuestMarkers() {
  // markers
  for (const n of game.npcs) n.markerKind = 'none';
  const [elder, smith, , brann] = game.npcs;
  if (quest.stage === 0) elder.markerKind = 'new';
  if (quest.stage === 2 || quest.stage === 8) elder.markerKind = 'turnin';
  if (quest.stage === 3) smith.markerKind = 'new';
  if (quest.stage === 4) brann.markerKind = 'new';
  if (quest.stage === 6) brann.markerKind = 'turnin';
  const reeve = game.npcs.find((n) => n.name === 'Reeve Holt');
  const osric = game.npcs.find((n) => n.name === 'Brother Osric');
  if (reeve) reeve.markerKind = quest.stage === 9 ? 'new' : quest.stage === 11 ? 'turnin' : 'none';
  if (osric) osric.markerKind = quest.stage === 12 ? 'new' : quest.stage === 14 ? 'turnin' : 'none';
  if (quest.stage === 10 && quest.chief) advanceQuest(11);
  if (quest.stage === 13 && quest.lich) advanceQuest(14);
  const hunter = game.npcs.find((n) => n.name === 'Garrick the Hunter');
  if (hunter) hunter.markerKind = quest.wolves < 0 ? 'new' : quest.wolves === WOLVES_NEEDED ? 'turnin' : 'none';
  if (quest.stage === 7 && quest.warden) advanceQuest(8);
}

/** The side-quest lines under the main quest panel. */
function showSideQuests() {
  const sideQuestLines = [
    quest.wolves >= 0 && quest.wolves < WOLVES_NEEDED
      ? `Wolf Hunt: ${quest.wolves}/${WOLVES_NEEDED} wolves`
      : quest.wolves === WOLVES_NEEDED
        ? 'Wolf Hunt: return to Garrick'
        : null,
    huntLine(),
    quest.chief && !quest.cobbFree ? 'Free Cobb from the Redcap cage' : null,
    quest.elsie === 1 ? 'Find Elsie in Bramblewood' : quest.elsie === 2 ? 'Tell Wilma her daughter is safe' : null,
  ].filter(Boolean);
  ui.showSideQuest(sideQuestLines.length ? sideQuestLines.join('\n') : null);
}

/** The main quest panel (title, text, distance) and the map / compass target. */
function showObjective() {
  const objective = currentObjective();
  questTarget.pos = objective.at;
  const from = navOrigin(); // underground in the barrow, distances run from its door
  ui.quest(
    objective.title,
    objective.text,
    objective.at ? Math.hypot(objective.at.x - from.x, objective.at.z - from.z) : null,
  );
}
