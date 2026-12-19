// The zone / level banner across the top of the screen, with a queue so banners don't cut each other off.
import { hudElements } from './elements';

export const bannerState = {
  timeLeft: 0, // seconds until the banner on screen slides away
  age: 9, // seconds since the current banner appeared
};
const bannerQueue: [string, string][] = [];

export function showBanner(title: string, sub: string) {
  // a banner already on screen gets at least 1.6 s before the next replaces it
  if (bannerState.timeLeft > 0 && bannerState.age < 1.6) {
    if (!bannerQueue.some((queued) => queued[0] === title)) bannerQueue.push([title, sub]);
    return;
  }
  bannerState.age = 0;
  hudElements.banner.classList.toggle('level', /^Level \d+$/.test(title));
  hudElements.bannerTitle.textContent = title;
  hudElements.bannerSub.textContent = sub;
  hudElements.banner.classList.remove('show');
  void hudElements.banner.offsetWidth;
  hudElements.banner.classList.add('show');
  bannerState.timeLeft = 3.5;
}

export function updateBanner(dt: number) {
  bannerState.age += dt;
  if (bannerQueue.length && bannerState.age >= 1.6) {
    const [title, sub] = bannerQueue.shift()!;
    showBanner(title, sub);
  } else if (bannerState.timeLeft > 0 && (bannerState.timeLeft -= dt) <= 0) hudElements.banner.classList.remove('show');
}
