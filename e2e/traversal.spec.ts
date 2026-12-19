// Guards three ways of getting around: mounting the horse, swimming in the lake, and opening the world map.
import { expect, test } from '@playwright/test';
import { openGame, startPlaying } from './boot';

type HorseState = { x: number; z: number; mounted: boolean; trans: string | null } | null;
const horseState = (page: import('@playwright/test').Page) =>
  page.evaluate(() => (window.game.horse as { state: HorseState }).state);

test('mount the horse, swim in the lake, open the map', async ({ page }) => {
  const consoleErrors = await openGame(page, 'travel');
  await startPlaying(page);

  // horse: stand beside it and press E
  const horse = await horseState(page);
  expect(horse).not.toBeNull();
  await page.evaluate(({ x, z }) => window.game.teleport(x + 1.6, z), horse!);
  await page.waitForTimeout(500);
  await page.keyboard.press('e');
  await expect.poll(async () => (await horseState(page))?.mounted).toBe(true);
  await expect.poll(async () => (await horseState(page))?.trans).toBeNull(); // the climb into the saddle is done
  await page.keyboard.press('e'); // and get off again
  await expect.poll(async () => (await horseState(page))?.mounted).toBe(false);

  // swimming: drop into the middle of Mirrormere lake (LAKE in src/world/layout.ts)
  await page.evaluate(() => window.game.teleport(92, 45));
  await expect
    .poll(() => page.evaluate(() => (window.game.game.player as { isSwimming: boolean }).isSwimming))
    .toBe(true);

  // the world map opens with M and closes with M
  await page.keyboard.press('m');
  await expect(page.locator('#worldmap')).toBeVisible();
  await page.keyboard.press('m');
  await expect(page.locator('#worldmap')).toBeHidden();
  expect(consoleErrors).toEqual([]);
});
