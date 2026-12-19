// The journal column of the pause menu: story progress, great foes beaten and deeds done.
import { quest } from '../story';
import { progress } from '../progress';
import { countSecretsFound, SECRET_COUNT } from '../secrets';

/** The journal: what the player has done and what is left, for completionists. */
export function journalHtml() {
  const journalEntry = (done: boolean, name: string, note = '') =>
    `<li class="${done ? 'done' : ''}"><i></i><span>${name}</span>${note ? `<em>${note}</em>` : ''}</li>`;
  const shardCount = [...Array(12).keys()].filter((i) => quest.shards & (1 << i)).length;
  const chaptersDone = Math.min(15, quest.stage);
  return `
      <h3>The tale</h3>
      <div class="jbar"><div style="width:${(chaptersDone / 15) * 100}%"></div></div>
      <p class="jnote">${chaptersDone >= 15 ? 'The valley is at peace.' : `Chapter ${chaptersDone + 1} of 15`} · Level ${progress.level}</p>
      <h3>Great foes</h3>
      <ul class="jlist">
        ${journalEntry(quest.warden, 'The Stone Warden', 'Ravenhold Keep')}
        ${journalEntry(quest.mossroot, 'Old Mossroot', 'Whispering Woods')}
        ${journalEntry(quest.brood, 'The Broodmother', 'Thornwood')}
        ${journalEntry(quest.chief, 'Varg Redcap', 'Redcap Hollow')}
        ${journalEntry(quest.lich, 'The Hollow King', 'Gloamfen')}
        ${journalEntry(quest.barrow, 'Sir Aldric', 'Barrow of Hollow Rest')}
      </ul>
      <h3>Deeds</h3>
      <ul class="jlist">
        ${journalEntry(shardCount >= 12, 'Ember Shards', `${shardCount} / 12`)}
        ${journalEntry(countSecretsFound() >= SECRET_COUNT, 'Emberlings', `${countSecretsFound()} / ${SECRET_COUNT}`)}
        ${journalEntry(quest.hunt >= 6, 'Hunt board bounties', `${Math.min(quest.hunt, 6)} / 6`)}
        ${journalEntry(quest.trials > 0, 'Trial of the Stones', quest.trials ? `cleared ${quest.trials}×` : 'Ninefold Stones')}
        ${journalEntry(quest.elsie >= 3, 'Lost in Bramblewood', 'Wilma, Millbrook')}
        ${journalEntry(quest.cobbFree, 'Free Cobb the Carter', 'Redcap Hollow')}
      </ul>`;
}
