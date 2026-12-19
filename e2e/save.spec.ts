// Guards saving and loading in the real game: position and gold survive a save and a page reload (Continue).
import { expect, test } from '@playwright/test';
import { openGame, startPlaying } from './boot';

test('a saved position and gold come back after a reload', async ({ page }) => {
  await openGame(page, 'save');
  await startPlaying(page);
  await page.evaluate(() => {
    window.game.teleport(10, 40);
    (window.game.progress as { gold: number }).gold = 777;
  });
  await page.waitForTimeout(800); // let the knight settle onto the ground
  const saved = await page.evaluate(() => {
    window.game.save(true);
    return window.game.player;
  });

  await page.reload();
  await page.waitForFunction(() => document.body.classList.contains('booted') && !!window.game);
  await expect(page.locator('#play')).toHaveText('Continue');
  await startPlaying(page);
  const loaded = await page.evaluate(() => window.game.player);
  expect(Math.hypot(loaded.x - saved.x, loaded.z - saved.z)).toBeLessThan(0.5);
  expect(await page.evaluate(() => (window.game.progress as { gold: number }).gold)).toBe(777);
});
