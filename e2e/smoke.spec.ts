// Guards the basics: the game boots, Begin starts play, the knight walks, nothing logs an error, and the
// window.game debug hook still has every key test scripts rely on.
import { expect, test } from '@playwright/test';
import { openGame, startPlaying } from './boot';

/** Must match src/app/debug-hook.ts (also pinned by tests/unit/debug-hook.test.ts). */
const DEBUG_HOOK_KEYS = [
  'view',
  'game',
  'quest',
  'cam',
  'engine',
  'dog',
  'horse',
  'props',
  'reactive',
  'day',
  'setTime',
  'golden',
  'secrets',
  'weather',
  'forceWeather',
  'progress',
  'save',
  'mode',
  'player',
  'shards',
  'enemies',
  'teleport',
  'setQuest',
  'spawn',
  'rand',
];

test('boots, starts, walks and plays 5 s without console errors', async ({ page }) => {
  const consoleErrors = await openGame(page, 'boot');
  expect(await page.evaluate(() => window.game.mode)).toBe('start');
  await startPlaying(page);
  await expect(page.locator('#start')).toBeHidden();

  const before = await page.evaluate(() => window.game.player);
  await page.keyboard.down('w');
  await page.waitForTimeout(1500);
  await page.keyboard.up('w');
  const after = await page.evaluate(() => window.game.player);
  expect(Math.hypot(after.x - before.x, after.z - before.z)).toBeGreaterThan(1);

  await page.waitForTimeout(3500);
  expect(await page.evaluate(() => window.game.player.alive)).toBe(true);
  expect(consoleErrors).toEqual([]);
});

test('window.game exposes the expected debug keys', async ({ page }) => {
  await openGame(page, 'hook');
  expect(await page.evaluate(() => Object.keys(window.game))).toEqual(DEBUG_HOOK_KEYS);
  const player = await page.evaluate(() => window.game.player);
  expect(Object.keys(player).sort()).toEqual(['alive', 'attacking', 'hp', 'x', 'y', 'z']);
  expect(Array.isArray(await page.evaluate(() => window.game.enemies()))).toBe(true);
});
