// How a bite ends: which fish took the bait, landing it (gold, XP, the catch card), or losing it.
import { sfx } from '../../core/audio';
import { gainXp } from '../progress';
import { fx } from '../fx';
import { FISH, RARITY_XP, type WaterKind } from './fish-data';
import { fishingRecord } from './catch-log';
import { WATER_LEVEL, session, scratchPoint } from './state';
import { bobber, fishingLine } from './line';
import { fishMaterial, fishHolder } from './fish-model';
import { showCard, showReel, hudText } from './hud';

export function rollFish(water: WaterKind) {
  let total = 0;
  for (const species of FISH) if (species.waters.includes(water)) total += species.weight;
  let roll = Math.random() * total;
  for (const species of FISH) {
    if (!species.waters.includes(water)) continue;
    if ((roll -= species.weight) <= 0) return species;
  }
  return FISH[0];
}

export function landCatch() {
  const fish = session.fish!;
  const size = Math.round(session.fishSize);
  const isFirst = !fishingRecord.caught[fish.name];
  const isRecord = !isFirst && size > (fishingRecord.best[fish.name] ?? 0);
  fishingRecord.caught[fish.name] = (fishingRecord.caught[fish.name] ?? 0) + 1;
  fishingRecord.best[fish.name] = Math.max(fishingRecord.best[fish.name] ?? 0, size);
  const value = Math.max(
    1,
    Math.round(fish.value * (0.7 + (0.6 * (session.fishSize - fish.size[0])) / (fish.size[1] - fish.size[0]))),
  );
  fishingRecord.catch.count++;
  fishingRecord.catch.value += value;
  const foot: string[] = [`Worth <b>${value}</b> gold at the merchant`];
  if (isFirst) {
    const xp = RARITY_XP[fish.rarity];
    gainXp(xp);
    foot.push(`<span class="fc-new">First catch · +${xp} XP</span>`);
  } else if (isRecord) foot.push('<span class="fc-new">A new best</span>');
  showCard(
    fish.rarity === 'Legendary' ? 'Legendary catch' : 'Caught',
    fish.name,
    `<span class="fc-r ${fish.rarity.toLowerCase()}">${fish.rarity}</span> · ${size} cm`,
    foot.join('<br>'),
    fish.rarity.toLowerCase(),
  );
  sfx.chest();
  if (fish.rarity === 'Legendary') sfx.levelUp();
  scratchPoint.copy(session.hookPosition).setY(WATER_LEVEL + 0.1);
  for (let i = 0; i < 14; i++) fx.splash(scratchPoint);
  session.phase = 'landed';
  session.timeInPhase = 0;
  showReel(false);
  hudText('Landed!', '');
  fishMaterial.color.setHex(fish.color);
  fishHolder.scale.setScalar((session.fishSize / 100) * 1.05);
}

export function loseFish(text: string, snapped: boolean) {
  if (snapped) {
    sfx.snap();
    showCard(
      'Line snapped',
      session.fish!.name === 'Mirrormere Pike' ? 'The Pike is gone' : 'It got away',
      'Too much tension: ease off in the red',
      '',
      'lost',
    );
  } else {
    showCard('Got away', text, 'Keep the line tight, but not too tight', '', 'lost');
  }
  session.phase = 'ready';
  session.timeInPhase = 0;
  bobber.visible = false;
  fishingLine.visible = !snapped;
  session.fish = null;
}
