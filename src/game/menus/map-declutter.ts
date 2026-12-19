// Keeps the world map's names readable: each label moves off the markers and other labels, or hides until hovered.
import { mapPins, mapInner } from './map-dom';

/**
 * Names must not sit under pins (the player's arrow, a lair's skull, a shrine) or on each other.
 * Each label, most important first, tries its own spot, then a little lower, then above its
 * marker; if every spot is taken it hides until hovered.
 */
export function declutterMap() {
  const scale = mapInner.getBoundingClientRect().width / (mapInner.offsetWidth || 1) || 1;
  type Box = { left: number; top: number; right: number; bottom: number };
  const box = (e: Element, pad = 0): Box => {
    const rect = e.getBoundingClientRect();
    return { left: rect.left - pad, top: rect.top - pad, right: rect.right + pad, bottom: rect.bottom + pad };
  };
  const overlaps = (a: Box, b: Box) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom;
  const pins = [...mapPins.children] as HTMLElement[];
  // the markers themselves are fixed: the player, lairs, shrines, the quest, the horse, place icons
  const taken: { box: Box; owner: HTMLElement | null }[] = [];
  for (const el of pins) {
    // (the player's arrow, not its pulsing ring, whose box breathes with the animation)
    const icon = el.querySelector('i');
    if (icon) taken.push({ box: box(icon, (el.classList.contains('me') ? 4 : 2) * scale), owner: el });
  }
  const rank = (el: HTMLElement) =>
    el.classList.contains('unknown')
      ? 4
      : el.classList.contains('shrine')
        ? 0
        : el.classList.contains('town')
          ? 1
          : el.classList.contains('region')
            ? 3
            : 2;
  const labels = pins.filter((el) => el.querySelector('span')).sort((a, b) => rank(a) - rank(b));
  for (const el of labels) {
    const span = el.querySelector('span') as HTMLElement;
    span.classList.remove('crowded');
    const ownIcon = el.querySelector('i');
    const spanRect = span.getBoundingClientRect();
    const labelHeight = spanRect.height / scale,
      labelWidth = spanRect.width / scale;
    const aboveOffset = labelHeight + (ownIcon ? 22 : 8);
    // beside the marker (level with its icon) when above and below are both taken
    const besideOffset = labelWidth / 2 + 16,
      levelOffset = ownIcon ? -labelHeight - 2 : 0;
    let isPlaced = false;
    for (const [dx, dy] of [
      [0, 0],
      [0, 7],
      [0, labelHeight * 0.6],
      [besideOffset, levelOffset],
      [-besideOffset, levelOffset],
      [0, labelHeight * 1.2],
      [0, -aboveOffset],
      [besideOffset + 12, levelOffset],
      [-besideOffset - 12, levelOffset],
      [0, labelHeight * 1.9],
      [0, -aboveOffset - labelHeight * 0.7],
      [0, labelHeight * 2.6],
    ]) {
      span.style.transform = dx || dy ? `translate(${dx.toFixed(1)}px, ${dy.toFixed(1)}px)` : '';
      const spanBox = box(span);
      if (!taken.some((spot) => spot.owner !== el && overlaps(spot.box, spanBox))) {
        taken.push({ box: spanBox, owner: el });
        isPlaced = true;
        break;
      }
    }
    if (!isPlaced) {
      span.style.transform = '';
      span.classList.add('crowded');
    }
  }
}
