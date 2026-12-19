// The HUD's DOM elements, looked up once from index.html by id.
/** An element of index.html by id (the menus look theirs up with it too). */
export const byId = (id: string) => document.getElementById(id)!;

/** Restart a CSS animation: take the class off, force a reflow, put it back. */
export function replayAnimation(element: HTMLElement, className: string) {
  element.classList.remove(className);
  void element.offsetWidth;
  element.classList.add(className);
}

export const hudElements = {
  hpFill: byId('hp-fill'),
  hpGhost: byId('hp-ghost'),
  hpText: byId('hp-text'),
  sword: byId('sword-name'),
  quest: byId('quest'),
  questTitle: byId('quest-title'),
  questText: byId('quest-text'),
  questDist: byId('quest-dist'),
  prompt: byId('prompt'),
  dialog: byId('dialog'),
  dialogName: byId('dialog-name'),
  dialogText: byId('dialog-text'),
  boss: byId('boss'),
  bossName: byId('boss-name'),
  bossFill: byId('boss-fill'),
  bossGhost: byId('boss-ghost'),
  banner: byId('banner'),
  bannerTitle: byId('banner-title'),
  bannerSub: byId('banner-sub'),
  toasts: byId('toasts'),
  callout: byId('callout'),
  death: byId('death'),
  fade: byId('fade'),
  start: byId('start'),
  hud: byId('hud'),
  lvl: byId('lvl'),
  xpFill: byId('xp-fill'),
  gold: byId('gold'),
  goldN: byId('gold-n'),
  potionN: byId('potion-n'),
  victory: byId('victory'),
  side: byId('quest-side'),
  abilities: byId('abilities'),
  combo: byId('combo'),
  comboN: byId('combo-n'),
  charge: byId('charge'),
  chargeFill: byId('charge-fill'),
};
