// The quest tracker: the current objective, how far away it is, and the side-quest line.
import { hudElements } from './elements';
import { hudWake } from './hud-wake';

// last-written values, so per-frame calls only touch the DOM when something changes
let shownQuestKey = '',
  shownDistanceText = '',
  shownSideText = '';

export function showSideQuest(text: string | null) {
  hudElements.side.classList.toggle('hidden', !text);
  if (text && text !== shownSideText) {
    shownSideText = text;
    hudElements.side.textContent = text;
  }
}

export function showQuest(title: string, text: string, dist: number | null) {
  const questKey = `${title}\n${text}`;
  if (questKey !== shownQuestKey) {
    if (shownQuestKey) hudWake.ping(); // a new objective: show it
    shownQuestKey = questKey;
    hudElements.questTitle.textContent = title;
    hudElements.questText.textContent = text;
  }
  const distanceText = dist == null ? '' : `${Math.round(dist)} m away`;
  if (distanceText !== shownDistanceText) {
    shownDistanceText = distanceText;
    hudElements.questDist.textContent = distanceText;
  }
}

export function flashQuest() {
  hudWake.ping();
  hudElements.quest.classList.remove('flash');
  void hudElements.quest.offsetWidth;
  hudElements.quest.classList.add('flash');
}
